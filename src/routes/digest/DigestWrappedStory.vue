<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NxIcon from '@design/components/NxIcon.vue'
import type { WeeklyDigest } from '@/types/digest/digest'
import type { DigestMode } from '@stores/digest/digest.store'

const props = defineProps<{
  open: boolean
  digest: WeeklyDigest
  mode: DigestMode
}>()

const emit = defineEmits<{
  close: []
}>()

type SlideKind =
  | 'intro'
  | 'listening'
  | 'binge'
  | 'clock'
  | 'rhythm'
  | 'vibe'
  | 'genre'
  | 'archetype'
  | 'tracks'
  | 'artists'
  | 'facts'
  | 'code'
  | 'telemetry'
  | 'sports'
  | 'thriller'
  | 'cellar'
  | 'nexus'
  | 'finale'

interface Slide {
  kind: SlideKind
  bg: string
  accent: string
  eyebrow: string
  beats: number
  durationMs: number
  backdrop?: string | null
}

const current = ref(0)
const beat = ref(0)
const paused = ref(false)
const progress = ref(0)
const countFactor = ref(0)
const copied = ref(false)
const hoveredHour = ref<number | null>(null)
const posterTilt = ref({ x: 0, y: 0 })
const holding = ref(false)
const showHint = ref(true)

let rafId = 0
let lastTs = 0
let holdTimer: ReturnType<typeof setTimeout> | null = null
let touchStartX = 0

function onPointerDown(): void {
  if (holdTimer) clearTimeout(holdTimer)
  holdTimer = setTimeout(() => {
    holding.value = true
    paused.value = true
  }, 180)
}

function onPointerUp(): void {
  if (holdTimer) {
    clearTimeout(holdTimer)
    holdTimer = null
  }
  if (holding.value) {
    holding.value = false
    paused.value = false
  }
}

function onTouchStart(e: TouchEvent): void {
  touchStartX = e.touches[0]?.clientX ?? 0
}

function onTouchEnd(e: TouchEvent): void {
  const endX = e.changedTouches[0]?.clientX ?? touchStartX
  const dx = endX - touchStartX
  if (Math.abs(dx) > 55) {
    if (dx < 0) next()
    else prev()
  }
}

function onPosterMove(e: MouseEvent): void {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const r = el.getBoundingClientRect()
  const px = (e.clientX - r.left) / r.width - 0.5
  const py = (e.clientY - r.top) / r.height - 0.5
  posterTilt.value = { x: -py * 12, y: px * 12 }
}

function resetPosterTilt(): void {
  posterTilt.value = { x: 0, y: 0 }
}

const confettiParticles = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2
  const dist = 120 + (i % 4) * 55
  return {
    i,
    x: `${Math.round(Math.cos(angle) * dist)}px`,
    y: `${Math.round(Math.sin(angle) * dist)}px`,
    rot: `${(i * 47) % 360}deg`,
    color: ['#3ecf8e', '#fbbf24', '#f472b6', '#38bdf8', '#c084fc', '#fb7185'][i % 6],
  }
})

const s = computed(() => props.digest.summary)
const listening = computed(() => s.value.listening)
const topTrack = computed(() => listening.value.top_track)
const topArtist = computed(() => listening.value.top_artist)
const topTracks = computed(() =>
  listening.value.top_tracks?.length
    ? listening.value.top_tracks
    : topTrack.value ? [topTrack.value] : [],
)
const topArtists = computed(() =>
  listening.value.top_artists?.length
    ? listening.value.top_artists
    : topArtist.value ? [topArtist.value] : [],
)

const periodTitle = computed(() => {
  if (props.mode === 'year') return `${props.digest.label} Wrapped`
  if (props.mode === 'month') return `${props.digest.label} Recap`
  return `Week ${props.digest.iso_week ?? ''}`.trim()
})

const slides = computed<Slide[]>(() => {
  const list: Slide[] = [
    { kind: 'intro', bg: 'linear-gradient(145deg, #051811, #140a21 55%, #231107)', accent: '#3ecf8e', eyebrow: periodTitle.value, beats: 1, durationMs: 6500, backdrop: topTrack.value?.album_image_url },
    { kind: 'listening', bg: 'linear-gradient(155deg, #042519, #093525 50%, #051618)', accent: '#22e57c', eyebrow: 'Time in sound', beats: 3, durationMs: 11400, backdrop: topTrack.value?.album_image_url },
  ]
  if (s.value.insights?.listening.binge_day || s.value.insights?.listening.most_replayed_in_day) {
    list.push({ kind: 'binge', bg: 'linear-gradient(145deg, #04392b, #065f46 50%, #022019)', accent: '#34d399', eyebrow: 'Binge record', beats: 3, durationMs: 11400 })
  }
  if (listening.value.hours?.some((h) => h > 0)) {
    list.push({ kind: 'clock', bg: 'linear-gradient(160deg, #061326, #131c4a 55%, #071e2b)', accent: '#38bdf8', eyebrow: 'Your clock', beats: 2, durationMs: 9000 })
  }
  if (listening.value.days?.some((d) => d.minutes > 0)) {
    list.push({ kind: 'rhythm', bg: 'linear-gradient(155deg, #042b2b, #0f172a 55%, #172554)', accent: '#2dd4bf', eyebrow: 'Weekly rhythm', beats: 1, durationMs: 7800 })
  }
  if (listening.value.vibe) {
    list.push({ kind: 'vibe', bg: 'linear-gradient(145deg, #2b071e, #240c3d 55%, #301109)', accent: '#f472b6', eyebrow: 'Audio DNA', beats: 2, durationMs: 9000 })
  }
  if (listening.value.top_genre) {
    list.push({ kind: 'genre', bg: 'linear-gradient(145deg, #1d0936, #4a044e 55%, #0f172a)', accent: '#e879f9', eyebrow: 'Sound universe', beats: 1, durationMs: 7200 })
  }
  if (listening.value.archetype) {
    list.push({ kind: 'archetype', bg: 'linear-gradient(145deg, #211705, #09241b 55%, #1d0e2f)', accent: '#fbbf24', eyebrow: 'Your archetype', beats: 2, durationMs: 8500, backdrop: topArtist.value?.image_url })
  }
  if (topTracks.value.length) {
    list.push({ kind: 'tracks', bg: 'linear-gradient(150deg, #1b082e, #360f2d 55%, #110a22)', accent: '#c084fc', eyebrow: 'Heavy rotation', beats: 2, durationMs: 9800, backdrop: topTrack.value?.album_image_url })
  }
  if (topArtists.value.length) {
    list.push({ kind: 'artists', bg: 'linear-gradient(145deg, #291405, #380b14 55%, #140c08)', accent: '#fbbf24', eyebrow: 'On repeat', beats: 2, durationMs: 9800, backdrop: topArtist.value?.image_url })
  }
  if ((listening.value.unique_tracks ?? 0) > 0) {
    list.push({ kind: 'facts', bg: 'linear-gradient(155deg, #05262a, #191038 55%, #082118)', accent: '#2dd4bf', eyebrow: 'By the numbers', beats: 1, durationMs: 7500 })
  }
  if (s.value.insights?.github && (s.value.insights.github.contributions > 0 || s.value.insights.github.merged_pr_count > 0)) {
    list.push({ kind: 'code', bg: 'linear-gradient(145deg, #11153f, #1d4ed8 55%, #0b1120)', accent: '#60a5fa', eyebrow: 'Code & ship', beats: 2, durationMs: 9200 })
  }
  if (s.value.insights?.f1 && s.value.insights.f1.laps_synced > 0) {
    list.push({ kind: 'telemetry', bg: 'linear-gradient(145deg, #3b0808, #b91c1c 55%, #170606)', accent: '#fb7185', eyebrow: 'F1 Telemetry', beats: 2, durationMs: 9000 })
  }
  if (s.value.sports.highlights.length || s.value.f1) {
    list.push({ kind: 'sports', bg: 'linear-gradient(155deg, #061c2d, #0a2e22 55%, #071321)', accent: '#38bdf8', eyebrow: 'Sports & F1', beats: 2, durationMs: 9800 })
  }
  if (s.value.insights?.sports.closest_match) {
    list.push({ kind: 'thriller', bg: 'linear-gradient(145deg, #2c1006, #431407 55%, #111827)', accent: '#fb923c', eyebrow: 'Closest thriller', beats: 1, durationMs: 7600 })
  }
  if (s.value.cellar.items.length || s.value.library.items.length || s.value.github.repos.length) {
    list.push({ kind: 'cellar', bg: 'linear-gradient(145deg, #2b0916, #2d1606 55%, #160a1d)', accent: '#fb7185', eyebrow: 'Beyond the speakers', beats: 1, durationMs: 8000 })
  }
  if (s.value.insights?.life) {
    list.push({ kind: 'nexus', bg: 'linear-gradient(145deg, #041f1c, #0f172a 55%, #1e1b4b)', accent: '#34d399', eyebrow: 'Inside your Nexus', beats: 1, durationMs: 8000 })
  }
  list.push({ kind: 'finale', bg: 'linear-gradient(145deg, #061c15, #14102b 55%, #241506)', accent: '#3ecf8e', eyebrow: `${periodTitle.value} · Poster`, beats: 1, durationMs: 14000, backdrop: topTrack.value?.album_image_url })
  return list
})

const activeSlide = computed(() => slides.value[current.value] ?? slides.value[0])
const animatedMinutes = computed(() => Math.round(listening.value.minutes * countFactor.value))
const animatedHours = computed(() => Math.round((listening.value.minutes / 60) * countFactor.value))
const animatedPlays = computed(() => Math.round(listening.value.plays * countFactor.value))
const animatedLaps = computed(() => Math.round((s.value.insights?.f1.laps_synced ?? 0) * countFactor.value))
const animatedContribs = computed(() => Math.round((s.value.insights?.github.contributions ?? 0) * countFactor.value))
const maxArtistPlays = computed(() => Math.max(1, ...topArtists.value.map((a) => a.plays)))

const bpmPulseSec = computed(() => {
  const bpm = listening.value.vibe?.tempo
  if (!bpm || bpm < 60) return '0.6s'
  return `${(60 / bpm).toFixed(2)}s`
})

const gpEquivalents = computed(() => {
  const laps = s.value.insights?.f1.laps_synced ?? 0
  return Math.max(1, Math.round(laps / 58))
})

const flightEquivalents = computed(() => {
  const hours = listening.value.minutes / 60
  return Math.max(1, Math.round(hours / 2.2)) // JNB -> CPT ~2.2h flight
})

const vibeVerdict = computed(() => {
  const v = listening.value.vibe
  if (!v) return ''
  if (v.energy >= 0.72 && v.valence >= 0.55) return 'Pure festival energy.'
  if (v.energy >= 0.72) return 'High-voltage drive.'
  if (v.valence >= 0.6) return 'Sunny, feel-good grooves.'
  if (v.acousticness >= 0.5) return 'Intimate & unplugged.'
  return 'Smooth, balanced rotation.'
})

// Deterministic matrix dots for the Code slide
const matrixDots = computed(() => {
  const count = s.value.insights?.github.contributions ?? 0
  return Array.from({ length: 42 }, (_, i) => {
    const score = (i * 17 + count) % 11
    return score > 8 ? 3 : score > 5 ? 2 : score > 3 ? 1 : 0
  })
})

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

async function copySummary(): Promise<void> {
  const txt = [
    `${periodTitle.value} · Nexus Wrapped`,
    listening.value.archetype ? `Archetype: ${listening.value.archetype.name}` : '',
    `Listened: ${formatDuration(listening.value.minutes)} (${listening.value.plays.toLocaleString()} plays)`,
    topTrack.value ? `#1 Track: ${topTrack.value.name} — ${topTrack.value.artist}` : '',
    topArtist.value ? `#1 Artist: ${topArtist.value.name}` : '',
    s.value.insights?.f1.laps_synced ? `F1 laps synced: ${s.value.insights.f1.laps_synced.toLocaleString()}` : '',
    s.value.insights?.github.contributions ? `GitHub contributions: ${s.value.insights.github.contributions}` : '',
  ].filter(Boolean).join('\n')
  try {
    await navigator.clipboard.writeText(txt)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2200)
  } catch {
    copied.value = false
  }
}

function resetCountUp(): void {
  countFactor.value = 0
  const start = performance.now()
  const animate = (now: number) => {
    const t = Math.min(1, (now - start) / 850)
    countFactor.value = 1 - Math.pow(1 - t, 3)
    if (t < 1) requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)
}

function go(index: number): void {
  const clamped = Math.max(0, Math.min(slides.value.length - 1, index))
  if (clamped !== current.value) {
    current.value = clamped
    beat.value = 0
    progress.value = 0
    resetCountUp()
  }
}

function next(): void {
  // Advance beat first inside multi-beat slides!
  if (beat.value < activeSlide.value.beats - 1) {
    beat.value++
    progress.value = beat.value / activeSlide.value.beats
    return
  }
  if (current.value >= slides.value.length - 1) {
    emit('close')
    return
  }
  go(current.value + 1)
}

function prev(): void {
  if (beat.value > 0) {
    beat.value--
    progress.value = beat.value / activeSlide.value.beats
    return
  }
  if (current.value <= 0) {
    progress.value = 0
    return
  }
  go(current.value - 1)
}

function setBeat(b: number): void {
  beat.value = Math.max(0, Math.min(activeSlide.value.beats - 1, b))
  progress.value = beat.value / activeSlide.value.beats
}

function tick(ts: number): void {
  if (!props.open) return
  if (lastTs === 0) lastTs = ts
  const dt = ts - lastTs
  lastTs = ts
  if (!paused.value) {
    progress.value += dt / activeSlide.value.durationMs
    const nextBeat = Math.min(
      activeSlide.value.beats - 1,
      Math.floor(progress.value * activeSlide.value.beats),
    )
    if (nextBeat !== beat.value) {
      beat.value = nextBeat
    }
    if (progress.value >= 1) {
      progress.value = 0
      beat.value = 0
      if (current.value < slides.value.length - 1) {
        current.value++
        resetCountUp()
      } else {
        paused.value = true
        progress.value = 1
      }
    }
  }
  rafId = requestAnimationFrame(tick)
}

function onKey(e: KeyboardEvent): void {
  if (!props.open) return
  if (e.key === 'Escape') emit('close')
  else if (e.key === 'ArrowRight') next()
  else if (e.key === 'ArrowLeft') prev()
  else if (e.key === ' ') {
    e.preventDefault()
    paused.value = !paused.value
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      current.value = 0
      beat.value = 0
      progress.value = 0
      paused.value = false
      showHint.value = true
      setTimeout(() => { showHint.value = false }, 4500)
      lastTs = 0
      resetCountUp()
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(tick)
      document.body.style.overflow = 'hidden'
    } else {
      cancelAnimationFrame(rafId)
      document.body.style.overflow = ''
    }
  },
)

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  cancelAnimationFrame(rafId)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="story-fade">
      <div
        v-if="open"
        class="story-overlay"
        :style="{ background: activeSlide.bg, '--story-acc': activeSlide.accent, '--bpm-sec': bpmPulseSec }"
        role="dialog"
        aria-modal="true"
        :aria-label="`${periodTitle} story`"
        :class="{ holding }"
        @pointerdown="onPointerDown"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
      >
        <!-- Full-bleed drifting backdrop art -->
        <Transition name="bg-fade">
          <img
            v-if="activeSlide.backdrop"
            :key="activeSlide.kind + activeSlide.backdrop"
            :src="activeSlide.backdrop"
            alt=""
            class="story-backdrop"
            aria-hidden="true"
          />
        </Transition>

        <!-- Moving ribbons & orbs -->
        <div class="orb orb-a" aria-hidden="true" />
        <div class="orb orb-b" aria-hidden="true" />
        <div class="eq-floor" aria-hidden="true">
          <i v-for="n in 18" :key="n" :style="{ '--i': n }" />
        </div>

        <!-- Top progress bars -->
        <div class="story-bars">
          <button
            v-for="(sl, idx) in slides"
            :key="sl.kind"
            type="button"
            class="bar-track"
            :aria-label="`Go to slide ${idx + 1}`"
            @click="go(idx)"
          >
            <i
              class="bar-fill"
              :style="{ width: idx < current ? '100%' : idx === current ? `${Math.round(progress * 100)}%` : '0%' }"
            />
          </button>
        </div>

        <div class="story-head">
          <span class="story-eyebrow">{{ activeSlide.eyebrow }}</span>
          <div class="story-controls">
            <button type="button" class="ctrl-btn" :aria-label="paused ? 'Play' : 'Pause'" @click="paused = !paused">
              <NxIcon :name="paused ? 'play' : 'pause'" :size="16" />
            </button>
            <button type="button" class="ctrl-btn" aria-label="Close recap" @click="emit('close')">
              <NxIcon name="close" :size="18" />
            </button>
          </div>
        </div>

        <button type="button" class="tap-zone left" aria-label="Previous" @click="prev" />
        <button type="button" class="tap-zone right" aria-label="Next" @click="next" />

        <div class="story-stage">
          <Transition name="cinema-swap" mode="out-in">
            <!-- INTRO -->
            <div v-if="activeSlide.kind === 'intro'" key="intro" class="slide center">
              <div class="vinyl-stage">
                <div class="pulse-ring" />
                <img v-if="topTrack?.album_image_url" :src="topTrack.album_image_url" alt="" class="intro-art spin-float" />
                <span v-else class="intro-art fallback"><NxIcon name="sparkles" :size="52" /></span>
              </div>
              <p class="kicker fly-1">{{ periodTitle }}</p>
              <h2 class="display fly-2">{{ digest.headline }}</h2>
              <p class="lead fly-3">Tap anywhere right to step through every beat.</p>
            </div>

            <!-- TIME IN SOUND (3 MID-SLIDE FLIP BEATS!) -->
            <div v-else-if="activeSlide.kind === 'listening'" key="listening" class="slide center">
              <div class="unit-ticker">
                <span :class="{ active: beat === 0 }">Hours</span>
                <span :class="{ active: beat === 1 }">Minutes</span>
                <span :class="{ active: beat === 2 }">Days</span>
              </div>
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="l0" class="beat-block">
                  <p class="kicker">You lived inside sound for</p>
                  <div class="mega glow">{{ animatedHours.toLocaleString() }}h</div>
                  <p class="lead">across <b>{{ animatedPlays.toLocaleString() }}</b> plays.</p>
                </div>
                <div v-else-if="beat === 1" key="l1" class="beat-block">
                  <p class="kicker">Put another way</p>
                  <div class="mega glow">{{ animatedMinutes.toLocaleString() }}</div>
                  <p class="lead">pure minutes of music.</p>
                </div>
                <div v-else key="l2" class="beat-block">
                  <p class="kicker">That’s</p>
                  <div class="mega glow">{{ s.insights?.listening.nonstop_days ?? 0 }} days</div>
                  <p class="lead">non-stop — roughly <b>{{ flightEquivalents }}</b> flights from Joburg to Cape Town.</p>
                </div>
              </Transition>
            </div>

            <!-- BINGE RECORD (3 BEATS!) -->
            <div v-else-if="activeSlide.kind === 'binge' && s.insights?.listening" key="binge" class="slide center">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="b0" class="beat-block">
                  <p class="kicker">Unstoppable</p>
                  <div class="mega glow">{{ s.insights.listening.longest_streak_days }}d</div>
                  <p class="lead">longest consecutive listening streak.</p>
                </div>
                <div v-else-if="beat === 1 && s.insights.listening.binge_day" key="b1" class="beat-block">
                  <p class="kicker">Biggest binge day</p>
                  <div class="mega glow">{{ s.insights.listening.binge_day.plays }}×</div>
                  <p class="lead">tracks played on <b>{{ s.insights.listening.binge_day.date }}</b>.</p>
                </div>
                <div v-else-if="s.insights.listening.most_replayed_in_day" key="b2" class="beat-block">
                  <p class="kicker">Single-day obsession</p>
                  <div class="mega glow">{{ s.insights.listening.most_replayed_in_day.plays }}×</div>
                  <p class="lead"><b>{{ s.insights.listening.most_replayed_in_day.track }}</b> on {{ s.insights.listening.most_replayed_in_day.date }}.</p>
                </div>
              </Transition>
            </div>

            <!-- LISTENING CLOCK (2 BEATS!) -->
            <div v-else-if="activeSlide.kind === 'clock'" key="clock" class="slide center">
              <p class="kicker">
                {{ hoveredHour != null ? `${String(hoveredHour).padStart(2, '0')}:00 · ${listening.hours?.[hoveredHour] ?? 0} plays` : (beat === 0 ? 'When you press play' : `${listening.night_share ?? 0}% after dark`) }}
              </p>
              <h3 class="slide-title">Peak hour: {{ String(listening.peak_hour ?? 0).padStart(2, '0') }}:00</h3>
              <div class="story-clock" @mouseleave="hoveredHour = null">
                <i
                  v-for="(cnt, h) in listening.hours"
                  :key="h"
                  :style="{
                    height: cnt > 0 ? `${Math.max(10, Math.round((cnt / Math.max(1, ...(listening.hours ?? [1]))) * 100))}%` : '4px',
                    '--i': h,
                  }"
                  :class="{
                    peak: hoveredHour != null ? h === hoveredHour : (beat === 0 ? h === listening.peak_hour : (h >= 22 || h < 5)),
                  }"
                  @mouseenter="hoveredHour = h"
                />
              </div>
              <div class="story-clock-axis">
                <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span>
              </div>
            </div>

            <!-- AUDIO DNA (2 BEATS + LIVE BPM PULSE!) -->
            <div v-else-if="activeSlide.kind === 'vibe' && listening.vibe" key="vibe" class="slide center">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="v0" class="beat-block">
                  <div class="bpm-ring">
                    <b>{{ listening.vibe.tempo ?? '—' }}</b>
                    <span>BPM</span>
                  </div>
                  <h3 class="slide-title">{{ vibeVerdict }}</h3>
                </div>
                <div v-else key="v1" class="beat-block full">
                  <p class="kicker">Your Audio DNA</p>
                  <div class="dna-list">
                    <div class="dna-row" style="--i: 0">
                      <span>Energy</span>
                      <div class="dna-track"><i :style="{ '--w': `${Math.round(listening.vibe.energy * 100)}%` }" /></div>
                      <b>{{ listening.vibe.energy.toFixed(2) }}</b>
                    </div>
                    <div class="dna-row" style="--i: 1">
                      <span>Valence</span>
                      <div class="dna-track"><i :style="{ '--w': `${Math.round(listening.vibe.valence * 100)}%` }" /></div>
                      <b>{{ listening.vibe.valence.toFixed(2) }}</b>
                    </div>
                    <div class="dna-row" style="--i: 2">
                      <span>Danceability</span>
                      <div class="dna-track"><i :style="{ '--w': `${Math.round(listening.vibe.danceability * 100)}%` }" /></div>
                      <b>{{ listening.vibe.danceability.toFixed(2) }}</b>
                    </div>
                    <div class="dna-row" style="--i: 3">
                      <span>Acoustic</span>
                      <div class="dna-track"><i :style="{ '--w': `${Math.round(listening.vibe.acousticness * 100)}%` }" /></div>
                      <b>{{ listening.vibe.acousticness.toFixed(2) }}</b>
                    </div>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- ARCHETYPE (2 BEATS!) -->
            <div v-else-if="activeSlide.kind === 'archetype' && listening.archetype" key="archetype" class="slide center">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="a0" class="beat-block">
                  <p class="kicker">We analyzed your habits…</p>
                  <h2 class="display">Your listening persona is ready.</h2>
                </div>
                <div v-else key="a1" class="arch-stamp zoom-in">
                  <span class="kicker">Official persona</span>
                  <h2 class="display">{{ listening.archetype.name }}</h2>
                  <p class="lead">{{ listening.archetype.tagline }}</p>
                  <span v-if="listening.top_genre" class="genre-pill">{{ listening.top_genre }}</span>
                </div>
              </Transition>
            </div>

            <!-- TOP TRACKS (2 BEATS!) -->
            <div v-else-if="activeSlide.kind === 'tracks'" key="tracks" class="slide">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="tr0" class="beat-block center-all">
                  <img v-if="topTracks[0].album_image_url" :src="topTracks[0].album_image_url" alt="" class="intro-art spin-float" />
                  <p class="kicker">#1 Anthem · {{ topTracks[0].plays }}×</p>
                  <h2 class="display">{{ topTracks[0].name }}</h2>
                  <p class="lead">{{ topTracks[0].artist }}</p>
                </div>
                <div v-else key="tr1" class="beat-block full">
                  <p class="kicker">Your Top 5</p>
                  <div class="podium">
                    <div v-for="(t, i) in topTracks" :key="`${t.name}-${i}`" class="podium-row" :class="i % 2 === 0 ? 'from-left' : 'from-right'" :style="{ '--i': i }">
                      <span class="p-rank">{{ i + 1 }}</span>
                      <img v-if="t.album_image_url" :src="t.album_image_url" alt="" class="p-art" />
                      <div class="p-main">
                        <strong>{{ t.name }}</strong>
                        <span>{{ t.artist }}</span>
                      </div>
                      <span class="p-val">{{ t.plays }}×</span>
                    </div>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- TOP ARTISTS (2 BEATS + ALL 5 AVATARS!) -->
            <div v-else-if="activeSlide.kind === 'artists'" key="artists" class="slide">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="ar0" class="beat-block center-all">
                  <img v-if="topArtists[0].image_url" :src="topArtists[0].image_url" alt="" class="big-avatar zoom-in" />
                  <p class="kicker">#1 Artist</p>
                  <h2 class="display">{{ topArtists[0].name }}</h2>
                  <p class="lead">{{ topArtists[0].plays.toLocaleString() }} plays · {{ topArtists[0].minutes.toLocaleString() }} minutes</p>
                </div>
                <div v-else key="ar1" class="beat-block full">
                  <p class="kicker">Soundtrack leaders</p>
                  <div class="podium">
                    <div v-for="(a, i) in topArtists" :key="`${a.name}-${i}`" class="podium-row" :class="i % 2 === 0 ? 'from-left' : 'from-right'" :style="{ '--i': i }">
                      <span class="p-rank">{{ i + 1 }}</span>
                      <img v-if="a.image_url" :src="a.image_url" alt="" class="p-avatar" />
                      <span v-else class="p-avatar fallback">{{ a.name[0]?.toUpperCase() }}</span>
                      <div class="p-main">
                        <strong>{{ a.name }}</strong>
                        <div class="inline-bar"><i :style="{ width: `${Math.max(8, Math.round((a.plays / maxArtistPlays) * 100))}%` }" /></div>
                      </div>
                      <span class="p-val">{{ a.plays }}×</span>
                    </div>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- WEEKLY RHYTHM -->
            <div v-else-if="activeSlide.kind === 'rhythm'" key="rhythm" class="slide center">
              <p class="kicker fly-1">Your rhythm</p>
              <h3 class="slide-title fly-2">
                {{ listening.peak_day ? `${listening.peak_day.day_name} hit hardest.` : 'Every day had a beat.' }}
              </h3>
              <p v-if="listening.peak_day" class="lead fly-3">
                <b>{{ formatDuration(listening.peak_day.minutes) }}</b> on your biggest day of the week.
              </p>
              <div class="rhythm-bars">
                <div v-for="(d, i) in listening.days" :key="d.date" class="rb-col" :style="{ '--i': i }">
                  <div class="rb-track">
                    <i
                      :style="{
                        height: d.minutes > 0 ? `${Math.max(12, Math.round((d.minutes / Math.max(1, ...listening.days.map((x) => x.minutes))) * 100))}%` : '4px',
                      }"
                      :class="{ peak: d.day_name === listening.peak_day?.day_name }"
                    />
                  </div>
                  <span>{{ d.label }}</span>
                </div>
              </div>
            </div>

            <!-- SOUND UNIVERSE / GENRE -->
            <div v-else-if="activeSlide.kind === 'genre'" key="genre" class="slide center">
              <p class="kicker fly-1">Your sound universe</p>
              <div class="orbit-stage">
                <div class="orbit-ring r1" />
                <div class="orbit-ring r2" />
                <div class="genre-core zoom-in">
                  <span>#1 GENRE</span>
                  <strong>{{ listening.top_genre }}</strong>
                </div>
              </div>
              <p class="lead fly-2">Defining the mood across <b>{{ (listening.unique_artists ?? 0).toLocaleString() }}</b> artists.</p>
            </div>

            <!-- CLOSEST THRILLER -->
            <div v-else-if="activeSlide.kind === 'thriller' && s.insights?.sports.closest_match" key="thriller" class="slide center">
              <p class="kicker fly-1">Closest thriller</p>
              <div class="mega glow zoom-in">{{ s.insights.sports.closest_match.score }}</div>
              <h3 class="slide-title fly-2">{{ s.insights.sports.closest_match.match }}</h3>
              <span class="f1-banner fly-3">
                {{ s.insights.sports.closest_match.league || 'Matchday' }} · decided by <b>{{ s.insights.sports.closest_match.margin }}</b>
              </span>
            </div>

            <!-- INSIDE YOUR NEXUS (META STATS) -->
            <div v-else-if="activeSlide.kind === 'nexus' && s.insights?.life" key="nexus" class="slide center">
              <p class="kicker fly-1">Inside your Nexus</p>
              <h3 class="slide-title fly-2">Everything you tracked, in one place.</h3>
              <div class="facts-grid">
                <div class="fact-box tilt-l" style="--i: 0"><b>{{ s.insights.life.activity_events }}</b><span>life events</span></div>
                <div class="fact-box tilt-r" style="--i: 1"><b>{{ s.insights.life.total_cellar }}</b><span>cellar wines</span></div>
                <div class="fact-box tilt-r" style="--i: 2"><b>{{ s.insights.life.total_books }}</b><span>library books</span></div>
                <div class="fact-box tilt-l" style="--i: 3"><b>{{ (s.insights.f1.laps_synced + listening.plays).toLocaleString() }}</b><span>data points</span></div>
              </div>
            </div>

            <!-- BY THE NUMBERS -->
            <div v-else-if="activeSlide.kind === 'facts'" key="facts" class="slide center">
              <p class="kicker">By the numbers</p>
              <div class="facts-grid">
                <div class="fact-box tilt-l" style="--i: 0"><b>{{ (listening.unique_tracks ?? 0).toLocaleString() }}</b><span>unique tracks</span></div>
                <div class="fact-box tilt-r" style="--i: 1"><b>{{ (listening.unique_artists ?? 0).toLocaleString() }}</b><span>unique artists</span></div>
                <div class="fact-box tilt-r" style="--i: 2"><b>{{ listening.repeat_rate ?? 0 }}%</b><span>repeat rate</span></div>
                <div class="fact-box tilt-l" style="--i: 3"><b>{{ listening.loyalty_percent ?? 0 }}%</b><span>#1 artist share</span></div>
              </div>
            </div>

            <!-- CODE & SHIP (2 BEATS + ANIMATED CONTRIBUTION MATRIX!) -->
            <div v-else-if="activeSlide.kind === 'code' && s.insights?.github" key="code" class="slide center">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="c0" class="beat-block">
                  <div class="dot-matrix">
                    <i v-for="(lvl, i) in matrixDots" :key="i" :class="`lvl-${lvl}`" :style="{ '--i': i }" />
                  </div>
                  <div class="mega glow">{{ animatedContribs }}</div>
                  <p class="lead">contributions shipped.</p>
                </div>
                <div v-else key="c1" class="beat-block">
                  <p class="kicker">Ship velocity</p>
                  <h3 class="slide-title">{{ s.insights.github.merged_pr_count }} PRs merged · {{ s.insights.github.longest_streak }}d streak</h3>
                  <div v-if="s.insights.github.busiest_day" class="f1-banner">
                    Peak day: <b>{{ s.insights.github.busiest_day.date }}</b> · {{ s.insights.github.busiest_day.count }} commits
                  </div>
                  <div v-if="s.insights.github.top_languages.length" class="lang-row">
                    <span v-for="l in s.insights.github.top_languages" :key="l.language">{{ l.language }} · {{ l.count }}</span>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- F1 TELEMETRY (2 BEATS + 5 START LIGHTS!) -->
            <div v-else-if="activeSlide.kind === 'telemetry' && s.insights?.f1" key="telemetry" class="slide center">
              <div class="start-lights">
                <i v-for="n in 5" :key="n" :class="{ off: beat === 1 }" :style="{ '--i': n }" />
              </div>
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="f0" class="beat-block">
                  <p class="kicker">Telemetry synced</p>
                  <div class="mega glow">{{ animatedLaps.toLocaleString() }}</div>
                  <p class="lead">F1 laps crunched.</p>
                </div>
                <div v-else key="f1" class="beat-block">
                  <p class="kicker">Put into perspective</p>
                  <div class="mega glow">{{ gpEquivalents }}×</div>
                  <p class="lead">full Grand Prix race distances across <b>{{ s.insights.f1.sessions_synced }}</b> sessions.</p>
                </div>
              </Transition>
            </div>

            <!-- SPORTS CHAOS (2 BEATS!) -->
            <div v-else-if="activeSlide.kind === 'sports'" key="sports" class="slide">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="sp0" class="beat-block center-all">
                  <p class="kicker">Matchday chaos</p>
                  <div class="mega glow">{{ (s.insights?.sports.total_points ?? 0).toLocaleString() }}</div>
                  <p class="lead">points &amp; goals across <b>{{ s.sports.count }}</b> tracked matches.</p>
                  <div v-if="s.insights?.sports.highest_scoring" class="f1-banner">
                    Shootout: <b>{{ s.insights.sports.highest_scoring.match }}</b> · {{ s.insights.sports.highest_scoring.score }}
                  </div>
                </div>
                <div v-else key="sp1" class="beat-block full">
                  <p class="kicker">Top results</p>
                  <div class="scores">
                    <div v-for="(ev, i) in s.sports.highlights.slice(0, 4)" :key="ev.id" class="score-card" :style="{ '--i': i }">
                      <div class="sc-team right from-left">
                        <span>{{ ev.home_team }}</span>
                        <img v-if="ev.home_badge_url" :src="ev.home_badge_url" alt="" class="sc-badge" />
                      </div>
                      <div class="sc-mid" :class="{ starred: ev.starred }">{{ ev.home_score }}–{{ ev.away_score }}</div>
                      <div class="sc-team from-right">
                        <img v-if="ev.away_badge_url" :src="ev.away_badge_url" alt="" class="sc-badge" />
                        <span>{{ ev.away_team }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- BEYOND THE SPEAKERS -->
            <div v-else-if="activeSlide.kind === 'cellar'" key="cellar" class="slide">
              <p class="kicker">Beyond the speakers</p>
              <h3 class="slide-title">{{ s.insights?.life.activity_events ?? 0 }} life moments logged.</h3>
              <div class="mosaic">
                <div v-for="(item, i) in s.cellar.items.slice(0, 4)" :key="`c-${i}`" class="tile" :style="{ '--i': i }">
                  <img v-if="item.image_url" :src="item.image_url" alt="" class="tile-img" />
                  <div class="tile-txt">
                    <span class="tile-tag">{{ item.tag }}</span>
                    <strong>{{ item.name }}</strong>
                  </div>
                </div>
                <div v-for="(b, i) in s.library.items.slice(0, 2)" :key="`b-${i}`" class="tile" :style="{ '--i': i + 4 }">
                  <img v-if="b.image_url" :src="b.image_url" alt="" class="tile-img" />
                  <div class="tile-txt">
                    <span class="tile-tag">{{ b.status }}</span>
                    <strong>{{ b.title }}</strong>
                  </div>
                </div>
              </div>
            </div>

            <!-- FINALE POSTER -->
            <div v-else key="finale" class="slide center">
              <div class="confetti-burst" aria-hidden="true">
                <i
                  v-for="p in confettiParticles"
                  :key="p.i"
                  :style="{ '--dx': p.x, '--dy': p.y, '--rot': p.rot, background: p.color }"
                />
              </div>
              <div
                class="poster zoom-in holo"
                :style="{ transform: `perspective(900px) rotateX(${posterTilt.x}deg) rotateY(${posterTilt.y}deg)` }"
                @mousemove="onPosterMove"
                @mouseleave="resetPosterTilt"
              >
                <div class="poster-top">
                  <img v-if="topTrack?.album_image_url" :src="topTrack.album_image_url" alt="" class="poster-art" />
                  <div class="poster-head">
                    <span class="kicker">{{ periodTitle }}</span>
                    <h3>Nexus Wrapped</h3>
                  </div>
                </div>
                <div class="poster-stats">
                  <div><b>{{ formatDuration(listening.minutes) }}</b><span>listened</span></div>
                  <div><b>{{ (s.insights?.f1.laps_synced ?? 0).toLocaleString() }}</b><span>F1 laps</span></div>
                  <div><b>{{ s.insights?.github.contributions ?? 0 }}</b><span>pushes</span></div>
                  <div><b>{{ s.insights?.sports.total_points ?? 0 }}</b><span>pts scored</span></div>
                </div>
                <div v-if="listening.archetype" class="poster-foot">
                  <span>Official Persona</span>
                  <strong>{{ listening.archetype.name }}</strong>
                </div>
              </div>
              <div class="finale-actions">
                <Button rounded severity="secondary" :label="copied ? 'Copied!' : 'Copy summary'" @click="copySummary">
                  <template #icon="{ class: iconClass }">
                    <NxIcon :name="copied ? 'check' : 'bookmark'" :size="16" :class="iconClass" />
                  </template>
                </Button>
                <Button rounded severity="contrast" label="Done" @click="emit('close')" />
              </div>
            </div>
          </Transition>
        </div>

        <!-- Bottom Footer + Interactive Beat Dots -->
        <div class="story-foot">
          <span>{{ current + 1 }} / {{ slides.length }}</span>
          <div v-if="activeSlide.beats > 1" class="beat-dots">
            <button
              v-for="b in activeSlide.beats"
              :key="b"
              type="button"
              :class="{ active: beat === b - 1 }"
              :aria-label="`Beat ${b}`"
              @click="setBeat(b - 1)"
            />
          </div>
          <span class="hint" :class="{ fade: !showHint }">Hold to pause · swipe or ← → · space</span>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.story-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  flex-direction: column;
  padding: 20px clamp(18px, 4vw, 48px) 24px;
  color: #f4f7f5;
  overflow: hidden;
  transition: background 0.8s ease;
}

.story-backdrop {
  position: fixed;
  inset: -40px;
  width: calc(100% + 80px);
  height: calc(100% + 80px);
  object-fit: cover;
  filter: blur(72px) saturate(1.7);
  opacity: 0.32;
  z-index: 0;
  pointer-events: none;
  animation: slowZoom 14s ease-in-out infinite alternate;
}

.orb {
  position: fixed;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.38;
  z-index: 0;
  pointer-events: none;
  background: var(--story-acc);
}

.orb-a { width: 42vw; height: 42vw; top: -14vw; left: -8vw; animation: orbDrift 11s ease-in-out infinite alternate; }
.orb-b { width: 34vw; height: 34vw; bottom: -12vw; right: -6vw; animation: orbDrift 15s ease-in-out infinite alternate-reverse; }

/* Ambient bouncing equalizer along bottom edge */
.eq-floor {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 44px;
  display: grid;
  grid-template-columns: repeat(18, minmax(0, 1fr));
  gap: 6px;
  padding: 0 24px;
  opacity: 0.14;
  pointer-events: none;
  z-index: 1;
  align-items: end;
}

.eq-floor i {
  display: block;
  width: 100%;
  height: 100%;
  background: var(--story-acc);
  border-radius: 6px 6px 0 0;
  animation: eqBounce 1.1s ease-in-out infinite alternate;
  animation-delay: calc(var(--i) * -0.13s);
}

.story-bars { display: flex; gap: 6px; position: relative; z-index: 4; }
.bar-track { flex: 1; height: 4px; padding: 0; border: 0; border-radius: 999px; background: rgba(255, 255, 255, 0.22); overflow: hidden; cursor: pointer; }
.bar-fill { display: block; height: 100%; background: #fff; border-radius: 999px; }

.story-head { display: flex; align-items: center; justify-content: space-between; margin-top: 14px; position: relative; z-index: 4; }
.story-eyebrow { font-size: 12px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: rgba(255, 255, 255, 0.8); }
.story-controls { display: flex; gap: 8px; }
.ctrl-btn { width: 38px; height: 38px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.22); background: rgba(0, 0, 0, 0.3); color: #fff; display: grid; place-items: center; cursor: pointer; backdrop-filter: blur(10px); }

.tap-zone { position: fixed; top: 76px; bottom: 56px; width: 30%; z-index: 3; background: transparent; border: 0; cursor: pointer; }
.tap-zone.left { left: 0; }
.tap-zone.right { right: 0; }

.story-stage { flex: 1; display: flex; align-items: center; justify-content: center; position: relative; z-index: 4; pointer-events: none; }
.slide { width: min(740px, 100%); display: flex; flex-direction: column; gap: 18px; pointer-events: auto; }
.slide.center { align-items: center; text-align: center; }

.beat-block { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 16px; width: 100%; }
.beat-block.full { align-items: stretch; text-align: left; }
.center-all { align-items: center; text-align: center; }

.kicker { margin: 0; font-size: 12.5px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--story-acc); }
.display { margin: 0; font-family: 'Instrument Serif', Georgia, serif; font-size: clamp(44px, 8vw, 88px); line-height: 0.94; font-weight: 400; }
.slide-title { margin: 0; font-family: 'Instrument Serif', Georgia, serif; font-size: clamp(32px, 5vw, 54px); line-height: 1.02; font-weight: 400; }
.mega { font-size: clamp(68px, 14vw, 138px); font-weight: 900; letter-spacing: -0.05em; line-height: 0.92; color: var(--story-acc); font-variant-numeric: tabular-nums; }
.mega.glow { text-shadow: 0 0 60px color-mix(in srgb, var(--story-acc) 55%, transparent); }
.lead { margin: 0; font-size: 18px; color: rgba(255, 255, 255, 0.85); max-width: 46ch; }

/* Intro Vinyl */
.vinyl-stage { position: relative; display: grid; place-items: center; }
.pulse-ring { position: absolute; width: 118%; height: 118%; border-radius: 30px; border: 2px solid var(--story-acc); animation: pulseOut 2.2s ease-out infinite; }
.intro-art { width: min(220px, 48vw); height: min(220px, 48vw); border-radius: 24px; object-fit: cover; box-shadow: 0 32px 80px rgba(0, 0, 0, 0.6); }
.intro-art.fallback { display: grid; place-items: center; background: rgba(255, 255, 255, 0.12); }
.spin-float { animation: floatTilt 5s ease-in-out infinite; }

/* BPM Pulse Ring */
.bpm-ring {
  width: 170px;
  height: 170px;
  border-radius: 50%;
  border: 4px solid var(--story-acc);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 60px color-mix(in srgb, var(--story-acc) 45%, transparent);
  animation: bpmBeat var(--bpm-sec) ease-in-out infinite;
}
.bpm-ring b { font-size: 56px; font-weight: 900; line-height: 1; }
.bpm-ring span { font-size: 12px; letter-spacing: 0.14em; color: var(--story-acc); font-weight: 700; }

/* Clock */
.story-clock { width: min(580px, 100%); height: 160px; display: grid; grid-template-columns: repeat(24, minmax(0, 1fr)); gap: 4px; align-items: end; }
.story-clock i { width: 100%; border-radius: 5px 5px 2px 2px; background: rgba(255, 255, 255, 0.28); transition: background 0.35s, box-shadow 0.35s; animation: riseBar 0.65s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i) * 18ms); }
.story-clock i.peak { background: var(--story-acc); box-shadow: 0 0 22px var(--story-acc); }
.story-clock-axis { width: min(580px, 100%); display: flex; justify-content: space-between; font-family: 'JetBrains Mono', monospace; font-size: 11px; color: rgba(255, 255, 255, 0.65); }

/* DNA Bars */
.dna-list { display: flex; flex-direction: column; gap: 14px; }
.dna-row { display: grid; grid-template-columns: 120px minmax(0, 1fr) 50px; align-items: center; gap: 12px; font-size: 14.5px; }
.dna-track { height: 12px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); overflow: hidden; }
.dna-track i { display: block; height: 100%; border-radius: 999px; background: var(--story-acc); width: var(--w, 0%); animation: growW 0.8s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i, 0) * 90ms); }
.dna-row b { text-align: right; font-variant-numeric: tabular-nums; }

/* Code Matrix */
.dot-matrix { display: grid; grid-template-columns: repeat(14, 14px); gap: 6px; margin-bottom: 8px; }
.dot-matrix i { width: 14px; height: 14px; border-radius: 4px; background: rgba(255, 255, 255, 0.12); animation: stickerPop 0.4s ease both; animation-delay: calc(var(--i) * 15ms); }
.dot-matrix i.lvl-1 { background: color-mix(in srgb, var(--story-acc) 40%, transparent); }
.dot-matrix i.lvl-2 { background: color-mix(in srgb, var(--story-acc) 72%, transparent); }
.dot-matrix i.lvl-3 { background: var(--story-acc); box-shadow: 0 0 12px var(--story-acc); }
.lang-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.lang-row span { padding: 6px 14px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); font-size: 13px; font-weight: 600; }

/* F1 Start Lights */
.start-lights { display: flex; gap: 12px; padding: 12px 18px; border-radius: 999px; background: rgba(0, 0, 0, 0.45); border: 1px solid rgba(255, 255, 255, 0.16); }
.start-lights i { width: 22px; height: 22px; border-radius: 50%; background: #ef4444; box-shadow: 0 0 18px #ef4444; transition: all 0.25s ease; }
.start-lights i.off { background: #22c55e; box-shadow: 0 0 18px #22c55e; }

/* Podium & Avatars */
.podium, .scores { display: flex; flex-direction: column; gap: 10px; }
.podium-row { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 16px; background: rgba(255, 255, 255, 0.09); }
.p-rank { font-family: 'JetBrains Mono', monospace; font-weight: 800; color: var(--story-acc); width: 18px; }
.p-art { width: 48px; height: 48px; border-radius: 10px; object-fit: cover; flex-shrink: 0; }
.p-avatar { width: 46px; height: 46px; border-radius: 50%; object-fit: cover; border: 2px solid var(--story-acc); flex-shrink: 0; }
.p-avatar.fallback { display: grid; place-items: center; font-weight: 800; background: rgba(255, 255, 255, 0.12); }
.big-avatar { width: 170px; height: 170px; border-radius: 50%; object-fit: cover; border: 4px solid var(--story-acc); box-shadow: 0 0 50px color-mix(in srgb, var(--story-acc) 45%, transparent); }
.p-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.p-main strong, .p-main span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.p-main span { font-size: 13px; color: rgba(255, 255, 255, 0.68); }
.inline-bar { height: 7px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); overflow: hidden; }
.inline-bar i { display: block; height: 100%; border-radius: 999px; background: var(--story-acc); }
.p-val { font-weight: 700; font-variant-numeric: tabular-nums; }

/* Archetype */
.arch-stamp { padding: 40px 36px; border-radius: 32px; background: rgba(0, 0, 0, 0.36); border: 2px solid color-mix(in srgb, var(--story-acc) 55%, transparent); backdrop-filter: blur(18px); display: flex; flex-direction: column; align-items: center; gap: 14px; }
.genre-pill { padding: 6px 16px; border-radius: 999px; background: var(--story-acc); color: #091310; font-weight: 800; font-size: 13px; }

/* Facts */
.facts-grid { width: min(540px, 100%); display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.fact-box { padding: 22px; border-radius: 22px; background: rgba(255, 255, 255, 0.09); border: 1px solid rgba(255, 255, 255, 0.16); display: flex; flex-direction: column; gap: 4px; animation: stickerPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i, 0) * 90ms); }
.fact-box.tilt-l { --r: -2deg; }
.fact-box.tilt-r { --r: 2deg; }
.fact-box b { font-size: clamp(32px, 5vw, 48px); font-weight: 900; color: var(--story-acc); }
.fact-box span { font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.07em; color: rgba(255, 255, 255, 0.72); }

/* Sports */
.score-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 14px 18px;
  border-radius: 20px;
  background: linear-gradient(120deg, rgba(255, 255, 255, 0.11), rgba(255, 255, 255, 0.05));
  border: 1px solid rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.28);
}
.sc-team { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 14px; min-width: 0; }
.sc-team.right { justify-content: flex-end; text-align: right; }
.sc-badge { width: 28px; height: 28px; object-fit: contain; flex-shrink: 0; }
.sc-mid { padding: 5px 12px; border-radius: 999px; background: rgba(0, 0, 0, 0.4); font-family: 'JetBrains Mono', monospace; font-weight: 700; white-space: nowrap; }
.sc-mid.starred { color: var(--story-acc); }
.f1-banner { display: inline-flex; align-items: center; gap: 10px; padding: 10px 16px; border-radius: 999px; background: rgba(255, 255, 255, 0.14); font-size: 14px; }

/* Mosaic */
.mosaic { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px; }
.tile { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 18px; background: rgba(255, 255, 255, 0.09); animation: stickerPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i) * 65ms); }
.tile-img { width: 100%; height: 110px; border-radius: 12px; object-fit: contain; background: rgba(255, 255, 255, 0.06); padding: 6px; }
.tile-txt { display: flex; flex-direction: column; min-width: 0; }
.tile-txt strong { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tile-tag { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--story-acc); }

/* Poster */
.poster { width: min(440px, 100%); padding: 28px; border-radius: 30px; background: linear-gradient(155deg, rgba(10, 22, 18, 0.88), rgba(16, 12, 28, 0.88)); border: 2px solid color-mix(in srgb, var(--story-acc) 55%, rgba(255, 255, 255, 0.22)); backdrop-filter: blur(20px); display: flex; flex-direction: column; gap: 22px; text-align: left; }
.poster-top { display: flex; align-items: center; gap: 14px; }
.poster-art { width: 72px; height: 72px; border-radius: 16px; object-fit: cover; }
.poster-head h3 { margin: 2px 0 0; font-family: 'Instrument Serif', Georgia, serif; font-size: 34px; font-weight: 400; }
.poster-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.poster-stats div { display: flex; flex-direction: column; }
.poster-stats b { font-size: 30px; font-weight: 900; color: var(--story-acc); }
.poster-stats span { font-size: 11px; color: rgba(255, 255, 255, 0.68); text-transform: uppercase; letter-spacing: 0.08em; }
.poster-foot { padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.14); display: flex; flex-direction: column; }
.poster-foot span { color: rgba(255, 255, 255, 0.62); font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.08em; }
.finale-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }

/* Footer + Truly Centered Beat Dots */
.story-foot {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.66);
  position: relative;
  z-index: 4;
}
.story-foot > span:first-child { justify-self: start; }
.story-foot > span.hint { justify-self: end; text-align: right; }
.beat-dots { display: flex; gap: 8px; justify-self: center; }

.rhythm-bars { width: min(500px, 100%); height: 150px; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 12px; margin-top: 8px; }
.rb-col { display: flex; flex-direction: column; align-items: center; gap: 8px; font-size: 12px; font-weight: 700; color: rgba(255, 255, 255, 0.72); }
.rb-track { width: 100%; height: 120px; display: flex; align-items: flex-end; }
.rb-track i { width: 100%; border-radius: 10px 10px 4px 4px; background: rgba(255, 255, 255, 0.25); animation: riseBar 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i) * 60ms); }
.rb-track i.peak { background: var(--story-acc); box-shadow: 0 0 28px color-mix(in srgb, var(--story-acc) 55%, transparent); }

.orbit-stage { position: relative; width: 260px; height: 260px; display: grid; place-items: center; margin: 6px 0; }
.orbit-ring { position: absolute; border-radius: 50%; border: 1.5px dashed color-mix(in srgb, var(--story-acc) 45%, transparent); }
.orbit-ring.r1 { width: 210px; height: 210px; animation: spinSlow 18s linear infinite; }
.orbit-ring.r2 { width: 260px; height: 260px; opacity: 0.55; animation: spinSlow 28s linear infinite reverse; }
.genre-core {
  padding: 28px 34px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--story-acc) 22%, rgba(0, 0, 0, 0.5));
  border: 2px solid var(--story-acc);
  backdrop-filter: blur(14px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  box-shadow: 0 0 60px color-mix(in srgb, var(--story-acc) 40%, transparent);
}
.genre-core span { font-size: 10px; font-weight: 800; letter-spacing: 0.14em; color: var(--story-acc); }
.genre-core strong { font-family: 'Instrument Serif', Georgia, serif; font-size: 32px; font-weight: 400; text-align: center; }

@keyframes spinSlow { to { transform: rotate(360deg); } }
.beat-dots button { width: 8px; height: 8px; padding: 0; border-radius: 999px; border: 0; background: rgba(255, 255, 255, 0.28); cursor: pointer; transition: width 0.2s, background 0.2s; }
.beat-dots button.active { width: 24px; background: var(--story-acc); }

.story-foot .hint { transition: opacity 0.6s ease; }
.story-foot .hint.fade { opacity: 0.25; }
.story-overlay.holding .story-bars,
.story-overlay.holding .story-head,
.story-overlay.holding .story-foot { opacity: 0.2; transition: opacity 0.2s ease; }

.unit-ticker {
  display: inline-flex;
  gap: 8px;
  padding: 4px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.14);
}
.unit-ticker span {
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.52);
  transition: background 0.25s, color 0.25s;
}
.unit-ticker span.active {
  background: var(--story-acc);
  color: #06140f;
}

.confetti-burst {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: grid;
  place-items: center;
  z-index: 0;
}
.confetti-burst i {
  position: absolute;
  width: 9px;
  height: 9px;
  border-radius: 2px;
  opacity: 0;
  animation: burst 1.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.poster.holo {
  position: relative;
  z-index: 2;
  transition: transform 0.12s ease-out;
  overflow: hidden;
}
.poster.holo::after {
  content: '';
  position: absolute;
  inset: -40%;
  background: linear-gradient(120deg, transparent 35%, rgba(255, 255, 255, 0.18) 50%, transparent 65%);
  transform: translateX(-100%) rotate(15deg);
  animation: shimmer 4.2s ease-in-out infinite;
  pointer-events: none;
}

@keyframes burst {
  0% { opacity: 1; transform: translate(0, 0) scale(0.4) rotate(0deg); }
  100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(1.1) rotate(var(--rot)); }
}
@keyframes shimmer {
  0% { transform: translateX(-100%) rotate(15deg); }
  45%, 100% { transform: translateX(120%) rotate(15deg); }
}

/* Animations */
.fly-1 { animation: flyUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) 40ms both; }
.fly-2 { animation: flyUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) 130ms both; }
.fly-3 { animation: flyUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) 220ms both; }
.zoom-in { animation: zoomPop 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
.from-left { animation: slideL 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i, 0) * 70ms); }
.from-right { animation: slideR 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i, 0) * 70ms); }

@keyframes flyUp { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: translateY(0); } }
@keyframes zoomPop { from { opacity: 0; transform: scale(0.7); } to { opacity: 1; transform: scale(1); } }
@keyframes slideL { from { opacity: 0; transform: translateX(-48px); } to { opacity: 1; transform: translateX(0); } }
@keyframes slideR { from { opacity: 0; transform: translateX(48px); } to { opacity: 1; transform: translateX(0); } }
@keyframes stickerPop { from { opacity: 0; transform: scale(0.55) rotate(0deg); } to { opacity: 1; transform: scale(1) rotate(var(--r, 0deg)); } }
@keyframes riseBar { from { transform: scaleY(0); transform-origin: bottom; } to { transform: scaleY(1); transform-origin: bottom; } }
@keyframes growW { from { transform: scaleX(0); transform-origin: left; } to { transform: scaleX(1); transform-origin: left; } }
@keyframes pulseOut { 0% { transform: scale(0.92); opacity: 0.55; } 100% { transform: scale(1.2); opacity: 0; } }
@keyframes orbDrift { from { transform: translate(0, 0) scale(1); } to { transform: translate(42px, 34px) scale(1.18); } }
@keyframes slowZoom { from { transform: scale(1); } to { transform: scale(1.12); } }
@keyframes floatTilt { 0%, 100% { transform: translateY(0) rotate(-3deg); } 50% { transform: translateY(-10px) rotate(3deg); } }
@keyframes bpmBeat { 0%, 100% { transform: scale(1); } 40% { transform: scale(1.09); } }
@keyframes eqBounce { from { transform: scaleY(0.18); transform-origin: bottom; } to { transform: scaleY(1); transform-origin: bottom; } }

.story-fade-enter-active, .story-fade-leave-active { transition: opacity 0.3s ease; }
.story-fade-enter-from, .story-fade-leave-to { opacity: 0; }
.bg-fade-enter-active, .bg-fade-leave-active { transition: opacity 0.8s ease; }
.bg-fade-enter-from, .bg-fade-leave-to { opacity: 0; }
.cinema-swap-enter-active, .cinema-swap-leave-active { transition: opacity 0.25s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
.cinema-swap-enter-from { opacity: 0; transform: scale(0.96) translateY(18px); }
.cinema-swap-leave-to { opacity: 0; transform: scale(1.04) translateY(-14px); }
.flip-beat-enter-active, .flip-beat-leave-active { transition: opacity 0.26s ease, transform 0.32s cubic-bezier(0.22, 1, 0.36, 1); }
.flip-beat-enter-from { opacity: 0; transform: translateY(24px) scale(0.92); }
.flip-beat-leave-to { opacity: 0; transform: translateY(-24px) scale(1.06); }

@media (max-width: 640px) {
  .dna-row { grid-template-columns: 92px minmax(0, 1fr) 44px; }
  .story-foot .hint { display: none; }
}
</style>
