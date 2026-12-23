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
  | 'streak'
  | 'binge'
  | 'clock'
  | 'afterdark'
  | 'rhythm'
  | 'vibe'
  | 'genre'
  | 'archetype'
  | 'loyalty'
  | 'tracks'
  | 'artists'
  | 'facts'
  | 'code'
  | 'languages'
  | 'telemetry'
  | 'f1_gp'
  | 'sports'
  | 'cellar'
  | 'nexus'
  | 'finale'

type SlideTheme =
  | 'cover'
  | 'acid'
  | 'emerald'
  | 'brutal'
  | 'blueprint'
  | 'twilight'
  | 'paper'
  | 'coral'
  | 'chrome'
  | 'card'
  | 'dial'
  | 'chart'
  | 'polaroid'
  | 'swiss'
  | 'terminal'
  | 'stack'
  | 'pitwall'
  | 'checkered'
  | 'stadium'
  | 'scrapbook'
  | 'index'
  | 'holo'

interface Slide {
  kind: SlideKind
  theme: SlideTheme
  bg: string
  fg: string
  muted: string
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
const posterGlare = ref({ x: 50, y: 50 })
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
  posterGlare.value = { x: Math.round((px + 0.5) * 100), y: Math.round((py + 0.5) * 100) }
}

function resetPosterTilt(): void {
  posterTilt.value = { x: 0, y: 0 }
  posterGlare.value = { x: 50, y: 50 }
}

const confettiParticles = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2
  const dist = 120 + (i % 4) * 58
  return {
    i,
    x: `${Math.round(Math.cos(angle) * dist)}px`,
    y: `${Math.round(Math.sin(angle) * dist)}px`,
    rot: `${(i * 47) % 360}deg`,
    color: ['#b8ff3d', '#ff5a5f', '#38bdf8', '#fbbf24', '#e879f9', '#34d399'][i % 6],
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
    {
      kind: 'intro',
      theme: 'cover',
      bg: 'linear-gradient(140deg, #0b0d0c 0%, #161426 52%, #1d120b 100%)',
      fg: '#f7f7f2',
      muted: 'rgba(247,247,242,0.72)',
      accent: '#b8ff3d',
      eyebrow: periodTitle.value,
      beats: 1,
      durationMs: 6500,
      backdrop: topTrack.value?.album_image_url,
    },
    {
      kind: 'listening',
      theme: 'acid',
      bg: 'linear-gradient(155deg, #c6ff4f 0%, #7dff8b 52%, #2ae8a4 100%)',
      fg: '#0b140d',
      muted: 'rgba(11,20,13,0.72)',
      accent: '#0b140d',
      eyebrow: 'Time in sound',
      beats: 3,
      durationMs: 11400,
    },
  ]
  if ((s.value.insights?.listening.longest_streak_days ?? 0) > 0) {
    list.push({
      kind: 'streak',
      theme: 'emerald',
      bg: 'linear-gradient(150deg, #022c22 0%, #065f46 58%, #042f2e 100%)',
      fg: '#ecfdf5',
      muted: 'rgba(236,253,245,0.74)',
      accent: '#6ee7b7',
      eyebrow: 'Streak',
      beats: 1,
      durationMs: 7400,
    })
  }
  if (s.value.insights?.listening.binge_day || s.value.insights?.listening.most_replayed_in_day) {
    list.push({
      kind: 'binge',
      theme: 'brutal',
      bg: 'linear-gradient(145deg, #0a1b16 0%, #0d2b22 100%)',
      fg: '#f5f5ef',
      muted: 'rgba(245,245,239,0.74)',
      accent: '#ff6b35',
      eyebrow: 'Binge record',
      beats: 2,
      durationMs: 9200,
    })
  }
  if (listening.value.hours?.some((h) => h > 0)) {
    list.push({
      kind: 'clock',
      theme: 'blueprint',
      bg: 'linear-gradient(165deg, #051126 0%, #0d1d47 60%, #06182c 100%)',
      fg: '#eef6ff',
      muted: 'rgba(238,246,255,0.68)',
      accent: '#38bdf8',
      eyebrow: 'Your clock',
      beats: 2,
      durationMs: 9000,
    })
    list.push({
      kind: 'afterdark',
      theme: 'twilight',
      bg: 'linear-gradient(90deg, #0c1445 0%, #1e1b4b 48%, #78350f 52%, #b45309 100%)',
      fg: '#fefce8',
      muted: 'rgba(254,252,232,0.78)',
      accent: '#fde047',
      eyebrow: 'Night vs day',
      beats: 1,
      durationMs: 7600,
    })
  }
  if (listening.value.days?.some((d) => d.minutes > 0)) {
    list.push({
      kind: 'rhythm',
      theme: 'paper',
      bg: 'linear-gradient(150deg, #f6f0e2 0%, #efe4cf 100%)',
      fg: '#161411',
      muted: 'rgba(22,20,17,0.68)',
      accent: '#e63946',
      eyebrow: 'Weekly rhythm',
      beats: 1,
      durationMs: 7800,
    })
  }
  if (listening.value.vibe) {
    list.push({
      kind: 'vibe',
      theme: 'coral',
      bg: 'linear-gradient(135deg, #ff3e7f 0%, #b5179e 55%, #3a0ca3 100%)',
      fg: '#fff9fc',
      muted: 'rgba(255,249,252,0.8)',
      accent: '#ffe066',
      eyebrow: 'Audio DNA',
      beats: 2,
      durationMs: 9000,
    })
  }
  if (listening.value.top_genre) {
    list.push({
      kind: 'genre',
      theme: 'chrome',
      bg: 'linear-gradient(150deg, #090612 0%, #1c0b33 55%, #07111e 100%)',
      fg: '#faf5ff',
      muted: 'rgba(250,245,255,0.72)',
      accent: '#f0abfc',
      eyebrow: 'Sound universe',
      beats: 1,
      durationMs: 7200,
    })
  }
  if (listening.value.archetype) {
    list.push({
      kind: 'archetype',
      theme: 'card',
      bg: 'linear-gradient(145deg, #1b1305 0%, #0b1c15 55%, #190d29 100%)',
      fg: '#fffdf5',
      muted: 'rgba(255,253,245,0.72)',
      accent: '#fbbf24',
      eyebrow: 'Your archetype',
      beats: 2,
      durationMs: 8500,
      backdrop: topArtist.value?.image_url,
    })
  }
  if ((listening.value.repeat_rate ?? 0) > 0 || (listening.value.loyalty_percent ?? 0) > 0) {
    list.push({
      kind: 'loyalty',
      theme: 'dial',
      bg: 'linear-gradient(145deg, #1f0a24 0%, #4c1d95 58%, #0f172a 100%)',
      fg: '#faf5ff',
      muted: 'rgba(250,245,255,0.76)',
      accent: '#c084fc',
      eyebrow: 'Obsession meter',
      beats: 1,
      durationMs: 7400,
    })
  }
  if (topTracks.value.length) {
    list.push({
      kind: 'tracks',
      theme: 'chart',
      bg: 'linear-gradient(145deg, #1a062b 0%, #3d0f3a 58%, #0d0a1e 100%)',
      fg: '#fcf7ff',
      muted: 'rgba(252,247,255,0.74)',
      accent: '#d8b4fe',
      eyebrow: 'Heavy rotation',
      beats: 2,
      durationMs: 9800,
      backdrop: topTrack.value?.album_image_url,
    })
  }
  if (topArtists.value.length) {
    list.push({
      kind: 'artists',
      theme: 'polaroid',
      bg: 'linear-gradient(150deg, #ff7b00 0%, #c92a2a 60%, #2b0912 100%)',
      fg: '#fffaf2',
      muted: 'rgba(255,250,242,0.78)',
      accent: '#fff3b0',
      eyebrow: 'On repeat',
      beats: 2,
      durationMs: 9800,
    })
  }
  if ((listening.value.unique_tracks ?? 0) > 0) {
    list.push({
      kind: 'facts',
      theme: 'swiss',
      bg: '#101214',
      fg: '#f8fafc',
      muted: 'rgba(248,250,252,0.72)',
      accent: '#2dd4bf',
      eyebrow: 'By the numbers',
      beats: 1,
      durationMs: 7500,
    })
  }
  if (s.value.insights?.github && (s.value.insights.github.contributions > 0 || s.value.insights.github.merged_pr_count > 0)) {
    list.push({
      kind: 'code',
      theme: 'terminal',
      bg: 'linear-gradient(155deg, #060913 0%, #0d1b3d 65%, #071429 100%)',
      fg: '#e6f1ff',
      muted: 'rgba(230,241,255,0.7)',
      accent: '#60a5fa',
      eyebrow: 'Code & ship',
      beats: 2,
      durationMs: 9200,
    })
    if (s.value.insights.github.top_languages.length) {
      list.push({
        kind: 'languages',
        theme: 'stack',
        bg: '#0e172a',
        fg: '#f8fafc',
        muted: 'rgba(248,250,252,0.7)',
        accent: '#38bdf8',
        eyebrow: 'Tech stack',
        beats: 1,
        durationMs: 7400,
      })
    }
  }
  if (s.value.insights?.f1 && s.value.insights.f1.laps_synced > 0) {
    list.push({
      kind: 'telemetry',
      theme: 'pitwall',
      bg: 'linear-gradient(140deg, #1b0406 0%, #991b1b 55%, #0f0708 100%)',
      fg: '#fff5f5',
      muted: 'rgba(255,245,245,0.76)',
      accent: '#fca5a5',
      eyebrow: 'F1 Telemetry',
      beats: 2,
      durationMs: 9000,
    })
  }
  if (s.value.f1) {
    list.push({
      kind: 'f1_gp',
      theme: 'checkered',
      bg: 'linear-gradient(145deg, #18181b 0%, #27272a 60%, #7f1d1d 100%)',
      fg: '#fafafa',
      muted: 'rgba(250,250,250,0.74)',
      accent: '#f87171',
      eyebrow: 'Featured GP',
      beats: 1,
      durationMs: 7400,
    })
  }
  if (s.value.sports.count > 0 || featuredShootout.value) {
    list.push({
      kind: 'sports',
      theme: 'stadium',
      bg: 'linear-gradient(160deg, #04151f 0%, #083024 55%, #061420 100%)',
      fg: '#f2fbf7',
      muted: 'rgba(242,251,247,0.72)',
      accent: '#34d399',
      eyebrow: 'Matchday desk',
      beats: 1,
      durationMs: 8400,
    })
  }
  if (s.value.cellar.items.length || s.value.library.items.length || s.value.github.repos.length) {
    list.push({
      kind: 'cellar',
      theme: 'scrapbook',
      bg: 'linear-gradient(145deg, #271510 0%, #1c1421 60%, #120d14 100%)',
      fg: '#fbf7f2',
      muted: 'rgba(251,247,242,0.74)',
      accent: '#fb923c',
      eyebrow: 'Beyond the speakers',
      beats: 1,
      durationMs: 8200,
    })
  }
  if (s.value.insights?.life) {
    list.push({
      kind: 'nexus',
      theme: 'index',
      bg: '#f2efe9',
      fg: '#121210',
      muted: 'rgba(18,18,16,0.62)',
      accent: '#0f766e',
      eyebrow: 'Inside your Nexus',
      beats: 1,
      durationMs: 8000,
    })
  }
  list.push({
    kind: 'finale',
    theme: 'holo',
    bg: 'linear-gradient(145deg, #061812 0%, #150e2b 55%, #231507 100%)',
    fg: '#f7f9f7',
    muted: 'rgba(247,249,247,0.72)',
    accent: '#b8ff3d',
    eyebrow: `${periodTitle.value} · Poster`,
    beats: 1,
    durationMs: 14000,
    backdrop: topTrack.value?.album_image_url,
  })
  return list
})

const activeSlide = computed(() => slides.value[current.value] ?? slides.value[0])
const isLightSlide = computed(() => activeSlide.value.theme === 'acid' || activeSlide.value.theme === 'paper' || activeSlide.value.theme === 'index')
const animatedMinutes = computed(() => Math.round(listening.value.minutes * countFactor.value))
const animatedHours = computed(() => Math.round((listening.value.minutes / 60) * countFactor.value))
const animatedPlays = computed(() => Math.round(listening.value.plays * countFactor.value))
const animatedLaps = computed(() => Math.round((s.value.insights?.f1.laps_synced ?? 0) * countFactor.value))
const animatedContribs = computed(() => Math.round((s.value.insights?.github.contributions ?? 0) * countFactor.value))
const maxArtistPlays = computed(() => Math.max(1, ...topArtists.value.map((a) => a.plays)))
const maxDayMinutes = computed(() => Math.max(1, ...(listening.value.days ?? []).map((x) => x.minutes)))
const featuredShootout = computed(() => s.value.insights?.sports.highest_scoring ?? null)
const maxLangCount = computed(() => Math.max(1, ...(s.value.insights?.github.top_languages ?? []).map((l) => l.count)))
const nightShare = computed(() => Math.min(100, Math.max(0, listening.value.night_share ?? 0)))
const dayShare = computed(() => 100 - nightShare.value)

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
  return Math.max(1, Math.round(hours / 2.2))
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

const nexusRows = computed(() => {
  const life = s.value.insights?.life
  if (!life) return []
  return [
    { label: 'Life moments logged', value: life.activity_events.toLocaleString(), sub: 'across modules' },
    { label: 'Cellar bottles tracked', value: life.total_cellar.toLocaleString(), sub: 'in collection' },
    { label: 'Library books on shelf', value: life.total_books.toLocaleString(), sub: 'read & queued' },
    { label: 'Signals processed', value: ((s.value.insights?.f1.laps_synced ?? 0) + listening.value.plays).toLocaleString(), sub: 'laps + plays' },
  ]
})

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
    if (nextBeat !== beat.value) beat.value = nextBeat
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
        :class="[`theme-${activeSlide.theme}`, { holding, light: isLightSlide }]"
        :style="{
          background: activeSlide.bg,
          color: activeSlide.fg,
          '--story-fg': activeSlide.fg,
          '--story-muted': activeSlide.muted,
          '--story-acc': activeSlide.accent,
          '--bpm-sec': bpmPulseSec,
        }"
        role="dialog"
        aria-modal="true"
        :aria-label="`${periodTitle} story`"
        @pointerdown="onPointerDown"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
      >
        <!-- Backdrop texture layer changes per theme -->
        <div class="texture-layer" aria-hidden="true" />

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

        <div class="orb orb-a" aria-hidden="true" />
        <div class="orb orb-b" aria-hidden="true" />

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
            <!-- INTRO: EDITORIAL MAGAZINE COVER -->
            <div v-if="activeSlide.kind === 'intro'" key="intro" class="slide cover-layout">
              <div class="cover-copy">
                <span class="cover-pill fly-1">{{ periodTitle }} · Edition</span>
                <h2 class="cover-title fly-2">{{ digest.headline }}</h2>
                <p class="lead fly-3">Your year in sound, speed, code &amp; matchdays — cut into a deck.</p>
                <div class="cover-meta fly-3">
                  <span><b>{{ slides.length }}</b> slides</span>
                  <span><b>{{ formatDuration(listening.minutes) }}</b> listened</span>
                </div>
              </div>
              <div class="cover-art-wrap zoom-in">
                <img v-if="topTrack?.album_image_url" :src="topTrack.album_image_url" alt="" class="cover-art" />
                <span v-else class="cover-art fallback"><NxIcon name="sparkles" :size="56" /></span>
                <span class="cover-sticker">#1 {{ topTrack?.name || 'Wrapped' }}</span>
              </div>
            </div>

            <!-- LISTENING: ACID KINETIC COLOR-BLOCK -->
            <div v-else-if="activeSlide.kind === 'listening'" key="listening" class="slide center wide">
              <div class="marquee-bg" aria-hidden="true">
                <span>SOUND · SOUND · SOUND · SOUND · SOUND ·</span>
              </div>
              <div class="unit-ticker acid-ticker">
                <span :class="{ active: beat === 0 }">Hours</span>
                <span :class="{ active: beat === 1 }">Minutes</span>
                <span :class="{ active: beat === 2 }">Days</span>
              </div>
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="l0" class="beat-block">
                  <p class="kicker">You lived inside sound for</p>
                  <div class="mega ink-mega">{{ animatedHours.toLocaleString() }}h</div>
                  <p class="lead">across <b>{{ animatedPlays.toLocaleString() }}</b> plays.</p>
                </div>
                <div v-else-if="beat === 1" key="l1" class="beat-block">
                  <p class="kicker">Put another way</p>
                  <div class="mega ink-mega">{{ animatedMinutes.toLocaleString() }}</div>
                  <p class="lead">pure minutes of music.</p>
                </div>
                <div v-else key="l2" class="beat-block">
                  <p class="kicker">That’s nonstop audio for</p>
                  <div class="mega ink-mega">{{ s.insights?.listening.nonstop_days ?? 0 }}d</div>
                  <p class="lead">roughly <b>{{ flightEquivalents }}</b> flights from Joburg to Cape Town.</p>
                </div>
              </Transition>
            </div>

            <!-- STREAK: DEDICATED UNSTOPPABLE STRIP -->
            <div v-else-if="activeSlide.kind === 'streak' && s.insights?.listening" key="streak" class="slide wide center">
              <p class="kicker fly-1">Unstoppable run</p>
              <div class="mega zoom-in">{{ s.insights.listening.longest_streak_days }} days</div>
              <p class="lead fly-2">straight without missing a single play.</p>
              <div class="streak-strip">
                <i v-for="n in Math.min(28, s.insights.listening.longest_streak_days)" :key="n" :style="{ '--i': n }" />
              </div>
            </div>

            <!-- BINGE: BRUTALIST SLANTED POSTER CARD -->
            <div v-else-if="activeSlide.kind === 'binge' && s.insights?.listening" key="binge" class="slide center">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0 && s.insights.listening.binge_day" key="b0" class="brutal-card alt">
                  <span class="brutal-tag">Peak Binge Day</span>
                  <div class="mega">{{ s.insights.listening.binge_day.plays }}×</div>
                  <p class="lead">tracks queued on <b>{{ s.insights.listening.binge_day.date }}</b>.</p>
                </div>
                <div v-else-if="s.insights.listening.most_replayed_in_day" key="b1" class="brutal-card">
                  <span class="brutal-tag">Single-Day Obsession</span>
                  <div class="mega">{{ s.insights.listening.most_replayed_in_day.plays }}×</div>
                  <p class="lead"><b>{{ s.insights.listening.most_replayed_in_day.track }}</b> on {{ s.insights.listening.most_replayed_in_day.date }}.</p>
                </div>
              </Transition>
            </div>

            <!-- CLOCK: MIDNIGHT BLUEPRINT SPECTRUM -->
            <div v-else-if="activeSlide.kind === 'clock'" key="clock" class="slide wide">
              <div class="blueprint-head">
                <div>
                  <p class="kicker">
                    {{ hoveredHour != null ? `${String(hoveredHour).padStart(2, '0')}:00 · ${listening.hours?.[hoveredHour] ?? 0} plays` : (beat === 0 ? '24-hour fingerprint' : `${listening.night_share ?? 0}% after dark`) }}
                  </p>
                  <h3 class="slide-title">When you press play</h3>
                </div>
                <div class="peak-badge">
                  <span>PEAK</span>
                  <strong>{{ String(listening.peak_hour ?? 0).padStart(2, '0') }}:00</strong>
                </div>
              </div>
              <div class="story-clock" @mouseleave="hoveredHour = null">
                <i
                  v-for="(cnt, h) in listening.hours"
                  :key="h"
                  :style="{
                    height: cnt > 0 ? `${Math.max(8, Math.round((cnt / Math.max(1, ...(listening.hours ?? [1]))) * 100))}%` : '4px',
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

            <!-- AFTER DARK: SPLIT DAY VS NIGHT -->
            <div v-else-if="activeSlide.kind === 'afterdark'" key="afterdark" class="slide wide">
              <div class="split-duel">
                <div class="duel-side night">
                  <span class="duel-tag">After Dark</span>
                  <b>{{ nightShare }}%</b>
                  <p>22:00 – 05:00</p>
                </div>
                <div class="duel-side day">
                  <span class="duel-tag">Daylight</span>
                  <b>{{ dayShare }}%</b>
                  <p>05:00 – 22:00</p>
                </div>
              </div>
              <div class="duel-bar">
                <i class="night" :style="{ width: `${nightShare}%` }" />
                <i class="day" :style="{ width: `${dayShare}%` }" />
              </div>
              <p class="lead center-text">
                {{ nightShare >= 35 ? 'Certified night owl rotation.' : 'Most of your soundtrack runs in daylight.' }}
              </p>
            </div>

            <!-- RHYTHM: WARM PAPER EDITORIAL -->
            <div v-else-if="activeSlide.kind === 'rhythm'" key="rhythm" class="slide wide">
              <div class="paper-head">
                <p class="kicker">Weekly rhythm</p>
                <h3 class="paper-title">
                  {{ listening.peak_day ? `${listening.peak_day.day_name} hit hardest.` : 'Every day had a beat.' }}
                </h3>
                <p v-if="listening.peak_day" class="lead">
                  <b>{{ formatDuration(listening.peak_day.minutes) }}</b> logged on your biggest day.
                </p>
              </div>
              <div class="paper-bars">
                <div v-for="(d, i) in listening.days" :key="d.date" class="pb-col" :style="{ '--i': i }">
                  <div class="pb-track">
                    <i
                      :style="{
                        height: d.minutes > 0 ? `${Math.max(12, Math.round((d.minutes / maxDayMinutes) * 100))}%` : '6px',
                      }"
                      :class="{ peak: d.day_name === listening.peak_day?.day_name }"
                    />
                  </div>
                  <span class="pb-lbl">{{ d.label }}</span>
                </div>
              </div>
            </div>

            <!-- VIBE: CORAL SPLIT LAYOUT -->
            <div v-else-if="activeSlide.kind === 'vibe' && listening.vibe" key="vibe" class="slide split-layout">
              <div class="split-left">
                <div class="bpm-ring">
                  <b>{{ listening.vibe.tempo ?? '—' }}</b>
                  <span>BPM</span>
                </div>
                <p class="kicker">Average tempo</p>
              </div>
              <div class="split-right">
                <h3 class="slide-title">{{ vibeVerdict }}</h3>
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
                    <span>Dance</span>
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
            </div>

            <!-- GENRE: CHROME ORBIT + GHOST TYPE -->
            <div v-else-if="activeSlide.kind === 'genre'" key="genre" class="slide center wide">
              <div class="ghost-type" aria-hidden="true">{{ listening.top_genre }}</div>
              <p class="kicker fly-1">Sound universe</p>
              <div class="orbit-stage">
                <div class="orbit-ring r1" />
                <div class="orbit-ring r2" />
                <div class="orbit-ring r3" />
                <div class="genre-core zoom-in">
                  <span>#1 GENRE</span>
                  <strong>{{ listening.top_genre }}</strong>
                </div>
              </div>
              <p class="lead fly-2">Anchored across <b>{{ (listening.unique_artists ?? 0).toLocaleString() }}</b> artists.</p>
            </div>

            <!-- ARCHETYPE: COLLECTIBLE TRADING CARD -->
            <div v-else-if="activeSlide.kind === 'archetype' && listening.archetype" key="archetype" class="slide center">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="a0" class="beat-block">
                  <p class="kicker">Decoding your habits</p>
                  <h2 class="display">Your listening persona is ready.</h2>
                </div>
                <div v-else key="a1" class="trading-card zoom-in">
                  <div class="tc-top">
                    <span>NEXUS · EDITION</span>
                    <span>#01</span>
                  </div>
                  <div class="tc-art">
                    <img v-if="topArtist?.image_url" :src="topArtist.image_url" alt="" />
                  </div>
                  <h2 class="tc-name">{{ listening.archetype.name }}</h2>
                  <p class="tc-tag">{{ listening.archetype.tagline }}</p>
                  <span v-if="listening.top_genre" class="tc-chip">{{ listening.top_genre }}</span>
                </div>
              </Transition>
            </div>

            <!-- LOYALTY: OBSESSION DIALS -->
            <div v-else-if="activeSlide.kind === 'loyalty'" key="loyalty" class="slide wide center">
              <p class="kicker fly-1">Obsession meter</p>
              <h3 class="slide-title fly-2">How deep did you loop?</h3>
              <div class="dial-row">
                <div class="dial-card" :style="{ '--pct': `${listening.repeat_rate ?? 0}%` }">
                  <div class="dial-ring"><b>{{ listening.repeat_rate ?? 0 }}%</b></div>
                  <span>Repeat rate</span>
                </div>
                <div class="dial-card" :style="{ '--pct': `${listening.loyalty_percent ?? 0}%` }">
                  <div class="dial-ring"><b>{{ listening.loyalty_percent ?? 0 }}%</b></div>
                  <span>#1 artist share</span>
                </div>
              </div>
            </div>

            <!-- TOP TRACKS: ASYMMETRIC MAGAZINE CHART -->
            <div v-else-if="activeSlide.kind === 'tracks'" key="tracks" class="slide wide">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="tr0" class="hero-track">
                  <span class="huge-rank">01</span>
                  <img v-if="topTracks[0].album_image_url" :src="topTracks[0].album_image_url" alt="" class="hero-sleeve" />
                  <div class="hero-track-copy">
                    <p class="kicker">#1 Anthem · {{ topTracks[0].plays }}×</p>
                    <h2 class="display">{{ topTracks[0].name }}</h2>
                    <p class="lead">{{ topTracks[0].artist }}</p>
                  </div>
                </div>
                <div v-else key="tr1" class="beat-block full">
                  <p class="kicker">Heavy rotation · Top 5</p>
                  <div class="chart-grid">
                    <div v-for="(t, i) in topTracks" :key="`${t.name}-${i}`" class="chart-card" :class="{ lead: i === 0 }" :style="{ '--i': i }">
                      <span class="cc-rank">{{ String(i + 1).padStart(2, '0') }}</span>
                      <img v-if="t.album_image_url" :src="t.album_image_url" alt="" class="cc-art" />
                      <div class="cc-copy">
                        <strong>{{ t.name }}</strong>
                        <span>{{ t.artist }}</span>
                      </div>
                      <span class="cc-plays">{{ t.plays }}×</span>
                    </div>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- TOP ARTISTS: SUNBURST + CONTACT SHEET -->
            <div v-else-if="activeSlide.kind === 'artists'" key="artists" class="slide wide">
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="ar0" class="beat-block center-all">
                  <div class="sunburst-wrap">
                    <img v-if="topArtists[0].image_url" :src="topArtists[0].image_url" alt="" class="big-avatar zoom-in" />
                  </div>
                  <p class="kicker">#1 Artist</p>
                  <h2 class="display">{{ topArtists[0].name }}</h2>
                  <p class="lead">{{ topArtists[0].plays.toLocaleString() }} plays · {{ topArtists[0].minutes.toLocaleString() }} minutes</p>
                </div>
                <div v-else key="ar1" class="beat-block full">
                  <p class="kicker">Soundtrack leaders</p>
                  <div class="polaroid-grid">
                    <div v-for="(a, i) in topArtists" :key="`${a.name}-${i}`" class="pol-card" :style="{ '--i': i, '--rot': `${(i % 2 === 0 ? -1 : 1) * (1.5 + (i % 3))}deg` }">
                      <div class="pol-img-wrap">
                        <img v-if="a.image_url" :src="a.image_url" alt="" />
                        <span v-else class="pol-fallback">{{ a.name[0]?.toUpperCase() }}</span>
                        <span class="pol-rank">#{{ i + 1 }}</span>
                      </div>
                      <strong>{{ a.name }}</strong>
                      <div class="pol-bar"><i :style="{ width: `${Math.max(10, Math.round((a.plays / maxArtistPlays) * 100))}%` }" /></div>
                      <small>{{ a.plays }} plays</small>
                    </div>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- FACTS: SWISS COLOR-BLOCKED GRID -->
            <div v-else-if="activeSlide.kind === 'facts'" key="facts" class="slide wide">
              <p class="kicker">By the numbers</p>
              <div class="swiss-grid">
                <div class="sw-tile c1" style="--i: 0"><b>{{ (listening.unique_tracks ?? 0).toLocaleString() }}</b><span>unique tracks</span></div>
                <div class="sw-tile c2" style="--i: 1"><b>{{ (listening.unique_artists ?? 0).toLocaleString() }}</b><span>unique artists</span></div>
                <div class="sw-tile c3" style="--i: 2"><b>{{ listening.repeat_rate ?? 0 }}%</b><span>repeat rate</span></div>
                <div class="sw-tile c4" style="--i: 3"><b>{{ listening.loyalty_percent ?? 0 }}%</b><span>#1 artist share</span></div>
              </div>
            </div>

            <!-- CODE: TERMINAL BLUEPRINT -->
            <div v-else-if="activeSlide.kind === 'code' && s.insights?.github" key="code" class="slide wide">
              <div class="term-window">
                <div class="term-bar">
                  <i /><i /><i />
                  <span>nexus://github/recap</span>
                </div>
                <div class="term-body">
                  <Transition name="flip-beat" mode="out-in">
                    <div v-if="beat === 0" key="c0" class="term-split">
                      <div>
                        <p class="term-cmd">$ git shortlog --count</p>
                        <div class="mega">{{ animatedContribs }}</div>
                        <p class="lead">contributions shipped this period.</p>
                      </div>
                      <div class="dot-matrix">
                        <i v-for="(lvl, i) in matrixDots" :key="i" :class="`lvl-${lvl}`" :style="{ '--i': i }" />
                      </div>
                    </div>
                    <div v-else key="c1" class="term-stats">
                      <p class="term-cmd">$ gh pr list --state merged</p>
                      <h3 class="slide-title">{{ s.insights.github.merged_pr_count }} PRs merged · {{ s.insights.github.longest_streak }}d streak</h3>
                      <p v-if="s.insights.github.busiest_day" class="lead">
                        Peak commit day: <b>{{ s.insights.github.busiest_day.date }}</b> ({{ s.insights.github.busiest_day.count }} commits)
                      </p>
                      <div v-if="s.insights.github.top_languages.length" class="lang-row">
                        <span v-for="l in s.insights.github.top_languages" :key="l.language">{{ l.language }} · {{ l.count }}</span>
                      </div>
                    </div>
                  </Transition>
                </div>
              </div>
            </div>

            <!-- TECH STACK: LANGUAGES -->
            <div v-else-if="activeSlide.kind === 'languages' && s.insights?.github" key="languages" class="slide wide">
              <p class="kicker">Code DNA</p>
              <h3 class="slide-title">Built across your stack.</h3>
              <div class="stack-bars">
                <div v-for="(l, i) in s.insights.github.top_languages" :key="l.language" class="stack-row" :style="{ '--i': i }">
                  <span class="st-name">{{ l.language }}</span>
                  <div class="st-track">
                    <i :style="{ '--w': `${Math.max(12, Math.round((l.count / maxLangCount) * 100))}%` }" />
                  </div>
                  <b>{{ l.count }}</b>
                </div>
              </div>
            </div>

            <!-- F1 TELEMETRY: PIT WALL TIMING TOWER -->
            <div v-else-if="activeSlide.kind === 'telemetry' && s.insights?.f1" key="telemetry" class="slide wide pitwall-layout">
              <div class="pit-stripe" aria-hidden="true" />
              <div class="start-lights">
                <i v-for="n in 5" :key="n" :class="{ off: beat === 1 }" :style="{ '--i': n }" />
              </div>
              <Transition name="flip-beat" mode="out-in">
                <div v-if="beat === 0" key="f0" class="beat-block full">
                  <p class="kicker">Race control · Telemetry</p>
                  <div class="mega italic-mega">{{ animatedLaps.toLocaleString() }}</div>
                  <p class="lead">laps crunched across every qualifying &amp; Grand Prix session.</p>
                </div>
                <div v-else key="f1" class="beat-block full">
                  <p class="kicker">Lights out · Distance</p>
                  <div class="mega italic-mega">{{ gpEquivalents }}× GP</div>
                  <p class="lead">full race distances synced across <b>{{ s.insights.f1.sessions_synced }}</b> sessions.</p>
                </div>
              </Transition>
            </div>

            <!-- FEATURED GRAND PRIX -->
            <div v-else-if="activeSlide.kind === 'f1_gp' && s.f1" key="f1_gp" class="slide wide center">
              <div class="checkered-bar" aria-hidden="true" />
              <p class="kicker fly-1">Featured Grand Prix</p>
              <h2 class="display fly-2">{{ s.f1.meeting_name }}</h2>
              <p class="lead fly-3">{{ s.f1.circuit_short_name }} · {{ s.f1.country_name }}</p>
              <span class="gp-pill">{{ s.f1.sessions_count }} sessions synced</span>
            </div>

            <!-- SPORTS: STADIUM TICKET ONLY (NO ARBITRARY SCOREBOARD LIST) -->
            <div v-else-if="activeSlide.kind === 'sports'" key="sports" class="slide wide">
              <div class="stadium-hero">
                <div class="stadium-stat">
                  <p class="kicker">Matchday chaos</p>
                  <div class="mega">{{ (s.insights?.sports.total_points ?? 0).toLocaleString() }}</div>
                  <p class="lead">points &amp; goals across <b>{{ s.sports.count }}</b> tracked fixtures.</p>
                </div>
                <div v-if="featuredShootout" class="match-ticket zoom-in">
                  <span class="ticket-eyebrow">Highest-scoring shootout</span>
                  <div class="ticket-score">{{ featuredShootout.score }}</div>
                  <strong class="ticket-match">{{ featuredShootout.match }}</strong>
                  <span class="ticket-meta">{{ featuredShootout.league || 'Tracked Fixture' }} · {{ featuredShootout.total }} total pts</span>
                </div>
              </div>
            </div>

            <!-- CELLAR & LIBRARY: TACTILE SCRAPBOOK -->
            <div v-else-if="activeSlide.kind === 'cellar'" key="cellar" class="slide wide">
              <p class="kicker">Beyond the speakers</p>
              <h3 class="slide-title">{{ s.insights?.life.activity_events ?? 0 }} life moments logged.</h3>
              <div class="scrap-grid">
                <div v-for="(item, i) in s.cellar.items.slice(0, 4)" :key="`c-${i}`" class="scrap-card" :style="{ '--i': i, '--rot': `${(i % 2 === 0 ? -2.2 : 2.2)}deg` }">
                  <img v-if="item.image_url" :src="item.image_url" alt="" class="scrap-img" />
                  <span class="scrap-tag">{{ item.tag }}</span>
                  <strong>{{ item.name }}</strong>
                </div>
                <div v-for="(b, i) in s.library.items.slice(0, 2)" :key="`b-${i}`" class="scrap-card" :style="{ '--i': i + 4, '--rot': `${(i % 2 === 0 ? 1.8 : -1.8)}deg` }">
                  <img v-if="b.image_url" :src="b.image_url" alt="" class="scrap-img" />
                  <span class="scrap-tag">{{ b.status }}</span>
                  <strong>{{ b.title }}</strong>
                </div>
              </div>
            </div>

            <!-- NEXUS: EDITORIAL INDEX LEDGER -->
            <div v-else-if="activeSlide.kind === 'nexus' && s.insights?.life" key="nexus" class="slide wide">
              <p class="kicker">Inside your Nexus</p>
              <h3 class="paper-title">The full ledger.</h3>
              <div class="index-ledger">
                <div v-for="(row, i) in nexusRows" :key="row.label" class="ledger-row" :style="{ '--i': i }">
                  <div>
                    <strong>{{ row.label }}</strong>
                    <span>{{ row.sub }}</span>
                  </div>
                  <b>{{ row.value }}</b>
                </div>
              </div>
            </div>

            <!-- FINALE: COLLECTIBLE WRAPPED CARD -->
            <div v-else key="finale" class="slide center wide">
              <div class="confetti-burst" aria-hidden="true">
                <i
                  v-for="p in confettiParticles"
                  :key="p.i"
                  :style="{ '--dx': p.x, '--dy': p.y, '--rot': p.rot, background: p.color }"
                />
              </div>
              <div
                class="collector-card zoom-in"
                :style="{
                  transform: `perspective(1000px) rotateX(${posterTilt.x}deg) rotateY(${posterTilt.y}deg)`,
                  '--gx': `${posterGlare.x}%`,
                  '--gy': `${posterGlare.y}%`,
                }"
                @mousemove="onPosterMove"
                @mouseleave="resetPosterTilt"
              >
                <div class="cc-banner">
                  <span>{{ periodTitle }}</span>
                  <span class="cc-seal">NEXUS WRAPPED</span>
                </div>
                <div class="cc-body">
                  <div class="cc-visual">
                    <img v-if="topTrack?.album_image_url" :src="topTrack.album_image_url" alt="" class="cc-cover" />
                    <img v-if="topArtist?.image_url" :src="topArtist.image_url" alt="" class="cc-artist-badge" />
                    <div class="cc-persona">
                      <span>Persona</span>
                      <strong>{{ listening.archetype?.name || 'The Explorer' }}</strong>
                    </div>
                  </div>
                  <div class="cc-details">
                    <div v-if="topTracks.length" class="cc-list">
                      <span class="cc-subhead">Top Anthems</span>
                      <div v-for="(t, i) in topTracks.slice(0, 3)" :key="`${t.name}-${i}`" class="cc-item">
                        <b>{{ i + 1 }}</b>
                        <span>{{ t.name }}</span>
                        <small>{{ t.plays }}×</small>
                      </div>
                    </div>
                    <div class="cc-chips">
                      <span v-if="topArtist">#1 {{ topArtist.name }}</span>
                      <span v-if="listening.top_genre">{{ listening.top_genre }}</span>
                    </div>
                  </div>
                </div>
                <div class="cc-stats">
                  <div><b>{{ formatDuration(listening.minutes) }}</b><span>listened</span></div>
                  <div><b>{{ listening.plays.toLocaleString() }}</b><span>plays</span></div>
                  <div><b>{{ (s.insights?.f1.laps_synced ?? 0).toLocaleString() }}</b><span>F1 laps</span></div>
                  <div><b>{{ s.insights?.github.contributions ?? 0 }}</b><span>pushes</span></div>
                  <div><b>{{ s.insights?.sports.total_points ?? 0 }}</b><span>pts</span></div>
                </div>
                <div class="cc-foot">
                  <div class="cc-barcode" aria-hidden="true" />
                  <span>{{ digest.label }} · PERSONAL EDITION</span>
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

        <!-- Bottom Footer + Dead-Center Beat Dots -->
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
  padding: 20px clamp(18px, 4vw, 52px) 24px;
  overflow: hidden;
  transition: background 0.7s ease, color 0.4s ease;
}

/* Distinct surface textures per theme */
.texture-layer { position: fixed; inset: 0; z-index: 0; pointer-events: none; opacity: 0.25; }
.theme-blueprint .texture-layer,
.theme-terminal .texture-layer {
  background-image:
    linear-gradient(rgba(148, 197, 255, 0.14) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148, 197, 255, 0.14) 1px, transparent 1px);
  background-size: 40px 40px;
}
.theme-acid .texture-layer,
.theme-paper .texture-layer,
.theme-index .texture-layer {
  background-image: radial-gradient(rgba(0, 0, 0, 0.18) 1px, transparent 1px);
  background-size: 20px 20px;
  opacity: 0.22;
}
.theme-pitwall .texture-layer,
.theme-brutal .texture-layer {
  background-image: repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.05) 0 12px, transparent 12px 24px);
}
.theme-stadium .texture-layer {
  background-image: radial-gradient(circle at 50% 0%, rgba(52, 211, 153, 0.28), transparent 55%);
  opacity: 0.8;
}

.story-backdrop {
  position: fixed;
  inset: -40px;
  width: calc(100% + 80px);
  height: calc(100% + 80px);
  object-fit: cover;
  filter: blur(74px) saturate(1.6);
  opacity: 0.28;
  z-index: 0;
  pointer-events: none;
  animation: slowZoom 14s ease-in-out infinite alternate;
}

.orb { position: fixed; border-radius: 50%; filter: blur(90px); opacity: 0.28; z-index: 0; pointer-events: none; background: var(--story-acc); }
.theme-paper .orb, .theme-index .orb, .theme-acid .orb { opacity: 0.12; }
.orb-a { width: 40vw; height: 40vw; top: -14vw; left: -8vw; animation: orbDrift 11s ease-in-out infinite alternate; }
.orb-b { width: 32vw; height: 32vw; bottom: -12vw; right: -6vw; animation: orbDrift 15s ease-in-out infinite alternate-reverse; }

.story-bars { display: flex; gap: 6px; position: relative; z-index: 4; }
.bar-track { flex: 1; height: 4px; padding: 0; border: 0; border-radius: 999px; background: rgba(255, 255, 255, 0.24); overflow: hidden; cursor: pointer; }
.light .bar-track { background: rgba(0, 0, 0, 0.16); }
.bar-fill { display: block; height: 100%; background: var(--story-fg); border-radius: 999px; }

.story-head { display: flex; align-items: center; justify-content: space-between; margin-top: 14px; position: relative; z-index: 4; }
.story-eyebrow { font-size: 12px; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase; color: var(--story-muted); }
.story-controls { display: flex; gap: 8px; }
.ctrl-btn { width: 38px; height: 38px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.24); background: rgba(0, 0, 0, 0.28); color: var(--story-fg); display: grid; place-items: center; cursor: pointer; backdrop-filter: blur(10px); }
.light .ctrl-btn { border-color: rgba(0, 0, 0, 0.2); background: rgba(255, 255, 255, 0.55); }

.tap-zone { position: fixed; top: 76px; bottom: 56px; width: 28%; z-index: 3; background: transparent; border: 0; cursor: pointer; }
.tap-zone.left { left: 0; }
.tap-zone.right { right: 0; }

.story-stage { flex: 1; display: flex; align-items: center; justify-content: center; position: relative; z-index: 4; pointer-events: none; padding: 16px 0; }
.slide { width: min(780px, 100%); display: flex; flex-direction: column; gap: 18px; pointer-events: auto; }
.slide.wide { width: min(980px, 100%); }
.slide.center { align-items: center; text-align: center; }

.beat-block { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 14px; width: 100%; }
.beat-block.full { align-items: stretch; text-align: left; }
.center-all { align-items: center; text-align: center; }

.kicker { margin: 0; font-size: 12px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: var(--story-acc); }
.display { margin: 0; font-family: 'Instrument Serif', Georgia, serif; font-size: clamp(44px, 7.6vw, 84px); line-height: 0.94; font-weight: 400; }
.slide-title { margin: 0; font-family: 'Instrument Serif', Georgia, serif; font-size: clamp(32px, 5vw, 56px); line-height: 1.02; font-weight: 400; }
.mega { font-size: clamp(68px, 13vw, 148px); font-weight: 900; letter-spacing: -0.05em; line-height: 0.9; color: var(--story-acc); font-variant-numeric: tabular-nums; }
.ink-mega { color: #0b140d; }
.italic-mega { font-style: italic; letter-spacing: -0.06em; }
.lead { margin: 0; font-size: clamp(16px, 2vw, 19px); color: var(--story-muted); max-width: 48ch; }

/* Intro: Magazine Cover */
.cover-layout { width: min(960px, 100%); display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr); align-items: center; gap: clamp(24px, 5vw, 56px); }
.cover-copy { display: flex; flex-direction: column; gap: 18px; align-items: flex-start; text-align: left; }
.cover-pill { padding: 6px 14px; border-radius: 999px; background: var(--story-acc); color: #0a120a; font-size: 11px; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase; }
.cover-title { margin: 0; font-family: 'Instrument Serif', Georgia, serif; font-size: clamp(48px, 7.5vw, 90px); line-height: 0.92; font-weight: 400; }
.cover-meta { display: flex; gap: 18px; font-size: 14px; color: var(--story-muted); }
.cover-meta b { color: var(--story-fg); }
.cover-art-wrap { position: relative; justify-self: center; }
.cover-art { width: min(290px, 60vw); height: min(290px, 60vw); border-radius: 20px; object-fit: cover; border: 3px solid rgba(255, 255, 255, 0.9); box-shadow: 18px 22px 0 var(--story-acc), 0 32px 70px rgba(0, 0, 0, 0.55); transform: rotate(3deg); }
.cover-art.fallback { display: grid; place-items: center; background: #1e293b; }
.cover-sticker { position: absolute; bottom: -12px; left: -16px; max-width: 240px; padding: 8px 14px; border-radius: 8px; background: #f7f7f2; color: #0b0d0c; font-weight: 800; font-size: 12px; transform: rotate(-4deg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.35); }

/* Acid Marquee */
.marquee-bg { position: fixed; left: -10%; right: -10%; top: 44%; font-size: clamp(90px, 18vw, 220px); font-weight: 900; letter-spacing: -0.04em; color: rgba(11, 20, 13, 0.08); white-space: nowrap; pointer-events: none; z-index: -1; animation: marqueeDrift 18s linear infinite; }
.acid-ticker { background: rgba(11, 20, 13, 0.12); border-color: rgba(11, 20, 13, 0.25); }
.acid-ticker span { color: rgba(11, 20, 13, 0.6); }
.acid-ticker span.active { background: #0b140d; color: #c6ff4f; }

/* Brutalist Binge Card */
.brutal-card { width: min(560px, 100%); padding: 40px 34px; border-radius: 18px; background: #122720; border: 3px solid var(--story-acc); box-shadow: 12px 12px 0 var(--story-acc); transform: rotate(-1.5deg); display: flex; flex-direction: column; align-items: center; gap: 14px; }
.brutal-card.alt { transform: rotate(1.5deg); border-color: #fbbf24; box-shadow: 12px 12px 0 #fbbf24; }
.brutal-card.alt .mega { color: #fbbf24; }
.brutal-tag { padding: 5px 12px; background: var(--story-acc); color: #120804; font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.14em; }

/* Blueprint Clock */
.blueprint-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
.peak-badge { display: flex; flex-direction: column; align-items: flex-end; padding: 10px 18px; border: 1.5px solid var(--story-acc); border-radius: 12px; background: rgba(56, 189, 248, 0.12); }
.peak-badge span { font-size: 10px; font-weight: 800; letter-spacing: 0.16em; color: var(--story-acc); }
.peak-badge strong { font-family: 'JetBrains Mono', monospace; font-size: 28px; }
.story-clock { width: 100%; height: 210px; display: grid; grid-template-columns: repeat(24, minmax(0, 1fr)); gap: 5px; align-items: end; }
.story-clock i { width: 100%; border-radius: 4px 4px 0 0; background: rgba(148, 197, 255, 0.25); transition: background 0.3s, box-shadow 0.3s; animation: riseBar 0.65s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i) * 18ms); }
.story-clock i.peak { background: var(--story-acc); box-shadow: 0 0 26px var(--story-acc); }
.story-clock-axis { width: 100%; display: flex; justify-content: space-between; font-family: 'JetBrains Mono', monospace; font-size: 11px; color: var(--story-muted); }

/* Paper Rhythm */
.paper-title { margin: 4px 0 0; font-family: 'Instrument Serif', Georgia, serif; font-size: clamp(38px, 6.5vw, 68px); line-height: 0.96; font-weight: 400; color: var(--story-fg); }
.paper-head { display: flex; flex-direction: column; gap: 6px; }
.paper-bars { width: 100%; height: 220px; display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 14px; margin-top: 10px; }
.pb-col { display: flex; flex-direction: column; align-items: center; gap: 10px; }
.pb-track { width: 100%; height: 185px; display: flex; align-items: flex-end; border-bottom: 3px solid #161411; }
.pb-track i { width: 100%; background: #161411; animation: riseBar 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i) * 65ms); }
.pb-track i.peak { background: #e63946; }
.pb-lbl { font-size: 12px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase; }

/* Coral Split Vibe */
.split-layout { width: min(920px, 100%); display: grid; grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr); align-items: center; gap: clamp(24px, 5vw, 60px); }
.split-left { display: flex; flex-direction: column; align-items: center; gap: 16px; }
.split-right { display: flex; flex-direction: column; gap: 18px; }
.bpm-ring { width: 210px; height: 210px; border-radius: 50%; border: 6px solid var(--story-acc); background: rgba(0, 0, 0, 0.2); display: flex; flex-direction: column; align-items: center; justify-content: center; box-shadow: 0 0 70px rgba(255, 224, 102, 0.35); animation: bpmBeat var(--bpm-sec) ease-in-out infinite; }
.bpm-ring b { font-size: 68px; font-weight: 900; line-height: 1; }
.bpm-ring span { font-size: 12px; letter-spacing: 0.16em; color: var(--story-acc); font-weight: 800; }
.dna-list { display: flex; flex-direction: column; gap: 16px; }
.dna-row { display: grid; grid-template-columns: 96px minmax(0, 1fr) 48px; align-items: center; gap: 12px; font-size: 15px; font-weight: 700; }
.dna-track { height: 14px; border-radius: 999px; background: rgba(0, 0, 0, 0.25); overflow: hidden; }
.dna-track i { display: block; height: 100%; border-radius: 999px; background: var(--story-acc); width: var(--w, 0%); animation: growW 0.8s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i, 0) * 90ms); }
.dna-row b { text-align: right; font-family: 'JetBrains Mono', monospace; }

/* Chrome Orbit Genre */
.ghost-type { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); font-size: clamp(72px, 14vw, 190px); font-weight: 900; text-transform: uppercase; white-space: nowrap; color: transparent; -webkit-text-stroke: 2px rgba(240, 171, 252, 0.14); pointer-events: none; z-index: -1; }
.orbit-stage { position: relative; width: 290px; height: 290px; display: grid; place-items: center; }
.orbit-ring { position: absolute; border-radius: 50%; border: 1.5px dashed color-mix(in srgb, var(--story-acc) 55%, transparent); }
.orbit-ring.r1 { width: 205px; height: 205px; animation: spinSlow 14s linear infinite; }
.orbit-ring.r2 { width: 252px; height: 252px; opacity: 0.65; animation: spinSlow 24s linear infinite reverse; }
.orbit-ring.r3 { width: 290px; height: 290px; opacity: 0.3; animation: spinSlow 36s linear infinite; }
.genre-core { padding: 30px 36px; border-radius: 999px; background: rgba(15, 8, 28, 0.8); border: 2px solid var(--story-acc); backdrop-filter: blur(14px); display: flex; flex-direction: column; align-items: center; gap: 4px; box-shadow: 0 0 70px rgba(240, 171, 252, 0.38); }
.genre-core span { font-size: 10px; font-weight: 800; letter-spacing: 0.16em; color: var(--story-acc); }
.genre-core strong { font-family: 'Instrument Serif', Georgia, serif; font-size: 36px; font-weight: 400; text-align: center; }

/* Collectible Trading Card */
.trading-card { width: min(390px, 92%); padding: 20px; border-radius: 26px; background: linear-gradient(160deg, #1b1710, #0d1612); border: 3px solid var(--story-acc); box-shadow: 0 28px 80px rgba(0, 0, 0, 0.6), 0 0 50px rgba(251, 191, 36, 0.25); display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; transform: rotate(-1.5deg); }
.tc-top { width: 100%; display: flex; justify-content: space-between; font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 700; color: var(--story-acc); }
.tc-art { width: 100%; height: 170px; border-radius: 16px; overflow: hidden; background: #262015; }
.tc-art img { width: 100%; height: 100%; object-fit: cover; }
.tc-name { margin: 0; font-family: 'Instrument Serif', Georgia, serif; font-size: 40px; line-height: 0.98; font-weight: 400; }
.tc-tag { margin: 0; font-size: 14px; color: var(--story-muted); }
.tc-chip { padding: 6px 14px; border-radius: 999px; background: var(--story-acc); color: #120d02; font-size: 12px; font-weight: 900; }

/* Magazine Chart (Tracks) */
.hero-track { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: clamp(20px, 4vw, 48px); position: relative; }
.huge-rank { position: fixed; right: 4vw; bottom: 8vh; font-size: clamp(180px, 32vw, 360px); font-weight: 900; line-height: 0.8; color: rgba(216, 180, 254, 0.08); pointer-events: none; z-index: -1; }
.hero-sleeve { width: min(250px, 46vw); height: min(250px, 46vw); border-radius: 18px; object-fit: cover; box-shadow: -12px 14px 0 var(--story-acc), 0 28px 60px rgba(0, 0, 0, 0.55); }
.hero-track-copy { display: flex; flex-direction: column; gap: 12px; }
.chart-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.chart-card { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 14px; background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(216, 180, 254, 0.2); animation: flyUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i) * 60ms); }
.chart-card.lead { grid-column: 1 / -1; background: rgba(216, 180, 254, 0.16); border-color: var(--story-acc); }
.cc-rank { font-family: 'JetBrains Mono', monospace; font-weight: 900; font-size: 18px; color: var(--story-acc); width: 28px; }
.cc-art { width: 48px; height: 48px; border-radius: 8px; object-fit: cover; flex-shrink: 0; }
.cc-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.cc-copy strong, .cc-copy span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cc-copy span { font-size: 12.5px; color: var(--story-muted); }
.cc-plays { font-family: 'JetBrains Mono', monospace; font-weight: 800; }

/* Polaroid Contact Sheet (Artists) */
.sunburst-wrap { padding: 14px; border-radius: 50%; border: 3px dashed rgba(255, 243, 176, 0.55); }
.big-avatar { width: 190px; height: 190px; border-radius: 50%; object-fit: cover; border: 4px solid #fff; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45); }
.polaroid-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 16px; }
.pol-card { padding: 10px 10px 14px; background: #fffaf2; color: #16100c; border-radius: 4px; box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35); transform: rotate(var(--rot)); display: flex; flex-direction: column; gap: 6px; animation: stickerPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i) * 70ms); }
.pol-img-wrap { position: relative; aspect-ratio: 1; overflow: hidden; background: #261610; }
.pol-img-wrap img { width: 100%; height: 100%; object-fit: cover; }
.pol-fallback { width: 100%; height: 100%; display: grid; place-items: center; font-size: 36px; font-weight: 900; color: #fff; }
.pol-rank { position: absolute; top: 6px; left: 6px; padding: 2px 7px; background: #16100c; color: #fff3b0; font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 800; }
.pol-card strong { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pol-bar { height: 5px; background: rgba(0, 0, 0, 0.12); overflow: hidden; }
.pol-bar i { display: block; height: 100%; background: #c92a2a; }
.pol-card small { font-size: 11px; opacity: 0.7; font-weight: 700; }

/* Swiss Color-Blocked Bento (Facts) */
.swiss-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.sw-tile { padding: clamp(24px, 4vw, 40px); border-radius: 16px; display: flex; flex-direction: column; gap: 6px; animation: stickerPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i) * 80ms); }
.sw-tile b { font-size: clamp(44px, 7vw, 76px); font-weight: 900; line-height: 0.95; font-variant-numeric: tabular-nums; }
.sw-tile span { font-size: 12px; font-weight: 900; letter-spacing: 0.12em; text-transform: uppercase; }
.sw-tile.c1 { background: #2dd4bf; color: #05201c; }
.sw-tile.c2 { background: #fbbf24; color: #1c1303; }
.sw-tile.c3 { background: #ff5a5f; color: #fff8f8; }
.sw-tile.c4 { background: #f8fafc; color: #0f172a; }

/* Terminal Code Window */
.term-window { border-radius: 18px; background: rgba(6, 12, 26, 0.9); border: 1px solid rgba(96, 165, 250, 0.35); overflow: hidden; box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55); }
.term-bar { display: flex; align-items: center; gap: 7px; padding: 12px 16px; background: rgba(96, 165, 250, 0.12); border-bottom: 1px solid rgba(96, 165, 250, 0.22); }
.term-bar i { width: 11px; height: 11px; border-radius: 50%; background: rgba(255, 255, 255, 0.28); }
.term-bar i:first-child { background: #ff5f56; }
.term-bar i:nth-child(2) { background: #ffbd2e; }
.term-bar i:nth-child(3) { background: #27c93f; }
.term-bar span { margin-left: 10px; font-family: 'JetBrains Mono', monospace; font-size: 12px; color: var(--story-muted); }
.term-body { padding: clamp(24px, 4vw, 42px); }
.term-cmd { margin: 0 0 12px; font-family: 'JetBrains Mono', monospace; font-size: 13px; color: var(--story-acc); }
.term-split { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 28px; }
.dot-matrix { display: grid; grid-template-columns: repeat(7, 18px); gap: 7px; }
.dot-matrix i { width: 18px; height: 18px; border-radius: 4px; background: rgba(255, 255, 255, 0.08); animation: stickerPop 0.4s ease both; animation-delay: calc(var(--i) * 14ms); }
.dot-matrix i.lvl-1 { background: rgba(96, 165, 250, 0.32); }
.dot-matrix i.lvl-2 { background: rgba(96, 165, 250, 0.65); }
.dot-matrix i.lvl-3 { background: #60a5fa; box-shadow: 0 0 12px #60a5fa; }
.lang-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.lang-row span { padding: 6px 14px; border-radius: 6px; border: 1px solid rgba(96, 165, 250, 0.35); background: rgba(96, 165, 250, 0.1); font-family: 'JetBrains Mono', monospace; font-size: 12.5px; font-weight: 700; }

/* Pit Wall F1 */
.pitwall-layout { position: relative; padding-left: 28px; }
.pit-stripe { position: absolute; left: 0; top: 0; bottom: 0; width: 10px; background: #ef4444; transform: skewX(-6deg); }
.start-lights { display: inline-flex; align-self: flex-start; gap: 12px; padding: 12px 18px; border-radius: 10px; background: #09090b; border: 1px solid rgba(255, 255, 255, 0.2); }
.start-lights i { width: 22px; height: 22px; border-radius: 50%; background: #ef4444; box-shadow: 0 0 18px #ef4444; transition: all 0.25s ease; }
.start-lights i.off { background: #22c55e; box-shadow: 0 0 18px #22c55e; }

/* Stadium Sports + Notched Match Ticket + 2×2 Scoreboard */
.stadium-hero { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); align-items: center; gap: clamp(22px, 4vw, 48px); }
.stadium-stat { display: flex; flex-direction: column; gap: 10px; }
.match-ticket {
  position: relative;
  padding: 28px 26px;
  border-radius: 18px;
  background: #f4f7f2;
  color: #091a14;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  border-top: 8px solid #10b981;
  transform: rotate(2deg);
}
.match-ticket::before,
.match-ticket::after {
  content: '';
  position: absolute;
  top: 52%;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #06211d;
}
.match-ticket::before { left: -11px; }
.match-ticket::after { right: -11px; }
.ticket-eyebrow { font-size: 10.5px; font-weight: 900; letter-spacing: 0.14em; text-transform: uppercase; color: #047857; }
.ticket-score { font-family: 'JetBrains Mono', monospace; font-size: 52px; font-weight: 900; line-height: 1; letter-spacing: -0.04em; }
.ticket-match { font-family: 'Instrument Serif', Georgia, serif; font-size: 28px; line-height: 1.05; }
.ticket-meta { font-size: 12px; font-weight: 700; opacity: 0.68; }

/* Scrapbook (Cellar & Library) */
.scrap-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 16px; }
.scrap-card { padding: 10px 10px 14px; background: #fbf7f2; color: #1a1410; border-radius: 4px; box-shadow: 0 16px 36px rgba(0, 0, 0, 0.42); transform: rotate(var(--rot)); display: flex; flex-direction: column; gap: 6px; animation: stickerPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i) * 65ms); }
.scrap-img { width: 100%; height: 118px; object-fit: contain; background: #efe9df; padding: 6px; }
.scrap-tag { font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.1em; color: #c2410c; }
.scrap-card strong { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* Index Ledger (Nexus) */
.index-ledger { display: flex; flex-direction: column; border-top: 3px solid #121210; margin-top: 6px; }
.ledger-row { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 18px 0; border-bottom: 1.5px solid rgba(18, 18, 16, 0.2); animation: flyUp 0.45s ease both; animation-delay: calc(var(--i) * 80ms); }
.ledger-row div { display: flex; flex-direction: column; }
.ledger-row strong { font-family: 'Instrument Serif', Georgia, serif; font-size: clamp(24px, 3.5vw, 34px); font-weight: 400; line-height: 1; }
.ledger-row span { font-size: 12px; color: var(--story-muted); text-transform: uppercase; letter-spacing: 0.08em; margin-top: 4px; }
.ledger-row b { font-family: 'JetBrains Mono', monospace; font-size: clamp(28px, 5vw, 52px); font-weight: 900; color: var(--story-acc); }

/* New slides: Streak, AfterDark, Loyalty, Languages, Featured GP */
.streak-strip { display: flex; flex-wrap: wrap; justify-content: center; gap: 7px; max-width: 560px; margin-top: 8px; }
.streak-strip i { width: 24px; height: 24px; border-radius: 6px; background: var(--story-acc); box-shadow: 0 0 14px rgba(110, 231, 183, 0.45); animation: stickerPop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both; animation-delay: calc(var(--i) * 32ms); }

.split-duel { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
.duel-side { padding: 36px 24px; border-radius: 22px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; background: rgba(0, 0, 0, 0.28); border: 1px solid rgba(255, 255, 255, 0.16); backdrop-filter: blur(8px); }
.duel-side b { font-size: clamp(52px, 9vw, 96px); font-weight: 900; line-height: 0.95; }
.duel-side.night b { color: #a5b4fc; }
.duel-side.day b { color: #fde047; }
.duel-side p { margin: 0; font-family: 'JetBrains Mono', monospace; font-size: 12px; opacity: 0.78; }
.duel-tag { font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.16em; }
.duel-bar { display: flex; height: 18px; border-radius: 999px; overflow: hidden; background: rgba(0, 0, 0, 0.35); }
.duel-bar i.night { background: #818cf8; }
.duel-bar i.day { background: #facc15; }
.center-text { text-align: center; margin: 0 auto; }

.dial-row { display: flex; flex-wrap: wrap; justify-content: center; gap: clamp(20px, 5vw, 56px); margin-top: 8px; }
.dial-card { display: flex; flex-direction: column; align-items: center; gap: 14px; }
.dial-card span { font-size: 12px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.14em; color: var(--story-muted); }
.dial-ring { width: 196px; height: 196px; border-radius: 50%; display: grid; place-items: center; background: conic-gradient(var(--story-acc) var(--pct), rgba(255, 255, 255, 0.12) 0); position: relative; box-shadow: 0 0 50px rgba(192, 132, 252, 0.32); }
.dial-ring::before { content: ''; position: absolute; inset: 16px; border-radius: 50%; background: #1c1030; }
.dial-ring b { position: relative; z-index: 1; font-size: 46px; font-weight: 900; }

.stack-bars { display: flex; flex-direction: column; gap: 16px; margin-top: 8px; }
.stack-row { display: grid; grid-template-columns: 140px minmax(0, 1fr) 52px; align-items: center; gap: 14px; animation: flyUp 0.45s ease both; animation-delay: calc(var(--i) * 70ms); }
.st-name { font-family: 'JetBrains Mono', monospace; font-weight: 800; font-size: 15px; }
.st-track { height: 26px; border-radius: 6px; background: rgba(255, 255, 255, 0.08); overflow: hidden; }
.st-track i { display: block; height: 100%; width: var(--w); background: linear-gradient(90deg, #38bdf8, #818cf8); animation: growW 0.8s cubic-bezier(0.22, 1, 0.36, 1) both; }
.stack-row b { text-align: right; font-family: 'JetBrains Mono', monospace; font-size: 18px; color: var(--story-acc); }

.checkered-bar { width: min(520px, 100%); height: 18px; border-radius: 4px; background-image: linear-gradient(45deg, #fff 25%, transparent 25%), linear-gradient(-45deg, #fff 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #fff 75%), linear-gradient(-45deg, transparent 75%, #fff 75%); background-size: 18px 18px; background-position: 0 0, 0 9px, 9px -9px, -9px 0; opacity: 0.9; }
.gp-pill { padding: 8px 18px; border-radius: 999px; background: #ef4444; color: #fff; font-weight: 900; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; }

/* Collectible Finale Card */
.collector-card {
  position: relative;
  z-index: 2;
  width: min(680px, 100%);
  border-radius: 26px;
  background: linear-gradient(155deg, #0b1914 0%, #131126 60%, #1f140d 100%);
  border: 2px solid color-mix(in srgb, var(--story-acc) 75%, #fff);
  box-shadow: 0 36px 90px rgba(0, 0, 0, 0.65), 0 0 60px rgba(184, 255, 61, 0.16);
  overflow: hidden;
  text-align: left;
  transition: transform 0.12s ease-out;
}
.collector-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at var(--gx, 50%) var(--gy, 50%), rgba(255, 255, 255, 0.16), transparent 48%);
  pointer-events: none;
  z-index: 3;
}
.cc-banner { display: flex; justify-content: space-between; align-items: center; padding: 11px 22px; background: var(--story-acc); color: #071206; font-size: 11px; font-weight: 900; letter-spacing: 0.14em; text-transform: uppercase; }
.cc-seal { padding: 3px 9px; border-radius: 999px; background: #071206; color: var(--story-acc); }
.cc-body { display: grid; grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr); gap: 20px; padding: 22px; align-items: center; }
.cc-visual { position: relative; display: flex; flex-direction: column; gap: 12px; }
.cc-cover { width: 100%; aspect-ratio: 1; border-radius: 16px; object-fit: cover; box-shadow: 0 18px 36px rgba(0, 0, 0, 0.5); }
.cc-artist-badge { position: absolute; right: -10px; top: -10px; width: 64px; height: 64px; border-radius: 50%; object-fit: cover; border: 3px solid var(--story-acc); box-shadow: 0 10px 24px rgba(0, 0, 0, 0.5); }
.cc-persona { display: flex; flex-direction: column; }
.cc-persona span { font-size: 10px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--story-acc); }
.cc-persona strong { font-family: 'Instrument Serif', Georgia, serif; font-size: 28px; line-height: 1; font-weight: 400; }
.cc-details { display: flex; flex-direction: column; gap: 14px; }
.cc-subhead { font-size: 10.5px; font-weight: 900; letter-spacing: 0.14em; text-transform: uppercase; color: var(--story-muted); }
.cc-list { display: flex; flex-direction: column; gap: 8px; }
.cc-item { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 8px 11px; border-radius: 10px; background: rgba(255, 255, 255, 0.07); }
.cc-item b { font-family: 'JetBrains Mono', monospace; color: var(--story-acc); font-size: 12px; }
.cc-item span { font-size: 13.5px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cc-item small { font-family: 'JetBrains Mono', monospace; font-size: 11.5px; opacity: 0.72; }
.cc-chips { display: flex; flex-wrap: wrap; gap: 7px; }
.cc-chips span { padding: 5px 11px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.22); font-size: 11.5px; font-weight: 700; }
.cc-stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; padding: 14px 22px; background: rgba(0, 0, 0, 0.3); border-top: 1px solid rgba(255, 255, 255, 0.1); border-bottom: 1px solid rgba(255, 255, 255, 0.1); }
.cc-stats div { display: flex; flex-direction: column; align-items: center; text-align: center; }
.cc-stats b { font-family: 'JetBrains Mono', monospace; font-size: 18px; font-weight: 900; color: var(--story-acc); }
.cc-stats span { font-size: 9.5px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: var(--story-muted); }
.cc-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 22px; font-family: 'JetBrains Mono', monospace; font-size: 10px; color: var(--story-muted); }
.cc-barcode { width: 120px; height: 22px; background: repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.75) 0 2px, transparent 2px 5px, rgba(255, 255, 255, 0.5) 5px 6px, transparent 6px 9px); }
.finale-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }

/* Unit Ticker */
.unit-ticker { display: inline-flex; gap: 8px; padding: 4px; border-radius: 999px; background: rgba(0, 0, 0, 0.35); border: 1px solid rgba(255, 255, 255, 0.14); }
.unit-ticker span { padding: 5px 14px; border-radius: 999px; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(255, 255, 255, 0.56); transition: background 0.25s, color 0.25s; }
.unit-ticker span.active { background: var(--story-acc); color: #06140f; }

/* Footer + Dead-Center Beat Dots */
.story-foot { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; font-size: 12px; color: var(--story-muted); position: relative; z-index: 4; }
.story-foot > span:first-child { justify-self: start; }
.story-foot > span.hint { justify-self: end; text-align: right; transition: opacity 0.6s ease; }
.story-foot .hint.fade { opacity: 0.3; }
.beat-dots { display: flex; gap: 8px; justify-self: center; }
.beat-dots button { width: 8px; height: 8px; padding: 0; border-radius: 999px; border: 0; background: rgba(255, 255, 255, 0.28); cursor: pointer; transition: width 0.2s, background 0.2s; }
.light .beat-dots button { background: rgba(0, 0, 0, 0.22); }
.beat-dots button.active { width: 24px; background: var(--story-acc); }

.story-overlay.holding .story-bars,
.story-overlay.holding .story-head,
.story-overlay.holding .story-foot { opacity: 0.2; transition: opacity 0.2s ease; }

.confetti-burst { position: absolute; inset: 0; pointer-events: none; display: grid; place-items: center; z-index: 0; }
.confetti-burst i { position: absolute; width: 9px; height: 9px; border-radius: 2px; opacity: 0; animation: burst 1.2s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

.poster.holo { position: relative; z-index: 2; transition: transform 0.12s ease-out; }
.poster.holo::after { content: ''; position: absolute; inset: -40%; background: linear-gradient(120deg, transparent 35%, rgba(255, 255, 255, 0.2) 50%, transparent 65%); transform: translateX(-100%) rotate(15deg); animation: shimmer 4.2s ease-in-out infinite; pointer-events: none; }

/* Animations */
.fly-1 { animation: flyUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) 40ms both; }
.fly-2 { animation: flyUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) 130ms both; }
.fly-3 { animation: flyUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) 220ms both; }
.zoom-in { animation: zoomPop 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }

@keyframes flyUp { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: translateY(0); } }
@keyframes zoomPop { from { opacity: 0; transform: scale(0.72); } to { opacity: 1; transform: scale(1); } }
@keyframes stickerPop { from { opacity: 0; transform: scale(0.55) rotate(0deg); } to { opacity: 1; transform: scale(1) rotate(var(--rot, 0deg)); } }
@keyframes riseBar { from { transform: scaleY(0); transform-origin: bottom; } to { transform: scaleY(1); transform-origin: bottom; } }
@keyframes growW { from { transform: scaleX(0); transform-origin: left; } to { transform: scaleX(1); transform-origin: left; } }
@keyframes orbDrift { from { transform: translate(0, 0) scale(1); } to { transform: translate(42px, 34px) scale(1.18); } }
@keyframes slowZoom { from { transform: scale(1); } to { transform: scale(1.12); } }
@keyframes bpmBeat { 0%, 100% { transform: scale(1); } 40% { transform: scale(1.09); } }
@keyframes spinSlow { to { transform: rotate(360deg); } }
@keyframes marqueeDrift { from { transform: translateX(0); } to { transform: translateX(-25%); } }
@keyframes burst { 0% { opacity: 1; transform: translate(0, 0) scale(0.4) rotate(0deg); } 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(1.1) rotate(var(--rot)); } }
@keyframes shimmer { 0% { transform: translateX(-100%) rotate(15deg); } 45%, 100% { transform: translateX(120%) rotate(15deg); } }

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

@media (max-width: 760px) {
  .cover-layout, .split-layout, .stadium-hero, .term-split, .hero-track, .split-duel, .cc-body { grid-template-columns: 1fr; text-align: center; }
  .cover-copy { align-items: center; text-align: center; }
  .chart-grid, .swiss-grid { grid-template-columns: 1fr; }
  .cc-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .cc-artist-badge { right: 8px; top: 8px; }
  .story-foot .hint { display: none; }
}
</style>
