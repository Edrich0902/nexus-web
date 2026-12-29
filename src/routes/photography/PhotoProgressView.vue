<script setup lang="ts">
import { computed, onMounted, ref, type Component } from 'vue'
import { RouterLink } from 'vue-router'
import {
  Activity, Aperture, ArrowUpRight, Award, Bookmark, Brain, Calendar, Camera, CheckCircle2,
  Circle, Compass, Contrast, Crown, Diamond, Droplet, Eye, Film, Flag, Flame, FlaskConical,
  Focus, Folder, Folders, Frame, Gem, GraduationCap, Grid3x3, Image as ImageIcon, Infinity as InfinityIcon,
  Landmark, Layers, Library, Maximize2, Medal, MessageSquare, Moon, Mountain, Palette, PenLine,
  Rainbow, RefreshCw, Repeat, Rocket, ScanEye, ShieldCheck, SlidersHorizontal, Sparkles, Star,
  Sun, Sunrise, SwatchBook, Tag, Tags, Target, Telescope, TrendingUp, Trophy, Wand2, Zap,
} from 'lucide-vue-next'
import PhotoBadgeEmblem from './PhotoBadgeEmblem.vue'
import {
  fetchPhotoStats,
  fetchPhotos,
  generatePhotoChallenge,
  skipPhotoChallenge,
  submitPhotoChallenge,
  type PhotoAchievement,
  type PhotoChallenge,
  type PhotoRecord,
  type PhotoStats,
} from '@services/photography/photography.service'

const stats = ref<PhotoStats | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const tab = ref<'overview' | 'skills' | 'achievements' | 'lab'>('overview')

// Challenge state
const challengeBusy = ref(false)
const showTagModal = ref(false)
const galleryPhotos = ref<PhotoRecord[]>([])
const loadingGallery = ref(false)
const submittingPhotoId = ref<number | null>(null)

// Achievements filter
const achCategory = ref('All')
const achCategories = ['All', 'Volume', 'Collections', 'Darkroom', 'AI Coach', 'Score', 'Craft', 'Challenges']

const BADGE_ICONS: Record<string, Component> = {
  camera: Camera, image: ImageIcon, grid: Grid3x3, film: Film, aperture: Aperture, layers: Layers, crown: Crown, gem: Gem,
  folder: Folder, folders: Folders, library: Library, landmark: Landmark, tag: Tag, tags: Tags, star: Star, sparkles: Sparkles,
  sliders: SlidersHorizontal, contrast: Contrast, palette: Palette, bookmark: Bookmark, wand: Wand2, flask: FlaskConical, swatch: SwatchBook, pen: PenLine,
  message: MessageSquare, eye: Eye, graduation: GraduationCap, scan: ScanEye, brain: Brain, infinity: InfinityIcon, frame: Frame, sun: Sun, rainbow: Rainbow,
  flame: Flame, check: CheckCircle2, target: Target, award: Award, medal: Medal, trophy: Trophy, diamond: Diamond, trending: TrendingUp, shield: ShieldCheck,
  circle: Circle, focus: Focus, maximize: Maximize2, mountain: Mountain, droplet: Droplet, sunrise: Sunrise, moon: Moon, zap: Zap, compass: Compass, telescope: Telescope,
  flag: Flag, calendar: Calendar, repeat: Repeat, rocket: Rocket, bolt: Zap, refresh: RefreshCw, activity: Activity, arrow_up: ArrowUpRight,
}
function badgeIcon(name?: string): Component {
  return (name && BADGE_ICONS[name]) || Award
}

const filteredAchievements = computed<PhotoAchievement[]>(() => {
  const all = stats.value?.achievements ?? []
  const list = achCategory.value === 'All' ? all : all.filter((a) => a.category === achCategory.value)
  return [...list].sort((a, b) => Number(b.unlocked) - Number(a.unlocked))
})

const achPct = computed(() => {
  const total = stats.value?.total_count ?? 0
  const unlocked = stats.value?.unlocked_count ?? 0
  return total > 0 ? Math.round((unlocked / total) * 100) : 0
})

// Chart
const chartW = 680
const chartH = 180
const padX = 16
const padY = 18

const points = computed(() => {
  const pts = stats.value?.score_history ?? []
  if (pts.length < 2) return []
  const innerW = chartW - padX * 2
  const innerH = chartH - padY * 2
  return pts.map((p, i) => ({
    ...p,
    x: padX + (i / (pts.length - 1)) * innerW,
    y: padY + innerH - ((Math.max(1, Math.min(10, p.score)) - 1) / 9) * innerH,
  }))
})

const trendPath = computed(() =>
  points.value.length < 2
    ? ''
    : points.value.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
)

const trendArea = computed(() => {
  if (points.value.length < 2) return ''
  const first = points.value[0]
  const last = points.value[points.value.length - 1]
  const baseY = chartH - padY
  return `${trendPath.value} L${last.x.toFixed(1)},${baseY} L${first.x.toFixed(1)},${baseY} Z`
})

const bestScore = computed(() => {
  const pts = stats.value?.score_history ?? []
  return pts.length ? Math.max(...pts.map((p) => p.score)) : null
})

const latestScore = computed(() => {
  const pts = stats.value?.score_history ?? []
  return pts.length ? pts[pts.length - 1].score : null
})

const recentHistory = computed(() => [...(stats.value?.score_history ?? [])].reverse())

const activeChallenge = computed<PhotoChallenge | null>(() => stats.value?.active_challenge ?? null)
const challengeDaysLeft = computed(() => {
  if (!activeChallenge.value) return null
  const ms = new Date(activeChallenge.value.ends_at).getTime() - Date.now()
  return Math.max(0, Math.ceil(ms / 86_400_000))
})

const gearSections = computed(() => {
  const g = stats.value?.gear_insights
  if (!g) return []
  return [
    { key: 'lens', title: 'BY LENS', rows: g.by_lens },
    { key: 'focal', title: 'BY FOCAL LENGTH', rows: g.by_focal_length },
    { key: 'aperture', title: 'BY APERTURE', rows: g.by_aperture },
    { key: 'iso', title: 'BY ISO RANGE', rows: g.by_iso },
  ].filter((s) => s.rows.length > 0)
})

const weakestSkillKey = computed(() => {
  const list = (stats.value?.skill_breakdown ?? []).filter((s) => s.avg !== null)
  if (!list.length) return null
  return [...list].sort((a, b) => (a.avg ?? 99) - (b.avg ?? 99))[0].key
})

// Exposure Lab
const APERTURES = [1.4, 1.8, 2.0, 2.8, 4.0, 5.6, 8.0, 11, 16, 22]
const SHUTTERS = [
  { label: '1/4000s', val: 1 / 4000 },
  { label: '1/2000s', val: 1 / 2000 },
  { label: '1/1000s', val: 1 / 1000 },
  { label: '1/500s', val: 1 / 500 },
  { label: '1/250s', val: 1 / 250 },
  { label: '1/125s', val: 1 / 125 },
  { label: '1/60s', val: 1 / 60 },
  { label: '1/30s', val: 1 / 30 },
  { label: '1/15s', val: 1 / 15 },
  { label: '1/4s', val: 0.25 },
  { label: '1"', val: 1 },
]
const ISOS = [100, 200, 400, 800, 1600, 3200, 6400]

const apIdx = ref(3) // f/2.8
const shIdx = ref(4) // 1/250s
const isoIdx = ref(1) // ISO 200

const labEv = computed(() => {
  // Baseline f/2.8, 1/250s, ISO 200 = 0 EV (bright daylight reference)
  const apStops = Math.log2((2.8 * 2.8) / (APERTURES[apIdx.value] * APERTURES[apIdx.value]))
  const shStops = Math.log2(SHUTTERS[shIdx.value].val / (1 / 250))
  const isoStops = Math.log2(ISOS[isoIdx.value] / 200)
  return Number((apStops + shStops + isoStops).toFixed(1))
})

const labEvPct = computed(() => Math.max(0, Math.min(100, ((labEv.value + 4) / 8) * 100)))
const dofNote = computed(() => {
  const f = APERTURES[apIdx.value]
  if (f <= 2.0) return 'Razor-thin background blur — great for portraits & subject isolation.'
  if (f <= 4.0) return 'Soft background separation with reliable sharpness on subject.'
  if (f <= 8.0) return 'Balanced sharpness across foreground and mid-ground.'
  return 'Deep focus front to back — ideal for landscapes and architecture.'
})
const motionNote = computed(() => {
  const t = SHUTTERS[shIdx.value].val
  if (t <= 1 / 1000) return 'Freezes fast sports, birds, and splashing water.'
  if (t <= 1 / 125) return 'Crisp handheld shots and everyday movement.'
  if (t <= 1 / 30) return 'Hold steady — moving subjects begin to blur.'
  return 'Tripod recommended — creates smooth light trails and silky water.'
})
const isoNote = computed(() => {
  const iso = ISOS[isoIdx.value]
  if (iso <= 200) return 'Cleanest signal, richest shadows, zero visible grain.'
  if (iso <= 800) return 'Great indoor balance with very subtle texture.'
  if (iso <= 1600) return 'Noticeable grain in dark areas — helpful at dusk.'
  return 'Heavy grain, maximum light sensitivity for night scenes.'
})

function formatDate(raw: string | null | undefined): string {
  if (!raw) return '—'
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    stats.value = await fetchPhotoStats()
  } catch {
    error.value = 'Could not load photography progress.'
  } finally {
    loading.value = false
  }
}

async function handleGenerateChallenge(): Promise<void> {
  if (challengeBusy.value) return
  challengeBusy.value = true
  error.value = null
  try {
    const ch = await generatePhotoChallenge()
    if (stats.value) stats.value.active_challenge = ch
  } catch {
    error.value = 'Could not generate a new challenge right now.'
  } finally {
    challengeBusy.value = false
  }
}

async function handleSkipChallenge(): Promise<void> {
  const ch = activeChallenge.value
  if (!ch || challengeBusy.value) return
  challengeBusy.value = true
  error.value = null
  try {
    await skipPhotoChallenge(ch.id)
    if (stats.value) stats.value.active_challenge = null
  } catch {
    error.value = 'Could not skip challenge.'
  } finally {
    challengeBusy.value = false
  }
}

async function openTagModal(): Promise<void> {
  showTagModal.value = true
  if (galleryPhotos.value.length) return
  loadingGallery.value = true
  try {
    const res = await fetchPhotos({ sort: 'newest' })
    galleryPhotos.value = res.data
  } catch {
    error.value = 'Could not load photos.'
  } finally {
    loadingGallery.value = false
  }
}

async function submitChallengePhoto(photoId: number): Promise<void> {
  const ch = activeChallenge.value
  if (!ch || submittingPhotoId.value !== null) return
  submittingPhotoId.value = photoId
  error.value = null
  try {
    const updated = await submitPhotoChallenge(ch.id, photoId)
    showTagModal.value = false
    await load()
    if (updated.feedback && stats.value) {
      lastVerdict.value = updated
    }
  } catch {
    error.value = 'Could not evaluate challenge submission.'
  } finally {
    submittingPhotoId.value = null
  }
}

const lastVerdict = ref<PhotoChallenge | null>(null)

onMounted(() => void load())
</script>

<template>
  <div class="prog-page">
    <header class="page-head">
      <div>
        <RouterLink to="/photography" class="back-link">← Photography</RouterLink>
        <span class="eyebrow">LEARNING HUB</span>
        <h1>Progress</h1>
        <p class="sub">Challenges, skill breakdown, gear insights, achievements &amp; exposure lab.</p>
      </div>
    </header>

    <nav class="tabs" role="tablist">
      <button type="button" role="tab" :class="{ active: tab === 'overview' }" @click="tab = 'overview'">Overview</button>
      <button type="button" role="tab" :class="{ active: tab === 'skills' }" @click="tab = 'skills'">Skills &amp; Gear</button>
      <button type="button" role="tab" :class="{ active: tab === 'achievements' }" @click="tab = 'achievements'">
        Badges <span v-if="stats" class="tab-count mono">{{ stats.unlocked_count ?? 0 }}/{{ stats.total_count ?? 60 }}</span>
      </button>
      <button type="button" role="tab" :class="{ active: tab === 'lab' }" @click="tab = 'lab'">Exposure Lab</button>
    </nav>

    <div v-if="error" class="err-banner">{{ error }}</div>

    <div v-if="loading" class="skel-stack">
      <div class="skel-bar" />
      <div class="skel-chart" />
      <div class="skel-bar tall" />
    </div>

    <template v-else-if="stats">
      <!-- OVERVIEW TAB -->
      <template v-if="tab === 'overview'">
        <section class="stats-strip">
          <div class="stat-cell"><small>PHOTOS</small><strong class="mono">{{ stats.total }}</strong></div>
          <div class="stat-cell"><small>ANALYZED</small><strong class="mono">{{ stats.analyzed }}</strong></div>
          <div class="stat-cell"><small>AVG SCORE</small><strong class="mono acc">{{ stats.avg_score != null ? `${stats.avg_score}/10` : '—' }}</strong></div>
          <div class="stat-cell"><small>BEST</small><strong class="mono">{{ bestScore != null ? `${bestScore}/10` : '—' }}</strong></div>
          <div class="stat-cell"><small>LATEST</small><strong class="mono">{{ latestScore != null ? `${latestScore}/10` : '—' }}</strong></div>
          <div class="stat-cell"><small>BADGES</small><strong class="mono acc">{{ stats.unlocked_count ?? 0 }}/{{ stats.total_count ?? 60 }}</strong></div>
        </section>

        <!-- Shoot Challenge -->
        <section class="section-block">
          <div class="section-head">
            <span class="eyebrow">WEEKLY SHOOT CHALLENGE</span>
            <span v-if="activeChallenge && challengeDaysLeft !== null" class="meta mono">{{ challengeDaysLeft }}d left · {{ activeChallenge.focus_area }}</span>
          </div>

          <div v-if="lastVerdict" class="verdict-bar">
            <strong>{{ lastVerdict.goal_met ? '✓ Challenge complete!' : 'Submission reviewed' }}</strong>
            <p>{{ lastVerdict.feedback }}</p>
            <button type="button" class="text-btn" @click="lastVerdict = null">Dismiss</button>
          </div>

          <div v-if="activeChallenge" class="challenge-body">
            <h3>{{ activeChallenge.title }}</h3>
            <p class="challenge-prompt">{{ activeChallenge.prompt }}</p>
            <div v-if="activeChallenge.target_settings" class="target-pills">
              <span v-if="activeChallenge.target_settings.aperture" class="pill mono">{{ activeChallenge.target_settings.aperture }}</span>
              <span v-if="activeChallenge.target_settings.shutter_speed" class="pill mono">{{ activeChallenge.target_settings.shutter_speed }}</span>
              <span v-if="activeChallenge.target_settings.iso" class="pill mono">{{ activeChallenge.target_settings.iso }}</span>
            </div>
            <div class="btn-row">
              <button type="button" class="btn-primary" @click="openTagModal">Tag photo to complete</button>
              <button type="button" class="btn-ghost" :disabled="challengeBusy" @click="handleGenerateChallenge">
                {{ challengeBusy ? 'Generating…' : 'New challenge' }}
              </button>
              <button type="button" class="text-btn" :disabled="challengeBusy" @click="handleSkipChallenge">Skip</button>
            </div>
          </div>
          <div v-else class="challenge-empty">
            <p class="muted-note">No active challenge. Generate 1 focused mission tailored to your weakest skill.</p>
            <button type="button" class="btn-primary" :disabled="challengeBusy" @click="handleGenerateChallenge">
              {{ challengeBusy ? 'Generating…' : 'Generate weekly challenge' }}
            </button>
          </div>
        </section>

        <!-- Growth Compare -->
        <section v-if="stats.growth_compare?.earliest && stats.growth_compare?.best && stats.growth_compare.earliest.id !== stats.growth_compare.best.id" class="section-block">
          <div class="section-head">
            <span class="eyebrow">GROWTH COMPARE</span>
            <span v-if="stats.growth_compare.delta !== null" class="meta mono acc">
              {{ stats.growth_compare.delta >= 0 ? `+${stats.growth_compare.delta}` : stats.growth_compare.delta }} pts
            </span>
          </div>
          <div class="compare-grid">
            <RouterLink :to="`/photography/${stats.growth_compare.earliest.id}`" class="compare-tile">
              <img :src="stats.growth_compare.earliest.thumb_url || stats.growth_compare.earliest.url" alt="" />
              <div class="compare-meta">
                <span class="eyebrow">FIRST SCORED</span>
                <strong>{{ stats.growth_compare.earliest.title || 'Untitled' }}</strong>
                <span class="mono">{{ stats.growth_compare.earliest.score }}/10</span>
              </div>
            </RouterLink>
            <RouterLink :to="`/photography/${stats.growth_compare.best.id}`" class="compare-tile">
              <img :src="stats.growth_compare.best.thumb_url || stats.growth_compare.best.url" alt="" />
              <div class="compare-meta">
                <span class="eyebrow">PERSONAL BEST</span>
                <strong>{{ stats.growth_compare.best.title || 'Untitled' }}</strong>
                <span class="mono acc">{{ stats.growth_compare.best.score }}/10</span>
              </div>
            </RouterLink>
          </div>
        </section>

        <!-- Score Trend -->
        <section class="section-block">
          <div class="section-head">
            <span class="eyebrow">SCORE TREND</span>
            <span class="meta mono">{{ stats.score_history.length }} {{ stats.score_history.length === 1 ? 'critique' : 'critiques' }}</span>
          </div>
          <div v-if="points.length >= 2" class="chart-wrap">
            <svg :viewBox="`0 0 ${chartW} ${chartH}`" preserveAspectRatio="xMidYMid meet" class="trend-svg">
              <line :x1="padX" :x2="chartW - padX" :y1="padY" :y2="padY" class="grid-line" />
              <line :x1="padX" :x2="chartW - padX" :y1="chartH / 2" :y2="chartH / 2" class="grid-line" />
              <line :x1="padX" :x2="chartW - padX" :y1="chartH - padY" :y2="chartH - padY" class="grid-line" />
              <text :x="padX" :y="padY - 5" class="axis-label">10</text>
              <text :x="padX" :y="chartH / 2 - 5" class="axis-label">5.5</text>
              <text :x="padX" :y="chartH - padY + 13" class="axis-label">1</text>
              <path :d="trendArea" class="trend-area" />
              <path :d="trendPath" class="trend-line" />
              <circle v-for="pt in points" :key="pt.id" :cx="pt.x" :cy="pt.y" r="3.5" class="trend-dot">
                <title>{{ pt.title || 'Untitled' }} · {{ pt.score }}/10</title>
              </circle>
            </svg>
          </div>
          <p v-else class="muted-note">Analyze at least two photos with the AI coach to plot your score trend.</p>
        </section>

        <div class="detail-grid">
          <section class="section-block">
            <span class="eyebrow">RECURRING FOCUS AREAS</span>
            <ul v-if="stats.top_improvements.length" class="flat-list">
              <li v-for="item in stats.top_improvements" :key="item.tip" class="flat-row">
                <span class="row-main">{{ item.tip }}</span>
                <span class="row-count mono">×{{ item.count }}</span>
              </li>
            </ul>
            <p v-else class="muted-note">No recurring coach tips yet.</p>
          </section>

          <section class="section-block">
            <span class="eyebrow">SCORED SHOTS</span>
            <ul v-if="recentHistory.length" class="flat-list">
              <li v-for="entry in recentHistory" :key="entry.id">
                <RouterLink :to="`/photography/${entry.id}`" class="flat-row link-row">
                  <div class="row-copy">
                    <span class="row-main">{{ entry.title || 'Untitled' }}</span>
                    <small class="row-sub mono">{{ formatDate(entry.date) }}</small>
                  </div>
                  <span class="row-score mono">{{ entry.score }}/10</span>
                </RouterLink>
              </li>
            </ul>
            <p v-else class="muted-note">No analyzed photos yet.</p>
          </section>
        </div>
      </template>

      <!-- SKILLS & GEAR TAB -->
      <template v-else-if="tab === 'skills'">
        <section class="section-block">
          <span class="eyebrow">SKILL BREAKDOWN</span>
          <div class="skill-bars">
            <div v-for="sk in (stats.skill_breakdown ?? [])" :key="sk.key" class="skill-row">
              <div class="skill-meta">
                <span>
                  {{ sk.label }}
                  <em v-if="sk.key === weakestSkillKey" class="focus-tag">FOCUS</em>
                </span>
                <strong class="mono">{{ sk.avg != null ? `${sk.avg}/10` : '—' }}</strong>
              </div>
              <div class="bar-track">
                <div class="bar-fill" :class="{ weak: sk.key === weakestSkillKey }" :style="{ width: `${sk.avg != null ? (sk.avg / 10) * 100 : 0}%` }" />
              </div>
            </div>
          </div>
          <p v-if="!(stats.skill_breakdown ?? []).some((s) => s.avg !== null)" class="muted-note">
            Re-analyze a photo in the Coach tab to start tracking your 5 craft scores.
          </p>
        </section>

        <div v-if="gearSections.length" class="detail-grid">
          <section v-for="sec in gearSections" :key="sec.key" class="section-block">
            <span class="eyebrow">{{ sec.title }}</span>
            <ul class="flat-list">
              <li v-for="(row, idx) in sec.rows" :key="row.label" class="flat-row">
                <div class="row-copy">
                  <span class="row-main">{{ row.label }} <em v-if="idx === 0 && sec.rows.length > 1" class="focus-tag">BEST</em></span>
                  <small class="row-sub mono">{{ row.count }} {{ row.count === 1 ? 'shot' : 'shots' }}</small>
                </div>
                <span class="row-score mono">{{ row.avg_score }}/10</span>
              </li>
            </ul>
          </section>
        </div>
        <p v-else class="muted-note">Upload and analyze photos with EXIF metadata to unlock Gear Insights.</p>
      </template>

      <!-- BADGES TAB -->
      <template v-else-if="tab === 'achievements'">
        <section class="section-block">
          <div class="section-head">
            <span class="eyebrow">BADGE PROGRESS</span>
            <span class="meta mono acc">{{ stats.unlocked_count ?? 0 }} / {{ stats.total_count ?? 60 }} ({{ achPct }}%)</span>
          </div>
          <div class="bar-track tall"><div class="bar-fill" :style="{ width: `${achPct}%` }" /></div>
        </section>

        <div class="chips">
          <button
            v-for="cat in achCategories"
            :key="cat"
            type="button"
            class="chip"
            :class="{ active: achCategory === cat }"
            @click="achCategory = cat"
          >{{ cat }}</button>
        </div>

        <div class="ach-grid">
          <div
            v-for="a in filteredAchievements"
            :key="a.key"
            class="ach-row"
            :class="{ unlocked: a.unlocked }"
          >
            <PhotoBadgeEmblem
              :category="a.category"
              :tier="a.tier"
              :unlocked="a.unlocked"
              :icon="badgeIcon(a.icon)"
              :size="48"
            />
            <div class="ach-body">
              <div class="ach-top">
                <strong>{{ a.title }}</strong>
                <span class="mono ach-prog">{{ a.unlocked ? '✓' : `${a.progress}/${a.target}` }}</span>
              </div>
              <small>{{ a.description }}</small>
              <div class="bar-track thin">
                <div class="bar-fill" :class="a.tier" :style="{ width: `${(a.progress / a.target) * 100}%` }" />
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- EXPOSURE LAB TAB -->
      <template v-else-if="tab === 'lab'">
        <section class="section-block lab-block">
          <div class="section-head">
            <span class="eyebrow">EXPOSURE BALANCE (EV)</span>
            <strong class="mono ev-readout" :class="{ acc: Math.abs(labEv) <= 0.5 }">
              {{ labEv > 0 ? `+${labEv}` : labEv }} EV
            </strong>
          </div>
          <div class="ev-meter">
            <div class="ev-center" />
            <div class="ev-marker" :style="{ left: `${labEvPct}%` }" />
          </div>
          <div class="ev-labels mono"><span>-4 dark</span><span>0 balanced</span><span>+4 bright</span></div>

          <div class="lab-sliders">
            <label class="lab-row">
              <div class="skill-meta"><span>Aperture</span><strong class="mono">f/{{ APERTURES[apIdx] }}</strong></div>
              <input v-model.number="apIdx" type="range" min="0" :max="APERTURES.length - 1" step="1" />
              <small>{{ dofNote }}</small>
            </label>
            <label class="lab-row">
              <div class="skill-meta"><span>Shutter Speed</span><strong class="mono">{{ SHUTTERS[shIdx].label }}</strong></div>
              <input v-model.number="shIdx" type="range" min="0" :max="SHUTTERS.length - 1" step="1" />
              <small>{{ motionNote }}</small>
            </label>
            <label class="lab-row">
              <div class="skill-meta"><span>ISO</span><strong class="mono">ISO {{ ISOS[isoIdx] }}</strong></div>
              <input v-model.number="isoIdx" type="range" min="0" :max="ISOS.length - 1" step="1" />
              <small>{{ isoNote }}</small>
            </label>
          </div>
        </section>
      </template>
    </template>

    <!-- Tag Photo Modal -->
    <div v-if="showTagModal" class="modal-backdrop" @click.self="showTagModal = false">
      <div class="modal-panel">
        <header class="modal-head">
          <div>
            <span class="eyebrow">SUBMIT CHALLENGE</span>
            <h2>Choose a photo</h2>
          </div>
          <button type="button" class="btn-ghost" @click="showTagModal = false">Close</button>
        </header>
        <p v-if="loadingGallery" class="muted-note">Loading gallery…</p>
        <div v-else class="picker-grid">
          <button
            v-for="p in galleryPhotos"
            :key="p.id"
            type="button"
            class="picker-tile"
            :disabled="submittingPhotoId !== null"
            @click="submitChallengePhoto(p.id)"
          >
            <img :src="p.thumb_url || p.url" :alt="p.title || ''" />
            <span>{{ submittingPhotoId === p.id ? 'Checking…' : (p.title || 'Untitled') }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.prog-page { display: flex; flex-direction: column; gap: 24px; padding-bottom: 64px; max-width: 1080px; }
.page-head { border-bottom: 1px solid var(--line); padding-bottom: 18px; }
.back-link { display: inline-block; margin-bottom: 10px; font-size: 12.5px; color: var(--ink-2); text-decoration: none; }
.back-link:hover { color: var(--acc); }
.eyebrow { display: block; font-family: var(--font-mono); font-size: 10px; font-weight: 800; letter-spacing: 0.14em; color: var(--acc); }
h1 { margin: 4px 0 0; font-family: var(--font-serif); font-size: clamp(36px, 5vw, 50px); font-weight: 400; line-height: 1; }
h2 { margin: 4px 0 0; font-family: var(--font-serif); font-size: 26px; font-weight: 400; }
h3 { margin: 0; font-family: var(--font-serif); font-size: 26px; font-weight: 400; }
.sub { margin: 6px 0 0; font-size: 13.5px; color: var(--ink-2); }

.tabs { display: flex; gap: 8px; flex-wrap: wrap; border-bottom: 1px solid var(--line); padding-bottom: 14px; }
.tabs button { border: 1px solid var(--line); background: transparent; color: var(--ink-2); border-radius: 999px; padding: 7px 16px; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.tabs button.active { border-color: var(--acc); color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); }
.tab-count { font-size: 10.5px; opacity: 0.8; }

.err-banner { padding: 10px 14px; border: 1px solid #ef4444; border-radius: 10px; color: #fca5a5; font-size: 13px; }
.skel-stack { display: flex; flex-direction: column; gap: 18px; }
.skel-bar { height: 72px; border-radius: 14px; background: var(--tint); animation: pulse 1.2s ease-in-out infinite alternate; }
.skel-bar.tall { height: 180px; }
.skel-chart { height: 210px; border-radius: 14px; background: var(--tint); animation: pulse 1.2s ease-in-out infinite alternate; }
@keyframes pulse { from { opacity: 0.35; } to { opacity: 0.8; } }

.stats-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 20px; padding: 4px 0 22px; border-bottom: 1px solid var(--line); }
.stat-cell { display: flex; flex-direction: column; gap: 4px; }
.stat-cell small { font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.12em; color: var(--ink-3); }
.stat-cell strong { font-size: 25px; font-weight: 600; color: var(--ink); line-height: 1.1; }
.acc { color: var(--acc) !important; }

.section-block { display: flex; flex-direction: column; gap: 12px; padding-bottom: 22px; border-bottom: 1px solid var(--line); }
.section-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.meta { font-size: 11px; color: var(--ink-3); }

.challenge-body { display: flex; flex-direction: column; gap: 10px; }
.challenge-prompt { margin: 0; font-size: 14px; color: var(--ink-2); line-height: 1.5; max-width: 68ch; }
.challenge-empty { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
.target-pills { display: flex; gap: 8px; flex-wrap: wrap; }
.pill { padding: 4px 10px; border-radius: 999px; border: 1px solid var(--line-strong); font-size: 11px; color: var(--ink); }
.btn-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.btn-primary, .btn-ghost { border-radius: 999px; padding: 8px 16px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
.btn-primary { border: 0; background: var(--acc); color: #06211e; }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-ghost { border: 1px solid var(--line-strong); background: transparent; color: var(--ink); }
.text-btn { background: none; border: 0; color: var(--ink-3); font-size: 12.5px; cursor: pointer; }
.text-btn:hover { color: var(--acc); }
.verdict-bar { padding: 12px 14px; border-left: 3px solid var(--acc); background: color-mix(in srgb, var(--acc) 10%, transparent); border-radius: 8px; }
.verdict-bar p { margin: 4px 0 6px; font-size: 13px; color: var(--ink-2); }

.compare-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
.compare-tile { display: flex; gap: 14px; align-items: center; text-decoration: none; color: inherit; padding: 10px 0; }
.compare-tile img { width: 84px; height: 84px; object-fit: cover; border-radius: 12px; flex-shrink: 0; }
.compare-meta { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.compare-meta strong { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.chart-wrap { padding: 8px 0; }
.trend-svg { display: block; width: 100%; height: auto; max-height: 220px; }
.grid-line { stroke: var(--line); stroke-dasharray: 3 4; stroke-width: 1; }
.axis-label { fill: var(--ink-3); font-family: var(--font-mono); font-size: 10px; }
.trend-area { fill: color-mix(in srgb, var(--acc) 12%, transparent); }
.trend-line { fill: none; stroke: var(--acc); stroke-width: 2.25; stroke-linecap: round; stroke-linejoin: round; }
.trend-dot { fill: var(--acc); }

.detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 28px; }
.flat-list { margin: 0; padding: 0; list-style: none; }
.flat-row { display: flex; justify-content: space-between; align-items: center; gap: 14px; padding: 11px 0; border-bottom: 1px solid var(--line); }
.flat-list > li:last-child,
.flat-list > li:last-child .flat-row { border-bottom: 0; }
.detail-grid .section-block { padding-bottom: 4px; }
.link-row { text-decoration: none; color: inherit; }
.link-row:hover .row-main { color: var(--acc); }
.row-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.row-main { font-size: 13.5px; color: var(--ink); line-height: 1.4; }
.row-sub { font-size: 10.5px; color: var(--ink-3); }
.row-count, .row-score { font-size: 12px; color: var(--acc); flex-shrink: 0; font-weight: 600; }

.skill-bars { display: flex; flex-direction: column; gap: 14px; max-width: 680px; }
.skill-row { display: flex; flex-direction: column; gap: 6px; }
.skill-meta { display: flex; justify-content: space-between; align-items: center; font-size: 13.5px; }
.focus-tag { font-style: normal; font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.1em; color: var(--acc); border: 1px solid color-mix(in srgb, var(--acc) 45%, transparent); padding: 1px 6px; border-radius: 999px; margin-left: 6px; }
.bar-track { height: 6px; border-radius: 999px; background: var(--tint); overflow: hidden; }
.bar-track.tall { height: 8px; }
.bar-track.thin { height: 4px; }
.bar-fill { height: 100%; background: var(--acc); border-radius: 999px; transition: width 0.3s ease; }
.bar-fill.weak { background: #f59e0b; }
.bar-fill.bronze { background: #cd7f32; }
.bar-fill.silver { background: #cbd5e1; }
.bar-fill.gold { background: #facc15; }
.bar-fill.platinum { background: var(--acc); }

.chips { display: flex; gap: 8px; flex-wrap: wrap; }
.chip { border: 1px solid var(--line); background: transparent; color: var(--ink-2); border-radius: 999px; padding: 5px 13px; font-size: 12px; font-weight: 600; cursor: pointer; }
.chip.active { border-color: var(--acc); color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); }

.ach-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 0 28px; }
.ach-row { display: flex; gap: 13px; align-items: center; padding: 13px 0; border-bottom: 1px solid var(--line); opacity: 0.58; }
.ach-row.unlocked { opacity: 1; }
.badge-medallion {
  width: 40px;
  height: 40px;
  border-radius: 999px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1.5px solid var(--line-strong);
  background: var(--tint);
  color: var(--ink-3);
}
.badge-medallion.unlocked.bronze { border-color: #cd7f32; color: #e2a261; background: rgba(205, 127, 50, 0.14); }
.badge-medallion.unlocked.silver { border-color: #cbd5e1; color: #e2e8f0; background: rgba(203, 213, 225, 0.14); }
.badge-medallion.unlocked.gold { border-color: #facc15; color: #fde047; background: rgba(250, 204, 21, 0.14); }
.badge-medallion.unlocked.platinum { border-color: var(--acc); color: var(--acc); background: color-mix(in srgb, var(--acc) 16%, transparent); box-shadow: 0 0 14px color-mix(in srgb, var(--acc) 35%, transparent); }
.ach-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.ach-top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
.ach-top strong { font-size: 13.5px; color: var(--ink); }
.ach-prog { font-size: 11px; color: var(--ink-3); }
.ach-row.unlocked .ach-prog { color: var(--acc); }
.ach-body small { font-size: 12px; color: var(--ink-3); }

.lab-block { max-width: 680px; border-bottom: 0; }
.ev-readout { font-size: 20px; }
.ev-meter { position: relative; height: 8px; border-radius: 999px; background: linear-gradient(90deg, #0b1220 0%, #334155 50%, #e2e8f0 100%); margin-top: 6px; }
.ev-center { position: absolute; left: 50%; top: -4px; bottom: -4px; width: 2px; background: var(--acc); transform: translateX(-50%); }
.ev-marker { position: absolute; top: -5px; width: 18px; height: 18px; border-radius: 999px; background: var(--acc); border: 2px solid #06211e; transform: translateX(-50%); transition: left 0.15s ease; }
.ev-labels { display: flex; justify-content: space-between; font-size: 10px; color: var(--ink-3); }
.lab-sliders { display: flex; flex-direction: column; gap: 20px; margin-top: 12px; }
.lab-row { display: flex; flex-direction: column; gap: 6px; }
.lab-row input[type='range'] { width: 100%; accent-color: var(--acc); }
.lab-row small { font-size: 12.5px; color: var(--ink-2); }

.modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.68); backdrop-filter: blur(6px); display: grid; place-items: center; z-index: 60; padding: 20px; }
.modal-panel { width: min(640px, 100%); max-height: 82vh; overflow-y: auto; background: var(--bg-2, #0d1d1c); border: 1px solid var(--line-strong); border-radius: 20px; padding: 22px; display: flex; flex-direction: column; gap: 16px; }
.modal-head { display: flex; justify-content: space-between; align-items: flex-start; }
.picker-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 10px; }
.picker-tile { border: 1px solid var(--line); background: var(--tint); border-radius: 12px; padding: 0; overflow: hidden; cursor: pointer; display: flex; flex-direction: column; text-align: left; color: var(--ink); }
.picker-tile img { width: 100%; height: 100px; object-fit: cover; }
.picker-tile span { padding: 6px 8px; font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.muted-note { margin: 0; font-size: 13px; color: var(--ink-3); }
.mono { font-family: var(--font-mono); }
</style>
