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

type SlideKind = 'intro' | 'listening' | 'binge' | 'clock' | 'vibe' | 'archetype' | 'tracks' | 'artists' | 'facts' | 'code' | 'telemetry' | 'sports' | 'cellar' | 'finale'

interface Slide {
  kind: SlideKind
  bg: string
  accent: string
  eyebrow: string
  backdrop?: string | null
}

const SLIDE_MS = 6800
const current = ref(0)
const paused = ref(false)
const progress = ref(0)
const countFactor = ref(0)
const copied = ref(false)

let rafId = 0
let lastTs = 0

const s = computed(() => props.digest.summary)
const topTrack = computed(() => s.value.listening.top_track)
const topArtist = computed(() => s.value.listening.top_artist)
const topTracks = computed(() =>
  s.value.listening.top_tracks?.length
    ? s.value.listening.top_tracks
    : topTrack.value ? [topTrack.value] : [],
)
const topArtists = computed(() =>
  s.value.listening.top_artists?.length
    ? s.value.listening.top_artists
    : topArtist.value ? [topArtist.value] : [],
)

const periodTitle = computed(() => {
  if (props.mode === 'year') return `${props.digest.label} Wrapped`
  if (props.mode === 'month') return `${props.digest.label} Recap`
  return `Week ${props.digest.iso_week ?? ''}`.trim()
})

const slides = computed<Slide[]>(() => {
  const list: Slide[] = [
    { kind: 'intro', bg: 'linear-gradient(145deg, #071913, #110c1c 60%, #1d140a)', accent: '#3ecf8e', eyebrow: periodTitle.value, backdrop: topTrack.value?.album_image_url },
    { kind: 'listening', bg: 'linear-gradient(155deg, #052219, #092c22 50%, #071316)', accent: '#1ed760', eyebrow: 'Time in sound', backdrop: topTrack.value?.album_image_url },
  ]
  if (s.value.insights?.listening.binge_day || s.value.insights?.listening.most_replayed_in_day) {
    list.push({ kind: 'binge', bg: 'linear-gradient(145deg, #064e3b, #065f46 50%, #022c22)', accent: '#34d399', eyebrow: 'Binge record' })
  }
  if (s.value.listening.hours?.some((h) => h > 0)) {
    list.push({ kind: 'clock', bg: 'linear-gradient(160deg, #071324, #10173a 55%, #071922)', accent: '#38bdf8', eyebrow: 'Your clock' })
  }
  if (s.value.listening.vibe) {
    list.push({ kind: 'vibe', bg: 'linear-gradient(145deg, #24081a, #1d0c2e 55%, #2a120a)', accent: '#f472b6', eyebrow: 'Audio DNA' })
  }
  if (s.value.listening.archetype) {
    list.push({ kind: 'archetype', bg: 'linear-gradient(145deg, #1d1606, #0a1f18 55%, #190e26)', accent: '#fbbf24', eyebrow: 'Your archetype', backdrop: topArtist.value?.image_url })
  }
  if (topTracks.value.length) {
    list.push({ kind: 'tracks', bg: 'linear-gradient(150deg, #170926, #2b0f26 55%, #100b1d)', accent: '#c084fc', eyebrow: 'Heavy rotation', backdrop: topTrack.value?.album_image_url })
  }
  if (topArtists.value.length) {
    list.push({ kind: 'artists', bg: 'linear-gradient(145deg, #241306, #2b0b12 55%, #120c08)', accent: '#fbbf24', eyebrow: 'On repeat', backdrop: topArtist.value?.image_url })
  }
  if ((s.value.listening.unique_tracks ?? 0) > 0) {
    list.push({ kind: 'facts', bg: 'linear-gradient(155deg, #062124, #171030 55%, #091d16)', accent: '#2dd4bf', eyebrow: 'By the numbers' })
  }
  if (s.value.insights?.github && (s.value.insights.github.contributions > 0 || s.value.insights.github.merged_pr_count > 0)) {
    list.push({ kind: 'code', bg: 'linear-gradient(145deg, #1e1b4b, #1d4ed8 55%, #0f172a)', accent: '#60a5fa', eyebrow: 'Code & ship' })
  }
  if (s.value.insights?.f1 && s.value.insights.f1.laps_synced > 0) {
    list.push({ kind: 'telemetry', bg: 'linear-gradient(145deg, #450a0a, #991b1b 55%, #180808)', accent: '#f87171', eyebrow: 'F1 Telemetry' })
  }
  if (s.value.sports.highlights.length || s.value.f1) {
    list.push({ kind: 'sports', bg: 'linear-gradient(155deg, #071926, #0a261d 55%, #08121d)', accent: '#38bdf8', eyebrow: 'Sports & F1' })
  }
  if (s.value.cellar.items.length || s.value.library.items.length || s.value.github.repos.length) {
    list.push({ kind: 'cellar', bg: 'linear-gradient(145deg, #260a14, #251307 55%, #130b18)', accent: '#fb7185', eyebrow: 'Beyond the speakers' })
  }
  list.push({ kind: 'finale', bg: 'linear-gradient(145deg, #071a14, #121024 55%, #1e1307)', accent: '#3ecf8e', eyebrow: `${periodTitle.value} · Poster`, backdrop: topTrack.value?.album_image_url })
  return list
})

const activeSlide = computed(() => slides.value[current.value] ?? slides.value[0])
const animatedMinutes = computed(() => Math.round(s.value.listening.minutes * countFactor.value))
const animatedPlays = computed(() => Math.round(s.value.listening.plays * countFactor.value))
const maxArtistPlays = computed(() => Math.max(1, ...topArtists.value.map((a) => a.plays)))
const maxDayMinutes = computed(() => Math.max(1, ...s.value.listening.days.map((d) => d.minutes)))

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

async function copySummary(): Promise<void> {
  const txt = [
    `${periodTitle.value} · Nexus Wrapped`,
    s.value.listening.archetype ? `Archetype: ${s.value.listening.archetype.name}` : '',
    `Listened: ${formatDuration(s.value.listening.minutes)} (${s.value.listening.plays} plays)`,
    topTrack.value ? `#1 Track: ${topTrack.value.name} — ${topTrack.value.artist}` : '',
    topArtist.value ? `#1 Artist: ${topArtist.value.name}` : '',
    s.value.cellar.tastings_count ? `Tastings: ${s.value.cellar.tastings_count}` : '',
    s.value.sports.count ? `Sports results: ${s.value.sports.count}` : '',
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
    const t = Math.min(1, (now - start) / 900)
    countFactor.value = 1 - Math.pow(1 - t, 3)
    if (t < 1) requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)
}

function go(index: number): void {
  const clamped = Math.max(0, Math.min(slides.value.length - 1, index))
  if (clamped !== current.value) {
    current.value = clamped
    progress.value = 0
    resetCountUp()
  }
}

function next(): void {
  if (current.value >= slides.value.length - 1) {
    emit('close')
    return
  }
  go(current.value + 1)
}

function prev(): void {
  if (current.value <= 0) {
    progress.value = 0
    return
  }
  go(current.value - 1)
}

function tick(ts: number): void {
  if (!props.open) return
  if (lastTs === 0) lastTs = ts
  const dt = ts - lastTs
  lastTs = ts
  if (!paused.value) {
    progress.value += dt / SLIDE_MS
    if (progress.value >= 1) {
      progress.value = 0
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
      progress.value = 0
      paused.value = false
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
        :style="{ background: activeSlide.bg, '--story-acc': activeSlide.accent }"
        role="dialog"
        aria-modal="true"
        :aria-label="`${periodTitle} story`"
      >
        <!-- Full-bleed blurred artwork backdrop -->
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

        <!-- Drifting kinetic orbs -->
        <div class="orb orb-a" aria-hidden="true" />
        <div class="orb orb-b" aria-hidden="true" />

        <!-- Top segmented progress bars -->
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

        <button type="button" class="tap-zone left" aria-label="Previous slide" @click="prev" />
        <button type="button" class="tap-zone right" aria-label="Next slide" @click="next" />

        <div class="story-stage">
          <Transition name="cinema-swap" mode="out-in">
            <!-- INTRO -->
            <div v-if="activeSlide.kind === 'intro'" key="intro" class="slide center">
              <div class="sleeve-wrap">
                <div class="pulse-ring" />
                <img v-if="topTrack?.album_image_url" :src="topTrack.album_image_url" alt="" class="intro-art" />
                <span v-else class="intro-art fallback"><NxIcon name="sparkles" :size="52" /></span>
              </div>
              <p class="kicker fly-1">{{ periodTitle }}</p>
              <h2 class="display fly-2">{{ digest.headline }}</h2>
              <p class="lead fly-3">Press → or tap right to unwrap.</p>
            </div>

            <!-- TIME IN SOUND -->
            <div v-else-if="activeSlide.kind === 'listening'" key="listening" class="slide center">
              <p class="kicker fly-1">You lived inside sound for</p>
              <div class="mega zoom-in">{{ formatDuration(animatedMinutes) }}</div>
              <p class="lead fly-2">across <b>{{ animatedPlays.toLocaleString() }}</b> plays.</p>
              <div v-if="mode === 'week' && s.listening.days.length" class="mini-bars">
                <div v-for="(d, i) in s.listening.days" :key="d.date" class="mb-col" :style="{ '--i': i }">
                  <div class="mb-track">
                    <i :style="{ height: d.minutes > 0 ? `${Math.max(10, Math.round((d.minutes / maxDayMinutes) * 100))}%` : '4px' }" />
                  </div>
                  <span>{{ d.label }}</span>
                </div>
              </div>
            </div>

            <!-- BINGE RECORD -->
            <div v-else-if="activeSlide.kind === 'binge' && s.insights?.listening" key="binge" class="slide center">
              <p class="kicker fly-1">Non-stop music</p>
              <div class="mega zoom-in">{{ s.insights.listening.nonstop_days }}d</div>
              <p class="lead fly-2">Longest streak: <b>{{ s.insights.listening.longest_streak_days }} consecutive days</b>.</p>
              <div class="facts-grid">
                <div v-if="s.insights.listening.binge_day" class="fact-box tilt-l" style="--i: 0">
                  <b>{{ s.insights.listening.binge_day.plays }}×</b>
                  <span>peak day ({{ s.insights.listening.binge_day.date }})</span>
                </div>
                <div v-if="s.insights.listening.most_replayed_in_day" class="fact-box tilt-r" style="--i: 1">
                  <b>{{ s.insights.listening.most_replayed_in_day.plays }}×</b>
                  <span>{{ s.insights.listening.most_replayed_in_day.track }} in 1 day</span>
                </div>
              </div>
            </div>

            <!-- CODE & SHIP -->
            <div v-else-if="activeSlide.kind === 'code' && s.insights?.github" key="code" class="slide center">
              <p class="kicker fly-1">You built things</p>
              <div class="mega zoom-in">{{ s.insights.github.contributions }}</div>
              <p class="lead fly-2">contributions · <b>{{ s.insights.github.merged_pr_count }} PRs merged</b> · {{ s.insights.github.longest_streak }}d streak</p>
              <div v-if="s.insights.github.busiest_day" class="f1-banner fly-3">
                Busiest day: <b>{{ s.insights.github.busiest_day.date }}</b> · {{ s.insights.github.busiest_day.count }} commits
              </div>
            </div>

            <!-- F1 TELEMETRY -->
            <div v-else-if="activeSlide.kind === 'telemetry' && s.insights?.f1" key="telemetry" class="slide center">
              <p class="kicker fly-1">Lights out</p>
              <div class="mega zoom-in">{{ s.insights.f1.laps_synced.toLocaleString() }}</div>
              <p class="lead fly-2">F1 telemetry laps synced across <b>{{ s.insights.f1.sessions_synced }} sessions</b>.</p>
            </div>

            <!-- LISTENING CLOCK -->
            <div v-else-if="activeSlide.kind === 'clock'" key="clock" class="slide center">
              <p class="kicker fly-1">When you press play</p>
              <h3 class="slide-title fly-2">Peak hour: {{ String(s.listening.peak_hour ?? 0).padStart(2, '0') }}:00</h3>
              <p class="lead fly-3"><b>{{ s.listening.night_share ?? 0 }}%</b> of plays happened after dark.</p>
              <div class="story-clock">
                <i
                  v-for="(cnt, h) in s.listening.hours"
                  :key="h"
                  :style="{
                    height: cnt > 0 ? `${Math.max(10, Math.round((cnt / Math.max(1, ...(s.listening.hours ?? [1]))) * 100))}%` : '4px',
                    '--i': h,
                  }"
                  :class="{ peak: h === s.listening.peak_hour }"
                />
              </div>
              <div class="story-clock-axis">
                <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span>
              </div>
            </div>

            <!-- AUDIO DNA -->
            <div v-else-if="activeSlide.kind === 'vibe' && s.listening.vibe" key="vibe" class="slide">
              <p class="kicker fly-1">Your Audio DNA</p>
              <h3 class="slide-title fly-2">Cruising at {{ s.listening.vibe.tempo ?? '—' }} BPM.</h3>
              <div class="dna-list">
                <div class="dna-row" style="--i: 0">
                  <span>Energy</span>
                  <div class="dna-track"><i :style="{ '--w': `${Math.round(s.listening.vibe.energy * 100)}%` }" /></div>
                  <b>{{ s.listening.vibe.energy.toFixed(2) }}</b>
                </div>
                <div class="dna-row" style="--i: 1">
                  <span>Valence</span>
                  <div class="dna-track"><i :style="{ '--w': `${Math.round(s.listening.vibe.valence * 100)}%` }" /></div>
                  <b>{{ s.listening.vibe.valence.toFixed(2) }}</b>
                </div>
                <div class="dna-row" style="--i: 2">
                  <span>Danceability</span>
                  <div class="dna-track"><i :style="{ '--w': `${Math.round(s.listening.vibe.danceability * 100)}%` }" /></div>
                  <b>{{ s.listening.vibe.danceability.toFixed(2) }}</b>
                </div>
                <div class="dna-row" style="--i: 3">
                  <span>Acoustic</span>
                  <div class="dna-track"><i :style="{ '--w': `${Math.round(s.listening.vibe.acousticness * 100)}%` }" /></div>
                  <b>{{ s.listening.vibe.acousticness.toFixed(2) }}</b>
                </div>
              </div>
            </div>

            <!-- ARCHETYPE REVEAL -->
            <div v-else-if="activeSlide.kind === 'archetype' && s.listening.archetype" key="archetype" class="slide center">
              <div class="arch-stamp zoom-in">
                <span class="kicker">Official persona</span>
                <h2 class="display">{{ s.listening.archetype.name }}</h2>
                <p class="lead">{{ s.listening.archetype.tagline }}</p>
                <span v-if="s.listening.top_genre" class="genre-pill">{{ s.listening.top_genre }}</span>
              </div>
            </div>

            <!-- TOP TRACKS -->
            <div v-else-if="activeSlide.kind === 'tracks'" key="tracks" class="slide">
              <p class="kicker fly-1">Heavy rotation</p>
              <div class="anthem-hero zoom-in">
                <img v-if="topTracks[0].album_image_url" :src="topTracks[0].album_image_url" alt="" class="anthem-cover" />
                <div class="anthem-txt">
                  <span class="badge-top">#1 Track · {{ topTracks[0].plays }}×</span>
                  <h3 class="slide-title">{{ topTracks[0].name }}</h3>
                  <p class="lead-sm">{{ topTracks[0].artist }}</p>
                </div>
              </div>
              <div class="podium">
                <div
                  v-for="(t, i) in topTracks.slice(1)"
                  :key="`${t.name}-${i}`"
                  class="podium-row"
                  :class="i % 2 === 0 ? 'from-left' : 'from-right'"
                  :style="{ '--i': i + 1 }"
                >
                  <span class="p-rank">{{ i + 2 }}</span>
                  <img v-if="t.album_image_url" :src="t.album_image_url" alt="" class="p-art" />
                  <span v-else class="p-art fallback"><NxIcon name="music" :size="18" /></span>
                  <div class="p-main">
                    <strong>{{ t.name }}</strong>
                    <span>{{ t.artist }}</span>
                  </div>
                  <span class="p-val">{{ t.plays }}×</span>
                </div>
              </div>
            </div>

            <!-- TOP ARTISTS -->
            <div v-else-if="activeSlide.kind === 'artists'" key="artists" class="slide">
              <p class="kicker fly-1">Soundtrack leaders</p>
              <div class="artist-hero zoom-in">
                <img v-if="topArtists[0].image_url" :src="topArtists[0].image_url" alt="" class="hero-avatar" />
                <span v-else class="hero-avatar fallback">{{ topArtists[0].name[0]?.toUpperCase() }}</span>
                <div>
                  <span class="badge-top">#1 Artist · {{ s.listening.loyalty_percent ?? 0 }}% loyalty</span>
                  <h3 class="slide-title">{{ topArtists[0].name }}</h3>
                  <p class="lead-sm">{{ topArtists[0].plays.toLocaleString() }} plays · {{ topArtists[0].minutes.toLocaleString() }}m</p>
                </div>
              </div>
              <div class="dna-list">
                <div v-for="(a, i) in topArtists" :key="`${a.name}-${i}`" class="dna-row" :style="{ '--i': i }">
                  <span class="truncate">{{ a.name }}</span>
                  <div class="dna-track"><i :style="{ '--w': `${Math.max(8, Math.round((a.plays / maxArtistPlays) * 100))}%` }" /></div>
                  <b>{{ a.plays }}×</b>
                </div>
              </div>
            </div>

            <!-- BY THE NUMBERS -->
            <div v-else-if="activeSlide.kind === 'facts'" key="facts" class="slide center">
              <p class="kicker fly-1">By the numbers</p>
              <h3 class="slide-title fly-2">Your listening fingerprint.</h3>
              <div class="facts-grid">
                <div class="fact-box tilt-l" style="--i: 0"><b>{{ (s.listening.unique_tracks ?? 0).toLocaleString() }}</b><span>unique tracks</span></div>
                <div class="fact-box tilt-r" style="--i: 1"><b>{{ (s.listening.unique_artists ?? 0).toLocaleString() }}</b><span>unique artists</span></div>
                <div class="fact-box tilt-r" style="--i: 2"><b>{{ s.listening.repeat_rate ?? 0 }}%</b><span>repeat rate</span></div>
                <div class="fact-box tilt-l" style="--i: 3"><b>{{ s.listening.loyalty_percent ?? 0 }}%</b><span>#1 artist share</span></div>
              </div>
            </div>

            <!-- SPORTS & F1 -->
            <div v-else-if="activeSlide.kind === 'sports'" key="sports" class="slide">
              <p class="kicker fly-1">Matchday chaos</p>
              <h3 class="slide-title fly-2">{{ (s.insights?.sports.total_points ?? 0).toLocaleString() }} points across {{ s.sports.count }} matches.</h3>
              <div v-if="s.insights?.sports.highest_scoring" class="f1-banner fly-3">
                Shootout: <b>{{ s.insights.sports.highest_scoring.match }}</b> · {{ s.insights.sports.highest_scoring.score }}
              </div>
              <div class="scores">
                <div v-for="(ev, i) in s.sports.highlights.slice(0, 4)" :key="ev.id" class="score-card" :style="{ '--i': i }">
                  <div class="sc-team right from-left">
                    <span>{{ ev.home_team }}</span>
                    <img v-if="ev.home_badge_url" :src="ev.home_badge_url" alt="" class="sc-badge" />
                  </div>
                  <div class="sc-mid" :class="{ starred: ev.starred }">
                    {{ ev.starred ? '★ ' : '' }}{{ ev.home_score }} – {{ ev.away_score }}
                  </div>
                  <div class="sc-team from-right">
                    <img v-if="ev.away_badge_url" :src="ev.away_badge_url" alt="" class="sc-badge" />
                    <span>{{ ev.away_team }}</span>
                  </div>
                </div>
              </div>
              <div v-if="s.f1" class="f1-banner fly-3">
                <NxIcon name="f1" :size="18" />
                <span><b>{{ s.f1.meeting_name }}</b> · {{ s.f1.sessions_count }} sessions</span>
              </div>
            </div>

            <!-- BEYOND THE SPEAKERS -->
            <div v-else-if="activeSlide.kind === 'cellar'" key="cellar" class="slide">
              <p class="kicker fly-1">Beyond the speakers</p>
              <h3 class="slide-title fly-2">Life logged.</h3>
              <div class="mosaic">
                <div v-for="(item, i) in s.cellar.items.slice(0, 4)" :key="`c-${i}`" class="tile" :style="{ '--i': i }">
                  <img v-if="item.image_url" :src="item.image_url" alt="" class="tile-img" />
                  <span v-else class="tile-img fallback"><NxIcon name="cellar" :size="22" /></span>
                  <div class="tile-txt">
                    <span class="tile-tag">{{ item.tag }}</span>
                    <strong>{{ item.name }}</strong>
                  </div>
                </div>
                <div v-for="(b, i) in s.library.items.slice(0, 2)" :key="`b-${i}`" class="tile" :style="{ '--i': i + 4 }">
                  <img v-if="b.image_url" :src="b.image_url" alt="" class="tile-img" />
                  <span v-else class="tile-img fallback"><NxIcon name="library" :size="22" /></span>
                  <div class="tile-txt">
                    <span class="tile-tag">{{ b.status }}</span>
                    <strong>{{ b.title }}</strong>
                  </div>
                </div>
              </div>
            </div>

            <!-- FINALE POSTER -->
            <div v-else key="finale" class="slide center">
              <div class="poster zoom-in">
                <div class="poster-top">
                  <img v-if="topTrack?.album_image_url" :src="topTrack.album_image_url" alt="" class="poster-art" />
                  <div class="poster-head">
                    <span class="kicker">{{ periodTitle }}</span>
                    <h3>Nexus Wrapped</h3>
                  </div>
                </div>
                <div class="poster-stats">
                  <div><b>{{ formatDuration(s.listening.minutes) }}</b><span>listened</span></div>
                  <div><b>{{ s.listening.plays.toLocaleString() }}</b><span>plays</span></div>
                  <div><b>{{ s.cellar.tastings_count }}</b><span>tastings</span></div>
                  <div><b>{{ s.sports.count }}</b><span>matches</span></div>
                </div>
                <div v-if="s.listening.archetype" class="poster-foot">
                  <span>Archetype</span>
                  <strong>{{ s.listening.archetype.name }}</strong>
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

        <div class="story-foot">
          <span>{{ current + 1 }} / {{ slides.length }}</span>
          <span>← → navigate · space pause · esc close</span>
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
  filter: blur(72px) saturate(1.6);
  opacity: 0.3;
  z-index: 0;
  pointer-events: none;
  animation: slowZoom 14s ease-in-out infinite alternate;
}

.orb {
  position: fixed;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.34;
  z-index: 0;
  pointer-events: none;
  background: var(--story-acc);
}

.orb-a {
  width: 38vw;
  height: 38vw;
  top: -12vw;
  left: -8vw;
  animation: orbDrift 12s ease-in-out infinite alternate;
}

.orb-b {
  width: 32vw;
  height: 32vw;
  bottom: -10vw;
  right: -6vw;
  animation: orbDrift 16s ease-in-out infinite alternate-reverse;
}

.story-bars {
  display: flex;
  gap: 6px;
  position: relative;
  z-index: 4;
}

.bar-track {
  flex: 1;
  height: 4px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  overflow: hidden;
  cursor: pointer;
}

.bar-fill {
  display: block;
  height: 100%;
  background: #fff;
  border-radius: 999px;
}

.story-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 14px;
  position: relative;
  z-index: 4;
}

.story-eyebrow {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.78);
}

.story-controls {
  display: flex;
  gap: 8px;
}

.ctrl-btn {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(0, 0, 0, 0.3);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  backdrop-filter: blur(10px);
}

.tap-zone {
  position: fixed;
  top: 76px;
  bottom: 54px;
  width: 28%;
  z-index: 3;
  background: transparent;
  border: 0;
  cursor: pointer;
}

.tap-zone.left { left: 0; }
.tap-zone.right { right: 0; }

.story-stage {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  z-index: 4;
  pointer-events: none;
}

.slide {
  width: min(720px, 100%);
  display: flex;
  flex-direction: column;
  gap: 18px;
  pointer-events: auto;
}

.slide.center {
  align-items: center;
  text-align: center;
}

.kicker {
  margin: 0;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--story-acc);
}

.display {
  margin: 0;
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: clamp(46px, 8vw, 88px);
  line-height: 0.94;
  font-weight: 400;
}

.slide-title {
  margin: 0;
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: clamp(34px, 5vw, 56px);
  line-height: 1;
  font-weight: 400;
}

.mega {
  font-size: clamp(72px, 14vw, 138px);
  font-weight: 800;
  letter-spacing: -0.05em;
  line-height: 0.92;
  color: var(--story-acc);
  text-shadow: 0 0 60px color-mix(in srgb, var(--story-acc) 45%, transparent);
  font-variant-numeric: tabular-nums;
}

.lead {
  margin: 0;
  font-size: 17px;
  color: rgba(255, 255, 255, 0.8);
}

.lead-sm {
  margin: 0;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.78);
}

/* Intro Sleeve + Pulse */
.sleeve-wrap {
  position: relative;
  display: grid;
  place-items: center;
}

.pulse-ring {
  position: absolute;
  width: 112%;
  height: 112%;
  border-radius: 30px;
  border: 2px solid var(--story-acc);
  opacity: 0.45;
  animation: pulseOut 2.4s ease-out infinite;
}

.intro-art {
  width: min(220px, 48vw);
  height: min(220px, 48vw);
  border-radius: 24px;
  object-fit: cover;
  box-shadow: 0 32px 80px rgba(0, 0, 0, 0.6);
  animation: spinDrop 0.8s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.intro-art.fallback {
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.1);
}

/* Bars & Clock */
.mini-bars {
  width: min(480px, 100%);
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
}

.mb-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
}

.mb-track {
  width: 100%;
  height: 92px;
  display: flex;
  align-items: flex-end;
}

.mb-track i {
  width: 100%;
  border-radius: 8px 8px 3px 3px;
  background: var(--story-acc);
  animation: riseBar 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(var(--i, 0) * 60ms);
}

.story-clock {
  width: min(580px, 100%);
  height: 150px;
  display: grid;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  gap: 4px;
  align-items: end;
}

.story-clock i {
  width: 100%;
  border-radius: 5px 5px 2px 2px;
  background: rgba(255, 255, 255, 0.32);
  animation: riseBar 0.65s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(var(--i, 0) * 20ms);
}

.story-clock i.peak {
  background: var(--story-acc);
  box-shadow: 0 0 22px var(--story-acc);
}

.story-clock-axis {
  width: min(580px, 100%);
  display: flex;
  justify-content: space-between;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.62);
}

/* DNA Bars */
.dna-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dna-row {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr) 50px;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  animation: flyUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(var(--i, 0) * 80ms);
}

.dna-track {
  height: 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}

.dna-track i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--story-acc);
  width: var(--w, 0%);
  animation: growW 0.8s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(var(--i, 0) * 90ms + 120ms);
}

.dna-row b {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

/* Archetype Stamp */
.arch-stamp {
  padding: 40px 34px;
  border-radius: 32px;
  background: rgba(0, 0, 0, 0.36);
  border: 2px solid color-mix(in srgb, var(--story-acc) 55%, transparent);
  backdrop-filter: blur(18px);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  box-shadow: 0 36px 90px rgba(0, 0, 0, 0.55);
}

.genre-pill {
  padding: 6px 16px;
  border-radius: 999px;
  background: var(--story-acc);
  color: #091310;
  font-weight: 700;
  font-size: 13px;
}

/* Tracks Podium */
.anthem-hero {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 16px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(12px);
}

.anthem-cover {
  width: 96px;
  height: 96px;
  border-radius: 16px;
  object-fit: cover;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.5);
  flex-shrink: 0;
}

.anthem-txt {
  min-width: 0;
}

.podium,
.scores {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.podium-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.08);
}

.p-rank {
  font-family: 'JetBrains Mono', monospace;
  font-weight: 700;
  color: var(--story-acc);
  width: 18px;
}

.p-art {
  width: 46px;
  height: 46px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
}

.p-art.fallback {
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.12);
}

.p-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.p-main strong,
.p-main span,
.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.p-main span {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.68);
}

.p-val {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* Artist Hero */
.artist-hero {
  display: flex;
  align-items: center;
  gap: 18px;
}

.hero-avatar {
  width: 104px;
  height: 104px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid var(--story-acc);
  box-shadow: 0 0 0 8px color-mix(in srgb, var(--story-acc) 22%, transparent);
  flex-shrink: 0;
}

.hero-avatar.fallback {
  display: grid;
  place-items: center;
  font-size: 38px;
  font-weight: 800;
  background: rgba(255, 255, 255, 0.1);
}

.badge-top {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--story-acc);
}

/* Sticker Facts */
.facts-grid {
  width: min(540px, 100%);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.fact-box {
  padding: 22px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.09);
  border: 1px solid rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(10px);
  display: flex;
  flex-direction: column;
  gap: 4px;
  animation: stickerPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  animation-delay: calc(var(--i, 0) * 90ms);
}

.fact-box.tilt-l { --r: -2deg; }
.fact-box.tilt-r { --r: 2deg; }

.fact-box b {
  font-size: clamp(32px, 5vw, 48px);
  font-weight: 800;
  color: var(--story-acc);
  font-variant-numeric: tabular-nums;
}

.fact-box span {
  font-size: 11.5px;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: rgba(255, 255, 255, 0.72);
}

/* Sports */
.score-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.08);
}

.sc-team {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 14px;
  min-width: 0;
}

.sc-team.right { justify-content: flex-end; text-align: right; }

.sc-badge {
  width: 28px;
  height: 28px;
  object-fit: contain;
  flex-shrink: 0;
}

.sc-mid {
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.35);
  font-family: 'JetBrains Mono', monospace;
  font-weight: 700;
  white-space: nowrap;
}

.sc-mid.starred { color: var(--story-acc); }

.f1-banner {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  font-size: 14px;
  align-self: center;
}

/* Life Logged Mosaic */
.mosaic {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
}

.tile {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.08);
  animation: stickerPop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  animation-delay: calc(var(--i, 0) * 65ms);
}

.tile-img {
  width: 100%;
  aspect-ratio: 4 / 3;
  border-radius: 12px;
  object-fit: cover;
}

.tile-img.fallback {
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.12);
}

.tile-txt {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.tile-txt strong {
  font-size: 13.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tile-tag {
  font-size: 10.5px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--story-acc);
}

/* Holographic Poster */
.poster {
  width: min(430px, 100%);
  padding: 28px;
  border-radius: 30px;
  background: linear-gradient(155deg, rgba(10, 22, 18, 0.85), rgba(16, 12, 28, 0.85));
  border: 2px solid color-mix(in srgb, var(--story-acc) 55%, rgba(255, 255, 255, 0.2));
  backdrop-filter: blur(20px);
  display: flex;
  flex-direction: column;
  gap: 22px;
  text-align: left;
  box-shadow: 0 36px 90px rgba(0, 0, 0, 0.6), 0 0 60px color-mix(in srgb, var(--story-acc) 22%, transparent);
}

.poster-top { display: flex; align-items: center; gap: 14px; }
.poster-art { width: 72px; height: 72px; border-radius: 16px; object-fit: cover; }
.poster-head h3 { margin: 2px 0 0; font-family: 'Instrument Serif', Georgia, serif; font-size: 34px; font-weight: 400; }

.poster-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.poster-stats div { display: flex; flex-direction: column; }
.poster-stats b { font-size: 30px; font-weight: 800; color: var(--story-acc); font-variant-numeric: tabular-nums; }
.poster-stats span { font-size: 11px; color: rgba(255, 255, 255, 0.68); text-transform: uppercase; letter-spacing: 0.08em; }

.poster-foot {
  padding-top: 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.14);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.poster-foot span { color: rgba(255, 255, 255, 0.62); font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.08em; }

.finale-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}

.story-foot {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.62);
  position: relative;
  z-index: 4;
}

/* Kinetic Entrance Animations */
.fly-1 { animation: flyUp 0.5s cubic-bezier(0.22, 1, 0.36, 1) 40ms both; }
.fly-2 { animation: flyUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) 130ms both; }
.fly-3 { animation: flyUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) 220ms both; }
.zoom-in { animation: zoomPop 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }
.from-left { animation: slideL 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i, 0) * 75ms); }
.from-right { animation: slideR 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: calc(var(--i, 0) * 75ms); }

@keyframes flyUp { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: translateY(0); } }
@keyframes zoomPop { from { opacity: 0; transform: scale(0.72); } to { opacity: 1; transform: scale(1); } }
@keyframes slideL { from { opacity: 0; transform: translateX(-44px); } to { opacity: 1; transform: translateX(0); } }
@keyframes slideR { from { opacity: 0; transform: translateX(44px); } to { opacity: 1; transform: translateX(0); } }
@keyframes spinDrop { from { opacity: 0; transform: scale(0.6) rotate(-14deg); } to { opacity: 1; transform: scale(1) rotate(0); } }
@keyframes stickerPop { from { opacity: 0; transform: scale(0.6) rotate(0deg); } to { opacity: 1; transform: scale(1) rotate(var(--r, 0deg)); } }
@keyframes riseBar { from { transform: scaleY(0); transform-origin: bottom; } to { transform: scaleY(1); transform-origin: bottom; } }
@keyframes growW { from { transform: scaleX(0); transform-origin: left; } to { transform: scaleX(1); transform-origin: left; } }
@keyframes pulseOut { 0% { transform: scale(0.92); opacity: 0.55; } 100% { transform: scale(1.18); opacity: 0; } }
@keyframes orbDrift { from { transform: translate(0, 0) scale(1); } to { transform: translate(40px, 30px) scale(1.15); } }
@keyframes slowZoom { from { transform: scale(1); } to { transform: scale(1.12); } }

.story-fade-enter-active, .story-fade-leave-active { transition: opacity 0.3s ease; }
.story-fade-enter-from, .story-fade-leave-to { opacity: 0; }
.bg-fade-enter-active, .bg-fade-leave-active { transition: opacity 0.8s ease; }
.bg-fade-enter-from, .bg-fade-leave-to { opacity: 0; }
.cinema-swap-enter-active, .cinema-swap-leave-active { transition: opacity 0.25s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
.cinema-swap-enter-from { opacity: 0; transform: scale(0.96) translateY(16px); }
.cinema-swap-leave-to { opacity: 0; transform: scale(1.03) translateY(-12px); }

@media (max-width: 640px) {
  .dna-row { grid-template-columns: 92px minmax(0, 1fr) 44px; }
  .story-foot span:last-child { display: none; }
}
</style>
