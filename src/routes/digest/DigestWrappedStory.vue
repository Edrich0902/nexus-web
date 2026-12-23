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

type SlideKind = 'intro' | 'listening' | 'clock' | 'vibe' | 'archetype' | 'tracks' | 'artists' | 'facts' | 'sports' | 'cellar' | 'finale'

interface Slide {
  kind: SlideKind
  bg: string
  accent: string
  eyebrow: string
}

const SLIDE_MS = 6500
const current = ref(0)
const paused = ref(false)
const progress = ref(0)
const countFactor = ref(0)

let rafId = 0
let lastTs = 0

const s = computed(() => props.digest.summary)
const topTrack = computed(() => s.value.listening.top_track)
const topTracks = computed(() =>
  s.value.listening.top_tracks?.length
    ? s.value.listening.top_tracks
    : topTrack.value ? [topTrack.value] : [],
)
const topArtists = computed(() =>
  s.value.listening.top_artists?.length
    ? s.value.listening.top_artists
    : s.value.listening.top_artist ? [s.value.listening.top_artist] : [],
)

const periodTitle = computed(() => {
  if (props.mode === 'year') return `${props.digest.label} Wrapped`
  if (props.mode === 'month') return `${props.digest.label} Recap`
  return `Week ${props.digest.iso_week ?? ''}`.trim()
})

const copied = ref(false)

async function copySummary(): Promise<void> {
  const txt = [
    `${periodTitle.value} · Nexus Wrapped`,
    s.value.listening.archetype ? `Archetype: ${s.value.listening.archetype.name}` : '',
    `Listened: ${formatDuration(s.value.listening.minutes)} (${s.value.listening.plays} plays)`,
    topTrack.value ? `#1 Track: ${topTrack.value.name} — ${topTrack.value.artist}` : '',
    s.value.listening.top_artist ? `#1 Artist: ${s.value.listening.top_artist.name}` : '',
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

const slides = computed<Slide[]>(() => {
  const list: Slide[] = [
    { kind: 'intro', bg: 'radial-gradient(circle at 20% 15%, rgba(62, 207, 142, 0.35), transparent 55%), radial-gradient(circle at 85% 80%, rgba(241, 164, 92, 0.28), transparent 55%), #091310', accent: '#3ecf8e', eyebrow: periodTitle.value },
    { kind: 'listening', bg: 'radial-gradient(circle at 80% 20%, rgba(30, 215, 96, 0.38), transparent 55%), radial-gradient(circle at 15% 85%, rgba(15, 118, 110, 0.35), transparent 60%), #071612', accent: '#1ed760', eyebrow: 'Time in sound' },
  ]
  if (s.value.listening.hours?.some((h) => h > 0)) {
    list.push({ kind: 'clock', bg: 'radial-gradient(circle at 25% 20%, rgba(56, 189, 248, 0.36), transparent 55%), radial-gradient(circle at 80% 80%, rgba(99, 102, 241, 0.3), transparent 55%), #07101c', accent: '#38bdf8', eyebrow: 'Your clock' })
  }
  if (s.value.listening.vibe) {
    list.push({ kind: 'vibe', bg: 'radial-gradient(circle at 70% 15%, rgba(236, 72, 153, 0.34), transparent 55%), radial-gradient(circle at 20% 80%, rgba(245, 158, 11, 0.28), transparent 55%), #180a14', accent: '#f472b6', eyebrow: 'Audio DNA' })
  }
  if (s.value.listening.archetype) {
    list.push({ kind: 'archetype', bg: 'radial-gradient(circle at 50% 20%, rgba(251, 191, 36, 0.34), transparent 55%), radial-gradient(circle at 80% 85%, rgba(62, 207, 142, 0.26), transparent 55%), #141108', accent: '#fbbf24', eyebrow: 'Your archetype' })
  }
  if (topTracks.value.length) {
    list.push({ kind: 'tracks', bg: 'radial-gradient(circle at 15% 25%, rgba(168, 85, 247, 0.34), transparent 55%), radial-gradient(circle at 85% 75%, rgba(236, 72, 153, 0.28), transparent 55%), #130b18', accent: '#c084fc', eyebrow: 'Heavy rotation' })
  }
  if (topArtists.value.length) {
    list.push({ kind: 'artists', bg: 'radial-gradient(circle at 75% 15%, rgba(245, 158, 11, 0.36), transparent 55%), radial-gradient(circle at 20% 80%, rgba(239, 68, 68, 0.24), transparent 55%), #171009', accent: '#fbbf24', eyebrow: 'On repeat' })
  }
  if ((s.value.listening.unique_tracks ?? 0) > 0) {
    list.push({ kind: 'facts', bg: 'radial-gradient(circle at 15% 15%, rgba(45, 212, 191, 0.34), transparent 55%), radial-gradient(circle at 85% 85%, rgba(168, 85, 247, 0.25), transparent 55%), #071516', accent: '#2dd4bf', eyebrow: 'By the numbers' })
  }
  if (s.value.sports.highlights.length || s.value.f1) {
    list.push({ kind: 'sports', bg: 'radial-gradient(circle at 20% 20%, rgba(56, 189, 248, 0.34), transparent 55%), radial-gradient(circle at 80% 80%, rgba(34, 197, 94, 0.26), transparent 55%), #08131a', accent: '#38bdf8', eyebrow: 'Sports & F1' })
  }
  if (s.value.cellar.items.length || s.value.library.items.length || s.value.github.repos.length) {
    list.push({ kind: 'cellar', bg: 'radial-gradient(circle at 80% 20%, rgba(244, 63, 94, 0.3), transparent 55%), radial-gradient(circle at 20% 80%, rgba(217, 119, 6, 0.28), transparent 55%), #190c10', accent: '#fb7185', eyebrow: 'Beyond the speakers' })
  }
  list.push({ kind: 'finale', bg: 'radial-gradient(circle at 50% 0%, rgba(62, 207, 142, 0.36), transparent 55%), radial-gradient(circle at 50% 100%, rgba(241, 164, 92, 0.24), transparent 55%), #0a1412', accent: '#3ecf8e', eyebrow: `${periodTitle.value} · Poster` })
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
              :style="{
                width: idx < current ? '100%' : idx === current ? `${Math.round(progress * 100)}%` : '0%',
              }"
            />
          </button>
        </div>

        <!-- Header controls -->
        <div class="story-head">
          <span class="story-eyebrow">{{ activeSlide.eyebrow }}</span>
          <div class="story-controls">
            <button
              type="button"
              class="ctrl-btn"
              :aria-label="paused ? 'Play' : 'Pause'"
              @click="paused = !paused"
            >
              <NxIcon :name="paused ? 'play' : 'pause'" :size="16" />
            </button>
            <button type="button" class="ctrl-btn" aria-label="Close recap" @click="emit('close')">
              <NxIcon name="close" :size="18" />
            </button>
          </div>
        </div>

        <!-- Tap zones -->
        <button type="button" class="tap-zone left" aria-label="Previous slide" @click="prev" />
        <button type="button" class="tap-zone right" aria-label="Next slide" @click="next" />

        <!-- Slide Stage -->
        <div class="story-stage">
          <Transition name="slide-pop" mode="out-in">
            <!-- INTRO -->
            <div v-if="activeSlide.kind === 'intro'" key="intro" class="slide center">
              <div class="art-halo">
                <img v-if="topTrack?.album_image_url" :src="topTrack.album_image_url" alt="" class="intro-art" />
                <span v-else class="intro-art fallback"><NxIcon name="sparkles" :size="48" /></span>
              </div>
              <p class="kicker">{{ periodTitle }}</p>
              <h2 class="display">{{ digest.headline }}</h2>
              <p class="lead">Tap right or press → to unwrap your moments.</p>
            </div>

            <!-- LISTENING -->
            <div v-else-if="activeSlide.kind === 'listening'" key="listening" class="slide center">
              <p class="kicker">You spent</p>
              <div class="mega">{{ formatDuration(animatedMinutes) }}</div>
              <p class="lead">across <b>{{ animatedPlays.toLocaleString() }}</b> plays.</p>

              <div v-if="mode === 'week' && s.listening.days.length" class="mini-bars">
                <div v-for="(d, i) in s.listening.days" :key="d.date" class="mb-col" :style="{ '--i': i }">
                  <div class="mb-track">
                    <i :style="{ height: d.minutes > 0 ? `${Math.max(10, Math.round((d.minutes / maxDayMinutes) * 100))}%` : '4px' }" />
                  </div>
                  <span>{{ d.label }}</span>
                </div>
              </div>
            </div>

            <!-- LISTENING CLOCK -->
            <div v-else-if="activeSlide.kind === 'clock'" key="clock" class="slide center">
              <p class="kicker">When you listen</p>
              <h3 class="slide-title">Peak hour: {{ String(s.listening.peak_hour ?? 0).padStart(2, '0') }}:00</h3>
              <p class="lead"><b>{{ s.listening.night_share ?? 0 }}%</b> of your plays happened after dark (22:00–05:00).</p>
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

            <!-- AUDIO VIBE -->
            <div v-else-if="activeSlide.kind === 'vibe' && s.listening.vibe" key="vibe" class="slide">
              <p class="kicker">Your Audio DNA</p>
              <h3 class="slide-title">Average {{ s.listening.vibe.tempo ?? '—' }} BPM.</h3>
              <div class="artist-bars">
                <div class="ab-row">
                  <span class="ab-name">Energy</span>
                  <div class="ab-track"><i :style="{ width: `${Math.round(s.listening.vibe.energy * 100)}%` }" /></div>
                  <span class="ab-val">{{ s.listening.vibe.energy.toFixed(2) }}</span>
                </div>
                <div class="ab-row">
                  <span class="ab-name">Valence</span>
                  <div class="ab-track"><i :style="{ width: `${Math.round(s.listening.vibe.valence * 100)}%` }" /></div>
                  <span class="ab-val">{{ s.listening.vibe.valence.toFixed(2) }}</span>
                </div>
                <div class="ab-row">
                  <span class="ab-name">Danceability</span>
                  <div class="ab-track"><i :style="{ width: `${Math.round(s.listening.vibe.danceability * 100)}%` }" /></div>
                  <span class="ab-val">{{ s.listening.vibe.danceability.toFixed(2) }}</span>
                </div>
                <div class="ab-row">
                  <span class="ab-name">Acousticness</span>
                  <div class="ab-track"><i :style="{ width: `${Math.round(s.listening.vibe.acousticness * 100)}%` }" /></div>
                  <span class="ab-val">{{ s.listening.vibe.acousticness.toFixed(2) }}</span>
                </div>
              </div>
            </div>

            <!-- ARCHETYPE REVEAL -->
            <div v-else-if="activeSlide.kind === 'archetype' && s.listening.archetype" key="archetype" class="slide center">
              <p class="kicker">You are</p>
              <h2 class="display">{{ s.listening.archetype.name }}</h2>
              <p class="lead">{{ s.listening.archetype.tagline }}</p>
              <span v-if="s.listening.top_genre" class="f1-banner">Top genre: <b>{{ s.listening.top_genre }}</b></span>
            </div>

            <!-- SUPERLATIVES -->
            <div v-else-if="activeSlide.kind === 'facts'" key="facts" class="slide center">
              <p class="kicker">By the numbers</p>
              <h3 class="slide-title">Your listening fingerprint.</h3>
              <div class="facts-grid">
                <div class="fact-box"><b>{{ (s.listening.unique_tracks ?? 0).toLocaleString() }}</b><span>unique tracks</span></div>
                <div class="fact-box"><b>{{ (s.listening.unique_artists ?? 0).toLocaleString() }}</b><span>unique artists</span></div>
                <div class="fact-box"><b>{{ s.listening.repeat_rate ?? 0 }}%</b><span>repeat rate</span></div>
                <div class="fact-box"><b>{{ s.listening.loyalty_percent ?? 0 }}%</b><span>#1 artist share</span></div>
              </div>
            </div>

            <!-- TOP TRACKS -->
            <div v-else-if="activeSlide.kind === 'tracks'" key="tracks" class="slide">
              <p class="kicker">Your top tracks</p>
              <h3 class="slide-title">On heavy rotation.</h3>
              <div class="podium">
                <div v-for="(t, i) in topTracks" :key="`${t.name}-${i}`" class="podium-row" :style="{ '--i': i }">
                  <span class="p-rank">{{ i + 1 }}</span>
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
              <p class="kicker">Soundtrack leaders</p>
              <div class="artist-hero">
                <img v-if="topArtists[0].image_url" :src="topArtists[0].image_url" alt="" class="hero-avatar" />
                <span v-else class="hero-avatar fallback">{{ topArtists[0].name[0]?.toUpperCase() }}</span>
                <div>
                  <span class="badge-top">#1 Artist</span>
                  <h3 class="slide-title">{{ topArtists[0].name }}</h3>
                  <p class="lead-sm">{{ topArtists[0].plays }} plays · {{ topArtists[0].minutes }}m</p>
                </div>
              </div>
              <div class="artist-bars">
                <div v-for="(a, i) in topArtists" :key="`${a.name}-${i}`" class="ab-row" :style="{ '--i': i }">
                  <span class="ab-name">{{ a.name }}</span>
                  <div class="ab-track">
                    <i :style="{ width: `${Math.max(8, Math.round((a.plays / maxArtistPlays) * 100))}%` }" />
                  </div>
                  <span class="ab-val">{{ a.plays }}×</span>
                </div>
              </div>
            </div>

            <!-- SPORTS & F1 -->
            <div v-else-if="activeSlide.kind === 'sports'" key="sports" class="slide">
              <p class="kicker">Matchday moments</p>
              <h3 class="slide-title">{{ s.sports.count }} results logged.</h3>
              <div class="scores">
                <div v-for="(ev, i) in s.sports.highlights.slice(0, 4)" :key="ev.id" class="score-card" :style="{ '--i': i }">
                  <div class="sc-team right">
                    <span>{{ ev.home_team }}</span>
                    <img v-if="ev.home_badge_url" :src="ev.home_badge_url" alt="" class="sc-badge" />
                  </div>
                  <div class="sc-mid" :class="{ starred: ev.starred }">
                    {{ ev.starred ? '★ ' : '' }}{{ ev.home_score }} – {{ ev.away_score }}
                  </div>
                  <div class="sc-team">
                    <img v-if="ev.away_badge_url" :src="ev.away_badge_url" alt="" class="sc-badge" />
                    <span>{{ ev.away_team }}</span>
                  </div>
                </div>
              </div>
              <div v-if="s.f1" class="f1-banner">
                <NxIcon name="f1" :size="18" />
                <span><b>{{ s.f1.meeting_name }}</b> · {{ s.f1.sessions_count }} sessions</span>
              </div>
            </div>

            <!-- CELLAR / LIBRARY / CODE -->
            <div v-else-if="activeSlide.kind === 'cellar'" key="cellar" class="slide">
              <p class="kicker">Beyond the speakers</p>
              <h3 class="slide-title">Life logged.</h3>
              <div class="mosaic">
                <div v-for="(item, i) in s.cellar.items.slice(0, 3)" :key="`c-${i}`" class="tile" :style="{ '--i': i }">
                  <img v-if="item.image_url" :src="item.image_url" alt="" class="tile-img" />
                  <span v-else class="tile-img fallback"><NxIcon name="cellar" :size="20" /></span>
                  <div class="tile-txt">
                    <span class="tile-tag">{{ item.tag }}</span>
                    <strong>{{ item.name }}</strong>
                  </div>
                </div>
                <div v-for="(b, i) in s.library.items.slice(0, 2)" :key="`b-${i}`" class="tile" :style="{ '--i': i + 3 }">
                  <img v-if="b.image_url" :src="b.image_url" alt="" class="tile-img" />
                  <span v-else class="tile-img fallback"><NxIcon name="library" :size="20" /></span>
                  <div class="tile-txt">
                    <span class="tile-tag">{{ b.status }}</span>
                    <strong>{{ b.title }}</strong>
                  </div>
                </div>
              </div>
              <p v-if="s.github.active_repos" class="lead-sm center-txt">
                Plus <b>{{ s.github.active_repos }}</b> active GitHub repo{{ s.github.active_repos === 1 ? '' : 's' }} pushed.
              </p>
            </div>

            <!-- FINALE POSTER -->
            <div v-else key="finale" class="slide center">
              <div class="poster">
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
                <div v-if="topTrack" class="poster-foot">
                  <span>#1 Track</span>
                  <strong>{{ topTrack.name }} — {{ topTrack.artist }}</strong>
                </div>
              </div>
              <div class="finale-actions">
                <Button rounded severity="secondary" :label="copied ? 'Copied!' : 'Copy summary'" @click="copySummary">
                  <template #icon="{ class: iconClass }">
                    <NxIcon :name="copied ? 'check' : 'bookmark'" :size="16" :class="iconClass" />
                  </template>
                </Button>
                <Button rounded severity="contrast" label="Back to overview" @click="emit('close')" />
              </div>
            </div>
          </Transition>
        </div>

        <!-- Bottom nav hint -->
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
  transition: background 0.7s ease;
}

.story-bars {
  display: flex;
  gap: 6px;
  position: relative;
  z-index: 3;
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
  transition: width 0.08s linear;
}

.story-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 14px;
  position: relative;
  z-index: 3;
}

.story-eyebrow {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.72);
}

.story-controls {
  display: flex;
  gap: 8px;
}

.ctrl-btn {
  width: 36px;
  height: 36px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(0, 0, 0, 0.28);
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  backdrop-filter: blur(8px);
}

.ctrl-btn:hover {
  background: rgba(255, 255, 255, 0.16);
}

.tap-zone {
  position: fixed;
  top: 76px;
  bottom: 54px;
  width: 28%;
  z-index: 2;
  background: transparent;
  border: 0;
  cursor: pointer;
}

.tap-zone.left {
  left: 0;
}

.tap-zone.right {
  right: 0;
}

.story-stage {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  z-index: 3;
  pointer-events: none;
}

.slide {
  width: min(680px, 100%);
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
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--story-acc);
}

.display {
  margin: 0;
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: clamp(42px, 7vw, 76px);
  line-height: 0.98;
  font-weight: 400;
}

.slide-title {
  margin: 0;
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: clamp(34px, 5vw, 54px);
  line-height: 1.02;
  font-weight: 400;
}

.mega {
  font-size: clamp(64px, 12vw, 120px);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 0.95;
  color: var(--story-acc);
  font-variant-numeric: tabular-nums;
}

.lead {
  margin: 0;
  font-size: 17px;
  color: rgba(255, 255, 255, 0.78);
}

.lead-sm {
  margin: 0;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.75);
}

.center-txt {
  text-align: center;
}

.art-halo {
  padding: 8px;
  border-radius: 28px;
  background: radial-gradient(circle, color-mix(in srgb, var(--story-acc) 50%, transparent), transparent 72%);
  animation: float 4.5s ease-in-out infinite;
}

.intro-art {
  width: min(210px, 46vw);
  height: min(210px, 46vw);
  border-radius: 22px;
  object-fit: cover;
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.55);
}

.intro-art.fallback {
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.1);
}

.mini-bars {
  width: min(460px, 100%);
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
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
  display: block;
  width: 100%;
  border-radius: 8px 8px 3px 3px;
  background: var(--story-acc);
  animation: riseBar 0.7s ease both;
  animation-delay: calc(var(--i, 0) * 60ms);
}

.podium,
.artist-bars,
.scores {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.podium-row,
.score-card,
.ab-row {
  animation: popUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(var(--i, 0) * 70ms);
}

.podium-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(8px);
}

.p-rank {
  font-family: 'JetBrains Mono', monospace;
  font-weight: 700;
  color: var(--story-acc);
  width: 18px;
}

.p-art {
  width: 48px;
  height: 48px;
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
.p-main span {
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

.artist-hero {
  display: flex;
  align-items: center;
  gap: 18px;
}

.hero-avatar {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid var(--story-acc);
  flex-shrink: 0;
}

.hero-avatar.fallback {
  display: grid;
  place-items: center;
  font-size: 36px;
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

.ab-row {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr) 48px;
  align-items: center;
  gap: 12px;
  font-size: 13.5px;
}

.ab-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.ab-track {
  height: 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
}

.ab-track i {
  display: block;
  height: 100%;
  background: var(--story-acc);
  border-radius: 999px;
}

.ab-val {
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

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

.sc-team.right {
  justify-content: flex-end;
  text-align: right;
}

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

.sc-mid.starred {
  color: var(--story-acc);
}

.f1-banner {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  font-size: 14px;
  align-self: center;
}

.mosaic {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
}

.tile {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.08);
  animation: popUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(var(--i, 0) * 60ms);
}

.tile-img {
  width: 48px;
  height: 48px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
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

.poster {
  width: min(420px, 100%);
  padding: 26px;
  border-radius: 28px;
  background: rgba(0, 0, 0, 0.42);
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(18px);
  display: flex;
  flex-direction: column;
  gap: 22px;
  text-align: left;
  box-shadow: 0 32px 80px rgba(0, 0, 0, 0.55);
}

.poster-top {
  display: flex;
  align-items: center;
  gap: 14px;
}

.poster-art {
  width: 68px;
  height: 68px;
  border-radius: 14px;
  object-fit: cover;
}

.poster-head h3 {
  margin: 2px 0 0;
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: 32px;
  font-weight: 400;
}

.poster-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.poster-stats div {
  display: flex;
  flex-direction: column;
}

.poster-stats b {
  font-size: 28px;
  font-weight: 800;
  color: var(--story-acc);
  font-variant-numeric: tabular-nums;
}

.poster-stats span {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.poster-foot {
  padding-top: 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.14);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
}

.poster-foot span {
  color: rgba(255, 255, 255, 0.65);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.done-btn {
  margin-top: 6px;
}

.finale-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 8px;
}

.story-clock {
  width: min(560px, 100%);
  height: 140px;
  display: grid;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  gap: 4px;
  align-items: end;
  margin-top: 10px;
}

.story-clock i {
  display: block;
  width: 100%;
  border-radius: 4px 4px 2px 2px;
  background: rgba(255, 255, 255, 0.35);
  animation: riseBar 0.65s ease both;
  animation-delay: calc(var(--i, 0) * 18ms);
}

.story-clock i.peak {
  background: var(--story-acc);
}

.story-clock-axis {
  width: min(560px, 100%);
  display: flex;
  justify-content: space-between;
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.6);
}

.facts-grid {
  width: min(520px, 100%);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-top: 10px;
}

.fact-box {
  padding: 20px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(8px);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.fact-box b {
  font-size: clamp(30px, 5vw, 44px);
  font-weight: 800;
  color: var(--story-acc);
  font-variant-numeric: tabular-nums;
}

.fact-box span {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: rgba(255, 255, 255, 0.72);
}

.story-foot {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.62);
  position: relative;
  z-index: 3;
}

@keyframes float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-10px); }
}

@keyframes riseBar {
  from { transform: scaleY(0); transform-origin: bottom; }
  to { transform: scaleY(1); transform-origin: bottom; }
}

@keyframes popUp {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

.story-fade-enter-active,
.story-fade-leave-active {
  transition: opacity 0.3s ease;
}

.story-fade-enter-from,
.story-fade-leave-to {
  opacity: 0;
}

.slide-pop-enter-active,
.slide-pop-leave-active {
  transition: opacity 0.28s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.slide-pop-enter-from {
  opacity: 0;
  transform: translateY(16px) scale(0.98);
}

.slide-pop-leave-to {
  opacity: 0;
  transform: translateY(-12px) scale(0.98);
}

@media (max-width: 640px) {
  .ab-row {
    grid-template-columns: 98px minmax(0, 1fr) 40px;
  }
  .story-foot span:last-child {
    display: none;
  }
}
</style>
