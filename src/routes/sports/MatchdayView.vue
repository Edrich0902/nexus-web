<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import NxEmptyState from '@design/components/NxEmptyState.vue'
import { fetchMatchdayEventStats, fetchMatchdayOverview } from '@services/sports/matchday.service'
import type { MatchdayEvent, MatchdayEventStats } from '@/types/sports/matchday'

const router = useRouter()

function openEvent(id: number): void {
  void router.push(`/sports/events/${id}`)
}

function openLeague(id: number | null | undefined, ev?: Event): void {
  if (!id) return
  ev?.stopPropagation()
  void router.push(`/sports/leagues/${id}`)
}

function openTeam(name: string | null | undefined, ev?: Event): void {
  if (!name?.trim()) return
  ev?.stopPropagation()
  void router.push(`/sports/teams/${encodeURIComponent(name)}`)
}

type FocusTab = 'stats' | 'timeline' | 'lineups' | 'table' | 'info'
type FocusLayout = 'rail' | 'strip'

const live = ref<MatchdayEvent[]>([])
const upcoming = ref<MatchdayEvent[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const focusedId = ref<number | null>(null)
const activeTab = ref<FocusTab>('stats')
const layout = ref<FocusLayout>('rail')
const nowMs = ref(Date.now())
const scoreFlash = ref<Record<number, boolean>>({})

const stats = ref<MatchdayEventStats | null>(null)
const statsLoading = ref(false)
const colorCache = new Map<string, string>()
const homeColor = ref('#4fc3b4')
const awayColor = ref('#9fb6b3')

const KNOWN_TEAM_COLORS: [RegExp, string][] = [
  [/australia|wallabies/i, '#f4c542'],
  [/south africa|springboks/i, '#2ea043'],
  [/new zealand|all blacks/i, '#d4dce3'],
  [/ireland/i, '#2fb36d'],
  [/england/i, '#f2f4f7'],
  [/scotland/i, '#3b82f6'],
  [/france/i, '#4f7cff'],
  [/wales/i, '#ef4444'],
  [/argentina/i, '#38bdf8'],
  [/bulls/i, '#38bdf8'],
  [/stormers/i, '#60a5fa'],
  [/sharks/i, '#d1d5db'],
  [/lions/i, '#ef4444'],
  [/hong kong/i, '#e11d48'],
  [/arsenal|liverpool|man united|bayern/i, '#ef4444'],
  [/chelsea|man city/i, '#38bdf8'],
]

function fallbackColorFor(name: string | null, side: 'home' | 'away'): string {
  if (name) {
    for (const [re, hex] of KNOWN_TEAM_COLORS) {
      if (re.test(name)) return hex
    }
  }
  return side === 'home' ? '#4fc3b4' : '#cbd5e1'
}

function sampleBadgeColor(url: string | null, teamName: string | null, side: 'home' | 'away'): Promise<string> {
  const fb = fallbackColorFor(teamName, side)
  if (!url) return Promise.resolve(fb)
  if (colorCache.has(url)) return Promise.resolve(colorCache.get(url)!)

  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const size = 24
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve(fb)
        ctx.drawImage(img, 0, 0, size, size)
        const data = ctx.getImageData(0, 0, size, size).data
        let bestScore = -1
        let bestHex = fb
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]!
          const g = data[i + 1]!
          const b = data[i + 2]!
          const a = data[i + 3]!
          if (a < 180) continue
          const max = Math.max(r, g, b)
          const min = Math.min(r, g, b)
          const sat = max === 0 ? 0 : (max - min) / max
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
          if (lum < 0.16 || lum > 0.92 || sat < 0.25) continue
          const score = sat * (1 - Math.abs(lum - 0.56))
          if (score > bestScore) {
            bestScore = score
            bestHex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`
          }
        }
        colorCache.set(url, bestHex)
        resolve(bestHex)
      } catch {
        resolve(fb)
      }
    }
    img.onerror = () => resolve(fb)
    img.src = url
  })
}

const ringStats = computed(() => (stats.value?.stats ?? []).slice(0, 2))
const barStats = computed(() => (stats.value?.stats ?? []).slice(2))

function isCardKind(kind: string): 'yellow' | 'red' | null {
  if (/^(yc|yellow)/i.test(kind)) return 'yellow'
  if (/^(rc|red)/i.test(kind)) return 'red'
  return null
}

function teamForSide(side: 'home' | 'away' | 'neutral'): string {
  if (!focusedEvent.value) return ''
  if (side === 'home') return focusedEvent.value.home_team ?? 'Home'
  if (side === 'away') return focusedEvent.value.away_team ?? 'Away'
  return ''
}

function ringCircumference(): number {
  return 2 * Math.PI * 48
}

let overviewTimer: ReturnType<typeof setInterval> | null = null
let statsTimer: ReturnType<typeof setInterval> | null = null
let clockTimer: ReturnType<typeof setInterval> | null = null
let overviewReqId = 0

const focusedEvent = computed(() => live.value.find((e) => e.id === focusedId.value) ?? null)
const otherLive = computed(() => live.value.filter((e) => e.id !== focusedId.value))
const nextUp = computed(() => upcoming.value[0] ?? null)
const restUpcoming = computed(() => upcoming.value.slice(1))

function quickTeamColor(name: string | null | undefined, side: 'home' | 'away'): string {
  const n = (name ?? '').toLowerCase()
  if (/ireland|springboks|south africa|celtic|section paloise/.test(n)) return '#2ea043'
  if (/england|arsenal|liverpool|bayern|atlético|barcelona|lille/.test(n)) return '#e5484d'
  if (/scotland|chelsea|man city|brighton|le havre|france/.test(n)) return '#3b82f6'
  if (/portugal|rayo|wales/.test(n)) return '#d94848'
  if (/australia|wallabies|dortmund|stade rochelais/.test(n)) return '#f4c542'
  if (/tottenham|spurs|new zealand|all blacks/.test(n)) return '#9fb6d1'
  return side === 'home' ? '#4fc3b4' : '#7ea6d6'
}

function eventCardStyle(u: MatchdayEvent, i: number): Record<string, string> {
  return {
    '--i': String(i),
    '--hc': quickTeamColor(u.home_team, 'home'),
    '--ac': quickTeamColor(u.away_team, 'away'),
  }
}

function hasTeams(e: MatchdayEvent): boolean {
  return Boolean(e.home_team?.trim() && e.away_team?.trim())
}

function leagueAbbr(name: string | null): string {
  if (!name) return 'SP'
  const clean = name.trim()
  if (/premier league/i.test(clean)) return 'PL'
  if (/champions league/i.test(clean)) return 'UCL'
  if (/la liga/i.test(clean)) return 'LL'
  if (/bundesliga/i.test(clean)) return 'BUN'
  if (/top 14/i.test(clean)) return 'T14'
  if (/six nations/i.test(clean)) return '6N'
  if (/united rugby/i.test(clean)) return 'URC'
  if (/pga/i.test(clean)) return 'PGA'
  if (/european tour|dp world/i.test(clean)) return 'ET'
  const words = clean.split(/\s+/).filter(Boolean)
  if (words.length >= 2) return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase()
  return clean.slice(0, 3).toUpperCase()
}

function eventSubtitle(e: MatchdayEvent): string {
  const parts = [e.venue, e.country].filter((p): p is string => Boolean(p?.trim()))
  return parts.join(' · ') || e.league_name || e.sport_slug
}

const tickerItems = computed(() => {
  const fromLive = live.value.map((e) => ({
    key: `live-${e.id}`,
    isLive: true,
    isTournament: !hasTeams(e),
    id: e.id,
    title: e.name,
    home: e.home_team,
    away: e.away_team,
    homeBadge: e.home_badge_url,
    awayBadge: e.away_badge_url,
    leagueBadge: e.league_badge_url,
    leagueLabel: e.league_name || e.sport_slug,
    mid: formatScore(e),
    badge: e.live_clock || 'LIVE',
  }))
  const fromUp = upcoming.value.slice(0, 6).map((u) => ({
    key: `up-${u.id}`,
    isLive: false,
    isTournament: !hasTeams(u),
    id: u.id,
    title: u.name,
    home: u.home_team,
    away: u.away_team,
    homeBadge: u.home_badge_url,
    awayBadge: u.away_badge_url,
    leagueBadge: u.league_badge_url,
    leagueLabel: u.league_name || u.sport_slug,
    mid: 'vs',
    badge: countdown(u.starts_at),
  }))
  return [...fromLive, ...fromUp]
})

const viewKey = computed(() => {
  if (loading.value) return 'loading'
  if (error.value && !live.value.length && !upcoming.value.length) return 'error'
  if (focusedEvent.value) return 'focus'
  if (live.value.length) return 'grid'
  return 'upcoming'
})

const spotlightStat = computed(() => {
  const list = stats.value?.stats ?? []
  return list.find((s) => /possession/i.test(s.label)) ?? list[0] ?? null
})

function matchProgressPct(e: MatchdayEvent): number {
  const raw = e.live_clock ?? ''
  const m = raw.match(/(\d+)/)
  if (!m) return 50
  const minute = Number(m[1])
  if (/ht|half/i.test(raw)) return 50
  if (/ft|final/i.test(raw)) return 100
  const total = e.sport_slug === 'rugby' ? 80 : 90
  return Math.max(4, Math.min(99, Math.round((minute / total) * 100)))
}

async function loadOverview(): Promise<void> {
  const reqId = ++overviewReqId
  try {
    const prevScores = new Map(live.value.map((e) => [e.id, `${e.home_score}-${e.away_score}`]))
    const data = await fetchMatchdayOverview()
    if (reqId !== overviewReqId) return
    for (const ev of data.live) {
      const old = prevScores.get(ev.id)
      const cur = `${ev.home_score}-${ev.away_score}`
      if (old && old !== cur) {
        scoreFlash.value[ev.id] = true
        setTimeout(() => {
          scoreFlash.value[ev.id] = false
        }, 1400)
      }
    }
    live.value = data.live
    upcoming.value = data.upcoming
    error.value = null
    if (focusedId.value != null && !live.value.some((e) => e.id === focusedId.value)) {
      focusedId.value = null
    }
  } catch {
    if (!live.value.length && !upcoming.value.length) {
      error.value = 'Could not load matchday feed.'
    }
  } finally {
    loading.value = false
  }
}

async function loadStats(id: number): Promise<void> {
  statsLoading.value = true
  try {
    const data = await fetchMatchdayEventStats(id)
    if (focusedId.value === id) stats.value = data
  } catch {
    if (focusedId.value === id) stats.value = null
  } finally {
    if (focusedId.value === id) statsLoading.value = false
  }
}

function stopStatsPolling(): void {
  if (statsTimer) {
    clearInterval(statsTimer)
    statsTimer = null
  }
}

function focusMatch(id: number): void {
  if (focusedId.value === id) return
  focusedId.value = id
  activeTab.value = 'stats'
}

function clearFocus(): void {
  focusedId.value = null
  stats.value = null
  stopStatsPolling()
}

function barPct(home: number | null, away: number | null): number {
  const h = home ?? 0
  const a = away ?? 0
  const total = h + a
  if (total <= 0) return 50
  return Math.max(6, Math.min(94, Math.round((h / total) * 100)))
}

function abbr(name: string | null): string {
  if (!name) return '—'
  return name.slice(0, 3).toUpperCase()
}

function formatScore(e: MatchdayEvent): string {
  if (e.home_score == null || e.away_score == null) return 'vs'
  return `${e.home_score}–${e.away_score}`
}

function formatKickoff(iso: string | null): string {
  if (!iso) return 'TBD'
  return new Date(iso).toLocaleString('en-ZA', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function countdown(iso: string | null): string {
  if (!iso) return 'Scheduled'
  const diff = new Date(iso).getTime() - nowMs.value
  if (diff <= 0) return 'Starting soon'
  const totalMin = Math.floor(diff / 60000)
  const days = Math.floor(totalMin / 1440)
  const hrs = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  if (days > 0) return `In ${days}d ${hrs}h`
  if (hrs > 0) return `In ${hrs}h ${mins}m`
  return `In ${mins}m`
}

watch(focusedEvent, async (ev) => {
  if (!ev) {
    homeColor.value = '#4fc3b4'
    awayColor.value = '#9fb6b3'
    return
  }
  const [hc, ac] = await Promise.all([
    sampleBadgeColor(ev.home_badge_url, ev.home_team, 'home'),
    sampleBadgeColor(ev.away_badge_url, ev.away_team, 'away'),
  ])
  if (focusedEvent.value?.id === ev.id) {
    homeColor.value = hc
    awayColor.value = ac
  }
}, { immediate: true })

watch(focusedId, (id) => {
  stopStatsPolling()
  stats.value = null
  if (id != null) {
    void loadStats(id)
    statsTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && focusedId.value === id) void loadStats(id)
    }, 25000)
  }
})

const baseTitle = typeof document !== 'undefined' ? document.title : 'Matchday · Nexus'

watch(
  [focusedEvent, () => live.value.length],
  ([ev, liveCount]) => {
    if (typeof document === 'undefined') return
    if (ev && ev.home_team && ev.away_team) {
      const h = ev.home_team.slice(0, 3).toUpperCase()
      const a = ev.away_team.slice(0, 3).toUpperCase()
      const score = ev.home_score != null && ev.away_score != null ? `${ev.home_score}–${ev.away_score}` : 'vs'
      const clock = ev.live_clock ? ` · ${ev.live_clock}` : ''
      document.title = `${h} ${score} ${a}${clock} · Nexus`
    } else if (liveCount > 0) {
      document.title = `(${liveCount} LIVE) Matchday · Nexus`
    } else {
      document.title = baseTitle
    }
  },
  { immediate: true, deep: true },
)

onMounted(() => {
  void loadOverview()
  overviewTimer = setInterval(() => {
    if (document.visibilityState === 'visible') void loadOverview()
  }, 30000)
  clockTimer = setInterval(() => {
    nowMs.value = Date.now()
  }, 30000)
})

onBeforeUnmount(() => {
  if (overviewTimer) clearInterval(overviewTimer)
  if (clockTimer) clearInterval(clockTimer)
  stopStatsPolling()
  if (typeof document !== 'undefined') document.title = baseTitle
})
</script>

<template>
  <div class="matchday">
    <Teleport v-if="focusedEvent" to="body">
      <div class="md-aurora" :style="{ '--home-c': homeColor, '--away-c': awayColor }" aria-hidden="true">
        <div class="md-blob left" />
        <div class="md-blob right" />
        <div class="md-wm-split">
          <img v-if="focusedEvent.home_badge_url" :src="focusedEvent.home_badge_url" alt="" class="md-wm-l" />
          <img v-if="focusedEvent.away_badge_url" :src="focusedEvent.away_badge_url" alt="" class="md-wm-r" />
        </div>
      </div>
    </Teleport>

    <!-- Rich Broadcast Ticker Rail with Team Crests & Status Chips -->
    <div v-if="tickerItems.length" class="md-ticker" aria-label="Live ticker">
      <span class="ticker-badge">
        <span class="eq-bars" aria-hidden="true"><i /><i /><i /></span>
        ON AIR
      </span>
      <div class="ticker-viewport">
        <div class="ticker-track">
          <component
            :is="item.isLive ? 'button' : 'div'"
            v-for="(item, i) in tickerItems"
            :key="`a-${item.key}-${i}`"
            :type="item.isLive ? 'button' : undefined"
            class="tk-chip"
            :class="{ live: item.isLive, tourney: item.isTournament }"
            @click="item.isLive && focusMatch(item.id)"
          >
            <span class="tk-status">{{ item.isLive ? 'LIVE' : item.isTournament ? 'EVENT' : 'NEXT' }}</span>
            <template v-if="item.isTournament">
              <img v-if="item.leagueBadge" :src="item.leagueBadge" alt="" class="tk-crest" />
              <span v-else class="tk-fb gold">{{ leagueAbbr(item.leagueLabel) }}</span>
              <strong class="tk-team">{{ item.title }}</strong>
            </template>
            <template v-else>
              <img v-if="item.homeBadge" :src="item.homeBadge" alt="" class="tk-crest" />
              <span v-else class="tk-fb">{{ abbr(item.home) }}</span>
              <strong class="tk-team">{{ item.home }}</strong>
              <span class="tk-mid">{{ item.mid }}</span>
              <strong class="tk-team">{{ item.away }}</strong>
              <img v-if="item.awayBadge" :src="item.awayBadge" alt="" class="tk-crest" />
              <span v-else class="tk-fb">{{ abbr(item.away) }}</span>
            </template>
            <span class="tk-time">{{ item.badge }}</span>
          </component>

          <component
            :is="item.isLive ? 'button' : 'div'"
            v-for="(item, i) in tickerItems"
            :key="`b-${item.key}-${i}`"
            :type="item.isLive ? 'button' : undefined"
            class="tk-chip"
            :class="{ live: item.isLive, tourney: item.isTournament }"
            aria-hidden="true"
            tabindex="-1"
            @click="item.isLive && focusMatch(item.id)"
          >
            <span class="tk-status">{{ item.isLive ? 'LIVE' : item.isTournament ? 'EVENT' : 'NEXT' }}</span>
            <template v-if="item.isTournament">
              <img v-if="item.leagueBadge" :src="item.leagueBadge" alt="" class="tk-crest" />
              <span v-else class="tk-fb gold">{{ leagueAbbr(item.leagueLabel) }}</span>
              <strong class="tk-team">{{ item.title }}</strong>
            </template>
            <template v-else>
              <img v-if="item.homeBadge" :src="item.homeBadge" alt="" class="tk-crest" />
              <span v-else class="tk-fb">{{ abbr(item.home) }}</span>
              <strong class="tk-team">{{ item.home }}</strong>
              <span class="tk-mid">{{ item.mid }}</span>
              <strong class="tk-team">{{ item.away }}</strong>
              <img v-if="item.awayBadge" :src="item.awayBadge" alt="" class="tk-crest" />
              <span v-else class="tk-fb">{{ abbr(item.away) }}</span>
            </template>
            <span class="tk-time">{{ item.badge }}</span>
          </component>
        </div>
      </div>
    </div>

    <header class="md-head">
      <div class="md-head-copy">
        <div class="md-eyebrow">
          <span v-if="live.length" class="live-dot" />
          <span v-if="focusedEvent">Focused · {{ focusedEvent.live_clock || 'LIVE' }}</span>
          <span v-else-if="live.length">Live now · {{ live.length }} {{ live.length === 1 ? 'match' : 'matches' }}</span>
          <span v-else>Next kickoff</span>
        </div>
        <Transition name="md-title-fade" mode="out-in">
          <h1 :key="focusedEvent?.id ?? viewKey" class="md-title">
            <template v-if="focusedEvent">
              {{ focusedEvent.home_team }} <em>vs</em> {{ focusedEvent.away_team }}
            </template>
            <template v-else-if="live.length">
              Matchday <em>live</em>
            </template>
            <template v-else>
              Coming <em>up</em>
            </template>
          </h1>
        </Transition>
      </div>

      <Transition name="md-fade">
        <div v-if="focusedEvent" class="md-controls">
          <div class="seg-switch" role="group" aria-label="Layout mode">
            <i class="seg-thumb" :class="layout" aria-hidden="true" />
            <button type="button" :class="{ active: layout === 'rail' }" @click="layout = 'rail'">Side rail</button>
            <button type="button" :class="{ active: layout === 'strip' }" @click="layout = 'strip'">Bottom row</button>
          </div>
          <button type="button" class="md-pill active" @click="clearFocus">← All live</button>
        </div>
      </Transition>
    </header>

    <Transition name="md-stage" mode="out-in">
      <!-- LOADING -->
      <div v-if="viewKey === 'loading'" key="loading" class="md-loading">
        <span class="loader-ring" />
        <span>Checking live matches…</span>
      </div>

      <!-- ERROR -->
      <NxEmptyState
        v-else-if="viewKey === 'error'"
        key="error"
        title="Could not load Matchday"
        :body="error ?? 'Something went wrong.'"
        icon="sports"
        tone="error"
      >
        <Button label="Retry" rounded severity="secondary" @click="loadOverview" />
      </NxEmptyState>

      <!-- ALL LIVE GRID (+ UPCOMING BELOW) -->
      <div v-else-if="viewKey === 'grid'" key="grid" class="md-live-stage">
        <section class="md-grid">
          <button
            v-for="(ev, i) in live"
            :key="ev.id"
            type="button"
            class="md-tile"
            :style="{ '--i': i }"
            @click="focusMatch(ev.id)"
          >
            <div class="tile-top">
              <span class="tile-league">{{ ev.league_name || ev.sport_slug }}</span>
              <span class="clock-chip">
                <span class="eq-bars sm" aria-hidden="true"><i /><i /><i /></span>
                {{ ev.live_clock || 'LIVE' }}
              </span>
            </div>

            <div class="tile-match">
              <div class="tile-side">
                <div class="crest-well">
                  <img v-if="ev.home_badge_url" :src="ev.home_badge_url" alt="" class="crest" />
                  <span v-else class="crest-fb">{{ abbr(ev.home_team) }}</span>
                </div>
                <span class="team-name">{{ ev.home_team }}</span>
              </div>

              <div class="tile-score" :class="{ flash: scoreFlash[ev.id] }">
                {{ formatScore(ev) }}
              </div>

              <div class="tile-side right">
                <div class="crest-well">
                  <img v-if="ev.away_badge_url" :src="ev.away_badge_url" alt="" class="crest" />
                  <span v-else class="crest-fb">{{ abbr(ev.away_team) }}</span>
                </div>
                <span class="team-name">{{ ev.away_team }}</span>
              </div>
            </div>

            <!-- Inset broadcast clock track -->
            <div class="tile-clock-bar" aria-hidden="true">
              <span>KO</span>
              <div class="clock-track inset">
                <i :style="{ width: `${matchProgressPct(ev)}%` }" />
              </div>
              <span>{{ ev.sport_slug === 'rugby' ? "80'" : "90'" }}</span>
            </div>

            <div class="tile-foot">
              <span class="tile-venue">{{ ev.venue || ev.sport_slug }}</span>
              <span class="tile-cta">Open live view →</span>
            </div>
          </button>
        </section>

        <section v-if="upcoming.length" class="up-section">
          <div class="up-sec-head">
            <h2 class="up-sec-title">Coming <em>up</em></h2>
            <span class="up-sec-count">{{ upcoming.length }} {{ upcoming.length === 1 ? 'event' : 'events' }}</span>
          </div>
          <div class="up-grid">
            <article
              v-for="(u, i) in upcoming"
              :key="u.id"
              class="up-card clickable"
              :class="{ tourney: !hasTeams(u) }"
              :style="eventCardStyle(u, i)"
              role="link"
              tabindex="0"
              @click="openEvent(u.id)"
              @keydown.enter="openEvent(u.id)"
            >
              <div v-if="hasTeams(u)" class="up-split-wm" aria-hidden="true">
                <img v-if="u.home_badge_url" :src="u.home_badge_url" alt="" class="wm-l" />
                <img v-if="u.away_badge_url" :src="u.away_badge_url" alt="" class="wm-r" />
              </div>
              <img v-else-if="u.league_badge_url" :src="u.league_badge_url" alt="" class="up-t-wm" aria-hidden="true" />
              <div class="tile-top">
                <div class="league-pill" :class="{ linkable: Boolean(u.sports_league_id) }" @click="openLeague(u.sports_league_id, $event)">
                  <img v-if="u.league_badge_url" :src="u.league_badge_url" alt="" class="l-badge-img" />
                  <span v-else class="l-badge" :class="{ gold: !hasTeams(u) }">{{ leagueAbbr(u.league_name || u.sport_slug) }}</span>
                  <span class="tile-league">{{ u.league_name || u.sport_slug }}</span>
                </div>
                <span class="up-cd" :class="{ gold: !hasTeams(u) }">{{ countdown(u.starts_at) }}</span>
              </div>

              <div v-if="hasTeams(u)" class="poster-match">
                <div class="poster-side linkable" @click="openTeam(u.home_team, $event)">
                  <div class="poster-crest-well">
                    <img v-if="u.home_badge_url" :src="u.home_badge_url" alt="" class="poster-crest" />
                    <span v-else class="crest-fb">{{ abbr(u.home_team) }}</span>
                  </div>
                  <span class="poster-team">{{ u.home_team }}</span>
                </div>
                <span class="poster-vs">vs</span>
                <div class="poster-side linkable" @click="openTeam(u.away_team, $event)">
                  <div class="poster-crest-well">
                    <img v-if="u.away_badge_url" :src="u.away_badge_url" alt="" class="poster-crest" />
                    <span v-else class="crest-fb">{{ abbr(u.away_team) }}</span>
                  </div>
                  <span class="poster-team">{{ u.away_team }}</span>
                </div>
              </div>

              <div v-else class="poster-tourney">
                <div class="poster-t-badge">
                  <img v-if="u.league_badge_url" :src="u.league_badge_url" alt="" class="poster-crest" />
                  <span v-else class="l-badge gold lg">{{ leagueAbbr(u.league_name || u.sport_slug) }}</span>
                </div>
                <strong class="poster-t-title">{{ u.name }}</strong>
                <span class="poster-t-sub">{{ eventSubtitle(u) }}</span>
              </div>

              <div class="up-foot">
                <span class="up-when">{{ formatKickoff(u.starts_at) }}</span>
                <span v-if="!hasTeams(u)" class="type-tag">Tournament</span>
              </div>
            </article>
          </div>
        </section>
      </div>

      <!-- FOCUSED BROADCAST CARD + OTHER LIVE RAIL / BOTTOM ROW (SMOOTH TRANSITION) -->
      <div v-else-if="viewKey === 'focus' && focusedEvent" key="focus">
        <Transition name="md-layout" mode="out-in">
          <section :key="layout" class="md-focus" :class="`layout-${layout}`">
            <main class="focus-main">
              <Transition name="md-card-swap" mode="out-in">
                <article
                  :key="focusedEvent.id"
                  class="theater-card"
                  :style="{ '--home-c': homeColor, '--away-c': awayColor }"
                >
                  <!-- Subtle Pitch Halfway-Line Geometry -->
                  <svg class="pitch-wm" viewBox="0 0 600 260" fill="none" aria-hidden="true">
                    <line x1="300" y1="0" x2="300" y2="260" stroke="currentColor" stroke-width="1" />
                    <circle cx="300" cy="130" r="68" stroke="currentColor" stroke-width="1" />
                    <circle cx="300" cy="130" r="3" fill="currentColor" />
                  </svg>

                  <!-- Scoreboard Top -->
                  <div class="theater-top">
                    <div class="tile-top">
                      <span
                        class="tile-league"
                        :class="{ linkable: Boolean(focusedEvent.sports_league_id) }"
                        @click="openLeague(focusedEvent.sports_league_id, $event)"
                      >
                        {{ focusedEvent.league_name || focusedEvent.sport_slug }}
                      </span>
                      <span class="clock-badge">
                        <span class="eq-bars sm" aria-hidden="true"><i /><i /><i /></span>
                        {{ focusedEvent.live_clock || 'LIVE' }}
                      </span>
                    </div>

                    <div class="hero-match">
                      <div class="hero-side linkable" @click="openTeam(focusedEvent.home_team, $event)">
                        <div class="hero-crest-well">
                          <img v-if="focusedEvent.home_badge_url" :src="focusedEvent.home_badge_url" alt="" class="hero-crest" />
                          <span v-else class="crest-fb lg">{{ abbr(focusedEvent.home_team) }}</span>
                        </div>
                        <span class="hero-team">{{ focusedEvent.home_team }}</span>
                      </div>

                      <div class="hero-score-wrap">
                        <div class="hero-score" :class="{ flash: scoreFlash[focusedEvent.id] }">
                          {{ formatScore(focusedEvent) }}
                        </div>
                        <span class="hero-venue">{{ stats?.venue || focusedEvent.venue || focusedEvent.sport_slug }}</span>
                      </div>

                      <div class="hero-side right linkable" @click="openTeam(focusedEvent.away_team, $event)">
                        <div class="hero-crest-well">
                          <img v-if="focusedEvent.away_badge_url" :src="focusedEvent.away_badge_url" alt="" class="hero-crest" />
                          <span v-else class="crest-fb lg">{{ abbr(focusedEvent.away_team) }}</span>
                        </div>
                        <span class="hero-team">{{ focusedEvent.away_team }}</span>
                      </div>
                    </div>

                    <!-- Integrated Spotlight Bar -->
                    <div v-if="spotlightStat" class="momentum">
                      <div class="momentum-head">
                        <b>{{ spotlightStat.display_home || spotlightStat.home }}</b>
                        <span>{{ spotlightStat.label }}</span>
                        <b>{{ spotlightStat.display_away || spotlightStat.away }}</b>
                      </div>
                      <div class="momentum-bar">
                        <i class="m-home" :style="{ width: `${barPct(spotlightStat.home, spotlightStat.away)}%` }" />
                        <i class="m-away" :style="{ width: `${100 - barPct(spotlightStat.home, spotlightStat.away)}%` }" />
                      </div>
                    </div>

                    <!-- Match timeline progress -->
                    <div class="hero-clock-bar">
                      <span>KO</span>
                      <div class="match-progress inline"><i :style="{ width: `${matchProgressPct(focusedEvent)}%` }" /></div>
                      <span>{{ focusedEvent.sport_slug === 'rugby' ? "80'" : "90'" }}</span>
                    </div>
                  </div>

                  <!-- Integrated Lower Deck -->
                  <div class="theater-deck">
                    <div class="deck-tabs" role="tablist">
                      <button type="button" role="tab" :class="{ active: activeTab === 'stats' }" @click="activeTab = 'stats'">Live stats</button>
                      <button type="button" role="tab" :class="{ active: activeTab === 'timeline' }" @click="activeTab = 'timeline'">Timeline</button>
                      <button type="button" role="tab" :class="{ active: activeTab === 'lineups' }" @click="activeTab = 'lineups'">Lineups</button>
                      <button type="button" role="tab" :class="{ active: activeTab === 'table' }" @click="activeTab = 'table'">Live table</button>
                      <button type="button" role="tab" :class="{ active: activeTab === 'info' }" @click="activeTab = 'info'">Match info</button>
                    </div>

                    <div class="deck-body">
                      <Transition name="md-tab-swap" mode="out-in">
                        <div v-if="statsLoading && !stats" key="s-load" class="tab-muted">
                          <span class="loader-ring sm" /> Syncing realtime feed…
                        </div>

                        <div v-else-if="activeTab === 'stats'" key="s-stats" class="stats-deck">
                          <template v-if="stats?.stats.length">
                            <!-- Top 2 Tug-of-War Radial Rings -->
                            <div v-if="ringStats.length" class="ring-grid">
                              <div v-for="s in ringStats" :key="s.label" class="ring-stat">
                                <div class="ring-val home">
                                  <span class="dot" />
                                  <b>{{ s.display_home || s.home }}</b>
                                </div>
                                <div class="ring-wrap">
                                  <svg viewBox="0 0 112 112" aria-hidden="true">
                                    <circle cx="56" cy="56" r="48" class="ring-bg" />
                                    <circle
                                      cx="56"
                                      cy="56"
                                      r="48"
                                      class="ring-fill"
                                      :stroke-dasharray="ringCircumference()"
                                      :stroke-dashoffset="ringCircumference() * (1 - barPct(s.home, s.away) / 100)"
                                    />
                                  </svg>
                                  <span class="ring-label">{{ s.label }}</span>
                                </div>
                                <div class="ring-val away">
                                  <b>{{ s.display_away || s.away }}</b>
                                  <span class="dot" />
                                </div>
                              </div>
                            </div>

                            <!-- Remaining Head-to-Head Battle Bars -->
                            <div v-if="barStats.length" class="stat-list">
                              <div v-for="s in barStats" :key="s.label" class="stat-row">
                                <div class="stat-head">
                                  <b :class="{ lead: (s.home ?? 0) > (s.away ?? 0), home: true }">{{ s.display_home || s.home }}</b>
                                  <span>{{ s.label }}</span>
                                  <b :class="{ lead: (s.away ?? 0) > (s.home ?? 0), away: true }">{{ s.display_away || s.away }}</b>
                                </div>
                                <div class="stat-track">
                                  <div class="stat-half left"><i :style="{ width: `${barPct(s.home, s.away)}%` }" /></div>
                                  <div class="stat-half right"><i :style="{ width: `${100 - barPct(s.home, s.away)}%` }" /></div>
                                </div>
                              </div>
                            </div>
                          </template>
                          <p v-else class="tab-muted">{{ stats?.note || 'No live team stats reported yet.' }}</p>
                        </div>

                        <div v-else-if="activeTab === 'timeline'" key="s-tl" class="timeline">
                          <template v-if="stats?.timeline.length">
                            <div v-for="(ev, i) in stats.timeline" :key="`${ev.time}-${i}`" class="tl-row" :class="ev.side">
                              <span class="tl-time">{{ ev.time }}</span>
                              <span class="tl-node" aria-hidden="true" />
                              <div class="tl-content">
                                <div class="tl-meta">
                                  <span
                                    v-if="isCardKind(ev.kind)"
                                    class="ref-card"
                                    :class="isCardKind(ev.kind)"
                                    :aria-label="`${isCardKind(ev.kind)} card`"
                                  />
                                  <span v-else class="tl-kind" :class="ev.side">{{ ev.kind }}</span>
                                  <span v-if="teamForSide(ev.side)" class="tl-team">{{ teamForSide(ev.side) }}</span>
                                </div>
                                <p>{{ ev.text }}</p>
                              </div>
                            </div>
                          </template>
                          <p v-else class="tab-muted">{{ stats?.note || 'No key events logged yet.' }}</p>
                        </div>

                        <div v-else-if="activeTab === 'lineups'" key="s-lineups" class="lineups-grid">
                          <template v-if="stats?.lineups?.home.length || stats?.lineups?.away.length">
                            <div class="lu-col home">
                              <div class="lu-head linkable" @click="openTeam(focusedEvent.home_team, $event)">{{ focusedEvent.home_team }}</div>
                              <div v-for="(p, i) in stats.lineups.home" :key="`h-${p.name}-${i}`" class="lu-row linkable" @click="openTeam(p.name, $event)">
                                <span class="lu-num">{{ p.jersey || '—' }}</span>
                                <span class="lu-name">{{ p.name }}</span>
                                <span v-if="p.position" class="lu-pos">{{ p.position }}</span>
                              </div>
                            </div>
                            <div class="lu-col away">
                              <div class="lu-head linkable" @click="openTeam(focusedEvent.away_team, $event)">{{ focusedEvent.away_team }}</div>
                              <div v-for="(p, i) in stats.lineups.away" :key="`a-${p.name}-${i}`" class="lu-row linkable" @click="openTeam(p.name, $event)">
                                <span class="lu-num">{{ p.jersey || '—' }}</span>
                                <span class="lu-name">{{ p.name }}</span>
                                <span v-if="p.position" class="lu-pos">{{ p.position }}</span>
                              </div>
                            </div>
                          </template>
                          <p v-else class="tab-muted">Lineups will appear here once announced.</p>
                        </div>

                        <div v-else-if="activeTab === 'table'" key="s-table" class="live-table-wrap">
                          <template v-if="stats?.table?.rows.length">
                            <div class="lt-head">
                              <span>{{ stats.table.league_name }} · As it stands</span>
                              <small v-if="stats.table.season">{{ stats.table.season }}</small>
                            </div>
                            <table class="lt-table">
                              <thead>
                                <tr>
                                  <th>#</th>
                                  <th class="left">Team</th>
                                  <th>P</th>
                                  <th>GD</th>
                                  <th>Pts</th>
                                  <th>Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr
                                  v-for="r in stats.table.rows"
                                  :key="r.team"
                                  :class="{ focused: r.is_focused, live: r.is_live }"
                                >
                                  <td class="lt-rank">
                                    <div class="lt-rank-in">
                                      <b>{{ r.rank }}</b>
                                      <span v-if="r.rank_delta > 0" class="delta up">▲{{ r.rank_delta }}</span>
                                      <span v-else-if="r.rank_delta < 0" class="delta down">▼{{ Math.abs(r.rank_delta) }}</span>
                                    </div>
                                  </td>
                                  <td class="lt-team left">
                                    <div class="lt-team-in">
                                      <img v-if="r.badge_url" :src="r.badge_url" alt="" class="lt-crest" />
                                      <span>{{ r.team }}</span>
                                    </div>
                                  </td>
                                  <td class="mono">{{ r.played }}</td>
                                  <td class="mono">{{ r.gd > 0 ? `+${r.gd}` : r.gd }}</td>
                                  <td class="mono pts">{{ r.points }}</td>
                                  <td>
                                    <span v-if="r.is_live" class="lt-live">
                                      <span class="live-dot sm" />{{ r.live_score }}
                                    </span>
                                    <span v-else class="lt-idle">—</span>
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </template>
                          <p v-else class="tab-muted">No league standings available for this competition yet.</p>
                        </div>

                        <div v-else key="s-info" class="match-sheet">
                          <div class="sheet-lead">
                            <span class="sheet-kicker">Venue</span>
                            <strong class="sheet-venue">{{ stats?.venue || focusedEvent.venue || 'Venue TBC' }}</strong>
                            <span class="sheet-sub">
                              {{ focusedEvent.country || focusedEvent.league_name || focusedEvent.sport_slug }}
                              <template v-if="focusedEvent.starts_at"> · {{ formatKickoff(focusedEvent.starts_at) }}</template>
                            </span>
                          </div>
                          <dl class="sheet-meta">
                            <div>
                              <dt>Referee</dt>
                              <dd :class="{ muted: !stats?.referee }">{{ stats?.referee || 'Awaiting feed' }}</dd>
                            </div>
                            <div>
                              <dt>Attendance</dt>
                              <dd class="mono" :class="{ muted: !stats?.attendance }">
                                {{ stats?.attendance ? stats.attendance.toLocaleString() : 'Awaiting feed' }}
                              </dd>
                            </div>
                            <div>
                              <dt>Competition</dt>
                              <dd>{{ focusedEvent.league_name || focusedEvent.sport_slug }}</dd>
                            </div>
                          </dl>
                        </div>
                      </Transition>
                    </div>
                  </div>
                </article>
              </Transition>
            </main>

            <!-- SIDE RAIL / BOTTOM ROW (WITH EMPTY STATE!) -->
            <aside class="focus-aside">
              <div class="rail-head">
                <span>Also live</span>
                <small>{{ otherLive.length ? `${otherLive.length} more` : 'Solo broadcast' }}</small>
              </div>

              <TransitionGroup v-if="otherLive.length" name="md-rail" tag="div" class="rail-list">
                <button
                  v-for="o in otherLive"
                  :key="o.id"
                  type="button"
                  class="rail-item"
                  @click="focusMatch(o.id)"
                >
                  <div class="tile-top">
                    <span class="tile-league">{{ o.league_name || o.sport_slug }}</span>
                    <span class="rail-clock"><span class="live-dot sm" />{{ o.live_clock || 'LIVE' }}</span>
                  </div>
                  <div class="rail-score-row">
                    <span class="rail-teams">{{ o.home_team }} vs {{ o.away_team }}</span>
                    <span class="rail-score">{{ formatScore(o) }}</span>
                  </div>
                  <div class="match-progress" aria-hidden="true">
                    <i :style="{ width: `${matchProgressPct(o)}%` }" />
                  </div>
                </button>
              </TransitionGroup>

              <!-- Thoughtful Empty State when no other matches are live -->
              <div v-else class="rail-empty">
                <div class="radar-ping" aria-hidden="true"><i /></div>
                <strong>No other live matches</strong>
                <p>You're watching the only fixture in play right now.</p>
                <div v-if="nextUp" class="rail-next">
                  <span class="rn-label">Up next · {{ countdown(nextUp.starts_at) }}</span>
                  <span class="rn-match">
                    {{ hasTeams(nextUp) ? `${nextUp.home_team} vs ${nextUp.away_team}` : nextUp.name }}
                  </span>
                </div>
              </div>
            </aside>
          </section>
        </Transition>
      </div>

      <!-- NOTHING LIVE → FEATURED NEXT UP + SCHEDULE -->
      <section v-else key="upcoming" class="md-upcoming">
        <article
          v-if="nextUp"
          class="next-hero clickable"
          :class="{ tourney: !hasTeams(nextUp) }"
          role="link"
          tabindex="0"
          @click="openEvent(nextUp.id)"
          @keydown.enter="openEvent(nextUp.id)"
        >
          <svg v-if="hasTeams(nextUp)" class="pitch-wm" viewBox="0 0 600 260" fill="none" aria-hidden="true">
            <line x1="300" y1="0" x2="300" y2="260" stroke="currentColor" stroke-width="1" />
            <circle cx="300" cy="130" r="68" stroke="currentColor" stroke-width="1" />
          </svg>
          <div class="tile-top">
            <div class="league-pill">
              <img v-if="nextUp.league_badge_url" :src="nextUp.league_badge_url" alt="" class="l-badge-img" />
              <span v-else class="l-badge" :class="{ gold: !hasTeams(nextUp) }">{{ leagueAbbr(nextUp.league_name || nextUp.sport_slug) }}</span>
              <span class="tile-league">{{ nextUp.league_name || nextUp.sport_slug }}</span>
            </div>
            <span v-if="!hasTeams(nextUp)" class="type-tag">Tournament</span>
            <span v-else class="clock-badge">{{ countdown(nextUp.starts_at) }}</span>
          </div>
          <div v-if="hasTeams(nextUp)" class="hero-match">
            <div class="hero-side">
              <div class="hero-crest-well">
                <img v-if="nextUp.home_badge_url" :src="nextUp.home_badge_url" alt="" class="hero-crest" />
                <span v-else class="crest-fb lg">{{ abbr(nextUp.home_team) }}</span>
              </div>
              <span class="hero-team">{{ nextUp.home_team }}</span>
            </div>
            <div class="hero-score-wrap">
              <div class="next-vs">VS</div>
              <span class="hero-venue">{{ formatKickoff(nextUp.starts_at) }}</span>
            </div>
            <div class="hero-side right">
              <div class="hero-crest-well">
                <img v-if="nextUp.away_badge_url" :src="nextUp.away_badge_url" alt="" class="hero-crest" />
                <span v-else class="crest-fb lg">{{ abbr(nextUp.away_team) }}</span>
              </div>
              <span class="hero-team">{{ nextUp.away_team }}</span>
            </div>
          </div>
          <div v-else class="hero-tourney-body">
            <div class="hero-t-badge">
              <img v-if="nextUp.league_badge_url" :src="nextUp.league_badge_url" alt="" class="hero-crest" />
              <span v-else class="l-badge gold xl">{{ leagueAbbr(nextUp.league_name || nextUp.sport_slug) }}</span>
            </div>
            <div class="hero-t-text">
              <h2>{{ nextUp.name }}</h2>
              <p>{{ eventSubtitle(nextUp) }}</p>
            </div>
            <div class="hero-t-when">
              <span class="hero-t-cd">{{ countdown(nextUp.starts_at) }}</span>
              <small>{{ formatKickoff(nextUp.starts_at) }}</small>
            </div>
          </div>
        </article>

        <div v-if="restUpcoming.length" class="up-grid">
          <article
            v-for="(u, i) in restUpcoming"
            :key="u.id"
            class="up-card clickable"
            :class="{ tourney: !hasTeams(u) }"
            :style="eventCardStyle(u, i)"
            role="link"
            tabindex="0"
            @click="openEvent(u.id)"
            @keydown.enter="openEvent(u.id)"
          >
            <div v-if="hasTeams(u)" class="up-split-wm" aria-hidden="true">
              <img v-if="u.home_badge_url" :src="u.home_badge_url" alt="" class="wm-l" />
              <img v-if="u.away_badge_url" :src="u.away_badge_url" alt="" class="wm-r" />
            </div>
            <img v-else-if="u.league_badge_url" :src="u.league_badge_url" alt="" class="up-t-wm" aria-hidden="true" />
            <div class="tile-top">
              <div class="league-pill">
                <img v-if="u.league_badge_url" :src="u.league_badge_url" alt="" class="l-badge-img" />
                <span v-else class="l-badge" :class="{ gold: !hasTeams(u) }">{{ leagueAbbr(u.league_name || u.sport_slug) }}</span>
                <span class="tile-league">{{ u.league_name || u.sport_slug }}</span>
              </div>
              <span class="up-cd" :class="{ gold: !hasTeams(u) }">{{ countdown(u.starts_at) }}</span>
            </div>

            <div v-if="hasTeams(u)" class="poster-match">
              <div class="poster-side">
                <div class="poster-crest-well">
                  <img v-if="u.home_badge_url" :src="u.home_badge_url" alt="" class="poster-crest" />
                  <span v-else class="crest-fb">{{ abbr(u.home_team) }}</span>
                </div>
                <span class="poster-team">{{ u.home_team }}</span>
              </div>
              <span class="poster-vs">vs</span>
              <div class="poster-side">
                <div class="poster-crest-well">
                  <img v-if="u.away_badge_url" :src="u.away_badge_url" alt="" class="poster-crest" />
                  <span v-else class="crest-fb">{{ abbr(u.away_team) }}</span>
                </div>
                <span class="poster-team">{{ u.away_team }}</span>
              </div>
            </div>

            <div v-else class="poster-tourney">
              <div class="poster-t-badge">
                <img v-if="u.league_badge_url" :src="u.league_badge_url" alt="" class="poster-crest" />
                <span v-else class="l-badge gold lg">{{ leagueAbbr(u.league_name || u.sport_slug) }}</span>
              </div>
              <strong class="poster-t-title">{{ u.name }}</strong>
              <span class="poster-t-sub">{{ eventSubtitle(u) }}</span>
            </div>

            <div class="up-foot">
              <span class="up-when">{{ formatKickoff(u.starts_at) }}</span>
              <span v-if="!hasTeams(u)" class="type-tag">Tournament</span>
            </div>
          </article>
        </div>

        <NxEmptyState
          v-if="!upcoming.length"
          title="No matches scheduled"
          body="Upcoming fixtures will appear here after the next sports sync."
          icon="sports"
        />
      </section>
    </Transition>
  </div>
</template>

<style scoped>
.matchday {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 22px;
  padding-bottom: 52px;
}
.md-aurora {
  position: fixed;
  inset: -10% 0 -25%;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}
.md-blob {
  position: absolute;
  width: 560px;
  height: 560px;
  border-radius: 50%;
  filter: blur(110px);
  opacity: 0.36;
  transition: background 0.7s cubic-bezier(0.22, 1, 0.36, 1);
}
.md-blob.left { background: var(--home-c, var(--acc)); top: -120px; left: -60px; }
.md-blob.right { background: var(--away-c, var(--acc)); top: -100px; right: -60px; }
.md-wm-split {
  position: absolute;
  inset: 0 0 28%;
  pointer-events: none;
  mask-image: linear-gradient(to bottom, #000 0%, rgb(0 0 0 / 0.7) 55%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, rgb(0 0 0 / 0.7) 55%, transparent 100%);
}
.md-wm-l, .md-wm-r {
  position: absolute;
  width: min(38vw, 420px);
  height: min(38vw, 420px);
  object-fit: contain;
  top: 6%;
  opacity: 0.14;
  filter: blur(2px) saturate(1.25);
}
.md-wm-l { left: -40px; }
.md-wm-r { right: -40px; }

/* Broadcast Ticker */
.md-ticker {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: 999px;
  background: var(--tint);
  border: 1px solid var(--line);
  overflow: hidden;
}
.ticker-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--acc) 16%, transparent);
  color: var(--acc);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.1em;
  flex-shrink: 0;
}
.ticker-viewport { flex: 1; min-width: 0; overflow: hidden; mask-image: linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent); }
.ticker-track { display: flex; width: max-content; align-items: center; gap: 10px; white-space: nowrap; animation: mdScroll 36s linear infinite; padding-right: 10px; }
.md-ticker:hover .ticker-track { animation-play-state: paused; }

.tk-chip {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 10px 4px 6px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--ink-2);
  font-size: 11.5px;
  transition: border-color 0.2s var(--ease), background 0.2s var(--ease);
}
.tk-chip.live {
  background: color-mix(in srgb, var(--acc) 10%, var(--surface));
  border-color: color-mix(in srgb, var(--acc) 36%, transparent);
  color: var(--ink);
  cursor: pointer;
}
.tk-chip.live:hover {
  border-color: var(--acc);
  background: color-mix(in srgb, var(--acc) 16%, var(--surface));
}
.tk-status {
  padding: 2px 6px;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.08em;
  background: color-mix(in srgb, var(--warn) 18%, transparent);
  color: var(--warn);
}
.tk-chip.live .tk-status {
  background: var(--acc);
  color: var(--amb);
}
.tk-crest { width: 17px; height: 17px; object-fit: contain; flex-shrink: 0; }
.tk-fb { width: 17px; height: 17px; border-radius: 50%; background: var(--tint-2); font-size: 7px; font-weight: 800; display: grid; place-items: center; color: var(--ink-2); flex-shrink: 0; }
.tk-team { font-weight: 600; color: var(--ink); flex-shrink: 0; white-space: nowrap; }
.tk-mid { font-family: var(--font-mono); font-weight: 700; color: var(--ink-3); flex-shrink: 0; white-space: nowrap; }
.tk-chip.live .tk-mid { color: var(--acc); }
.tk-time {
  flex-shrink: 0;
  white-space: nowrap;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--tint-2);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  color: var(--warn);
}
.tk-chip.live .tk-time { color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); }

/* Animated Signal Bars */
.eq-bars { display: inline-flex; align-items: flex-end; gap: 2px; height: 10px; }
.eq-bars.sm { height: 9px; }
.eq-bars i { width: 2px; border-radius: 2px; background: var(--acc); animation: eqPulse 0.9s ease-in-out infinite alternate; }
.eq-bars i:nth-child(1) { height: 40%; animation-delay: 0s; }
.eq-bars i:nth-child(2) { height: 95%; animation-delay: 0.25s; }
.eq-bars i:nth-child(3) { height: 60%; animation-delay: 0.45s; }

/* Header */
.md-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px; }
.md-head-copy { display: flex; flex-direction: column; gap: 6px; }
.md-eyebrow { display: inline-flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--acc); }
.md-title { margin: 0; font-family: var(--font-serif); font-size: clamp(38px, 5vw, 60px); line-height: 1.08; padding-bottom: 0.08em; font-weight: 400; color: var(--ink); }
.md-title em { font-style: italic; color: var(--acc); }

.md-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }

/* Sliding Segmented Switch */
.seg-switch {
  position: relative;
  display: inline-grid;
  grid-template-columns: 1fr 1fr;
  padding: 3px;
  border-radius: 999px;
  background: var(--tint);
  border: 1px solid var(--line);
}
.seg-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc(50% - 3px);
  border-radius: 999px;
  background: var(--surface-2);
  border: 1px solid var(--line-strong);
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}
.seg-thumb.strip { transform: translateX(100%); }
.seg-switch button {
  position: relative;
  z-index: 1;
  border: 0;
  background: transparent;
  padding: 6px 14px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-3);
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.2s ease;
}
.seg-switch button.active { color: var(--ink); }

.md-pill {
  border: 1px solid var(--line);
  background: var(--tint);
  color: var(--ink-2);
  border-radius: 999px;
  padding: 7px 14px;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.22s var(--ease);
}
.md-pill.active { background: var(--acc); border-color: var(--acc); color: var(--amb); font-weight: 700; }

.live-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--acc); box-shadow: 0 0 10px var(--acc); animation: mdPulse 1.6s ease-in-out infinite; flex-shrink: 0; }
.live-dot.sm { width: 5px; height: 5px; }

.md-loading { min-height: 36vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--ink-3); }
.loader-ring { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--acc); animation: mdSpin 0.8s linear infinite; }
.loader-ring.sm { width: 14px; height: 14px; display: inline-block; vertical-align: middle; margin-right: 6px; }

/* ALL LIVE GRID — FIXED SEAMLESS RADIAL GRADIENT (NO CUTOFF!) */
.md-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 16px; }

.md-tile {
  position: relative;
  overflow: hidden;
  padding: 22px 22px 18px;
  border-radius: var(--r-xl);
  background:
    radial-gradient(ellipse 95% 110% at 50% -18%, color-mix(in srgb, var(--acc) 17%, transparent), transparent 72%),
    var(--surface);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 18px;
  text-align: left;
  cursor: pointer;
  animation: mdRise 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(var(--i) * 55ms);
  transition: transform 0.25s var(--ease), border-color 0.25s var(--ease), box-shadow 0.25s var(--ease);
}
.md-tile:hover {
  transform: translateY(-3px);
  border-color: color-mix(in srgb, var(--acc) 45%, var(--line));
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
}

.match-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: var(--tint);
}
.match-progress.inline { position: relative; flex: 1; border-radius: 999px; overflow: hidden; height: 4px; }
.match-progress i {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, color-mix(in srgb, var(--acc) 55%, transparent), var(--acc));
  transition: width 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}

.tile-top { position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
.tile-league { color: var(--ink-3); font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.clock-chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; background: color-mix(in srgb, var(--acc) 12%, transparent); font-family: var(--font-mono); font-size: 11px; font-weight: 700; color: var(--acc); flex-shrink: 0; }

.tile-match { position: relative; z-index: 1; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 12px; }
.tile-side { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; min-width: 0; }
.crest-well { width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; background: var(--tint-2); border: 1px solid var(--line); }
.crest { width: 34px; height: 34px; object-fit: contain; }
.crest-fb { font-size: 12px; font-weight: 800; color: var(--ink); }
.crest-fb.lg { font-size: 16px; }
.team-name { font-size: 13.5px; font-weight: 600; color: var(--ink); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tile-score { font-family: var(--font-mono); font-size: 28px; font-weight: 800; color: var(--acc); white-space: nowrap; transition: transform 0.3s ease; }
.tile-score.flash, .hero-score.flash { animation: scorePop 0.9s ease; }

.tile-clock-bar { position: relative; z-index: 1; display: flex; align-items: center; gap: 8px; font-family: var(--font-mono); font-size: 9.5px; font-weight: 700; letter-spacing: 0.06em; color: var(--ink-3); }
.clock-track.inset { position: relative; flex: 1; height: 4px; border-radius: 999px; background: var(--tint-2); overflow: visible; }
.clock-track.inset::after { content: ''; position: absolute; left: 50%; top: -2px; bottom: -2px; width: 1px; background: var(--line-strong); }
.clock-track.inset i { position: relative; display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, color-mix(in srgb, var(--acc) 55%, transparent), var(--acc)); box-shadow: 0 0 10px color-mix(in srgb, var(--acc) 55%, transparent); transition: width 0.5s cubic-bezier(0.22, 1, 0.36, 1); }
.clock-track.inset i::after { content: ''; position: absolute; right: -3px; top: 50%; transform: translateY(-50%); width: 7px; height: 7px; border-radius: 50%; background: var(--acc); box-shadow: 0 0 8px var(--acc); }

.tile-foot { position: relative; z-index: 1; display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 12px; color: var(--ink-3); }
.tile-venue { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tile-cta { color: var(--acc); font-weight: 600; flex-shrink: 0; transition: transform 0.2s var(--ease); }
.md-tile:hover .tile-cta { transform: translateX(3px); }

/* UNIFIED FOCUS THEATER CARD */
.md-focus.layout-rail { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 20px; align-items: start; }
.md-focus.layout-strip { display: flex; flex-direction: column; gap: 20px; }
.focus-main { min-width: 0; }

.layout-strip .theater-card {
  width: 100vw;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
}
.theater-card {
  position: relative;
  overflow: hidden;
  border-radius: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
}
.pitch-wm {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 280px;
  color: var(--line);
  opacity: 0.65;
  pointer-events: none;
}

.theater-top { position: relative; z-index: 1; padding: clamp(24px, 3.4vw, 38px); display: flex; flex-direction: column; gap: 24px; }
.clock-badge { display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px; border-radius: 999px; font-family: var(--font-mono); font-size: 12px; font-weight: 700; color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); border: 1px solid color-mix(in srgb, var(--acc) 32%, transparent); }

.hero-match { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: clamp(12px, 3vw, 32px); }
.hero-side { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; min-width: 0; }
.hero-crest-well { width: clamp(64px, 7vw, 84px); height: clamp(64px, 7vw, 84px); border-radius: 22px; display: grid; place-items: center; background: var(--tint-2); border: 1px solid var(--line-strong); box-shadow: 0 12px 30px rgba(0, 0, 0, 0.25); }
.hero-crest { width: 62%; height: 62%; object-fit: contain; }
.hero-team { font-family: var(--font-serif); font-size: clamp(26px, 3.2vw, 42px); line-height: 1.18; padding-bottom: 0.14em; color: var(--ink); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hero-score-wrap { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.hero-score { font-family: var(--font-mono); font-size: clamp(36px, 5.5vw, 64px); font-weight: 800; color: var(--acc); line-height: 1; white-space: nowrap; }
.hero-venue { font-size: 11.5px; color: var(--ink-3); text-align: center; }

.momentum { display: flex; flex-direction: column; gap: 8px; max-width: 620px; width: 100%; margin: 0 auto; }
.momentum-head { display: flex; justify-content: space-between; font-size: 12px; }
.momentum-head b { font-family: var(--font-mono); color: var(--ink); }
.momentum-head span { color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.1em; font-size: 10.5px; font-weight: 700; }
.momentum-bar { display: flex; height: 7px; border-radius: 999px; overflow: hidden; background: var(--tint-2); }
.momentum-bar i { display: block; height: 100%; transition: width 0.55s cubic-bezier(0.22, 1, 0.36, 1); }
.momentum-bar .m-home { background: var(--home-c, var(--acc)); }
.momentum-bar .m-away { background: var(--away-c, color-mix(in srgb, var(--ink) 40%, transparent)); }

.hero-clock-bar { display: flex; align-items: center; gap: 10px; max-width: 440px; width: 100%; margin: 0 auto; font-family: var(--font-mono); font-size: 10.5px; color: var(--ink-3); }

/* Lower Deck */
.theater-deck { position: relative; z-index: 1; background: transparent; border-top: 1px solid var(--line); }
.deck-tabs { display: flex; gap: 24px; padding: 0 clamp(22px, 3vw, 34px); border-bottom: 1px solid var(--line); }
.deck-tabs button { position: relative; border: 0; background: transparent; padding: 15px 0; font-size: 13px; font-weight: 600; color: var(--ink-3); cursor: pointer; transition: color 0.2s var(--ease); }
.deck-tabs button:hover { color: var(--ink-2); }
.deck-tabs button.active { color: var(--ink); }
.deck-tabs button.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--acc); border-radius: 2px; }

.deck-body { padding: clamp(20px, 3vw, 30px); min-height: 140px; }
.tab-muted { margin: 0; color: var(--ink-3); font-size: 13.5px; display: flex; align-items: center; }

/* Radial Tug-of-War Stats + Head-to-Head Bars */
.stats-deck { display: flex; flex-direction: column; gap: 24px; }
.ring-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px; padding-bottom: 18px; border-bottom: 1px solid var(--line); }
.ring-stat { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; }
.ring-val { display: flex; align-items: center; gap: 7px; font-family: var(--font-mono); font-size: 20px; font-weight: 800; }
.ring-val.home { justify-content: flex-end; color: var(--home-c, var(--acc)); }
.ring-val.away { justify-content: flex-start; color: var(--away-c, var(--ink)); }
.ring-val .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.ring-wrap { position: relative; width: 118px; height: 118px; display: grid; place-items: center; }
.ring-wrap svg { width: 118px; height: 118px; transform: rotate(-90deg); }
.ring-bg { fill: none; stroke: var(--away-c, var(--ink-3)); stroke-width: 7; opacity: 0.4; }
.ring-fill { fill: none; stroke: var(--home-c, var(--acc)); stroke-width: 7; stroke-linecap: round; transition: stroke-dashoffset 0.65s cubic-bezier(0.22, 1, 0.36, 1); }
.ring-label { position: absolute; font-size: 9.5px; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: var(--ink-2); text-align: center; max-width: 82px; line-height: 1.15; }

.stat-list { display: flex; flex-direction: column; gap: 15px; }
.stat-head { display: flex; justify-content: space-between; align-items: baseline; font-size: 12.5px; margin-bottom: 7px; }
.stat-head b { font-family: var(--font-mono); font-size: 14px; color: var(--ink-2); transition: color 0.2s; }
.stat-head b.lead.home { color: var(--home-c, var(--acc)); font-size: 16px; }
.stat-head b.lead.away { color: var(--away-c, var(--ink)); font-size: 16px; }
.stat-head span { color: var(--ink-3); font-size: 12px; }
.stat-track { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; height: 8px; }
.stat-half { background: var(--tint-2); border-radius: 999px; overflow: hidden; display: flex; }
.stat-half.left { justify-content: flex-end; }
.stat-half.right { justify-content: flex-start; }
.stat-half i { display: block; height: 100%; border-radius: 999px; background: var(--away-c, color-mix(in srgb, var(--ink) 40%, transparent)); transition: width 0.55s cubic-bezier(0.22, 1, 0.36, 1); }
.stat-half.left i { background: var(--home-c, var(--acc)); }

/* Vertical Spine Timeline + Actual Yellow/Red Card Icons */
.timeline { display: flex; flex-direction: column; position: relative; }
.tl-row { position: relative; display: grid; grid-template-columns: 44px 18px minmax(0, 1fr); align-items: start; gap: 10px; padding: 0 0 18px; }
.tl-row:last-child { padding-bottom: 0; }
.tl-row:not(:last-child)::before { content: ''; position: absolute; left: 62px; top: 14px; bottom: 0; width: 1.5px; background: var(--line); }
.tl-time { font-family: var(--font-mono); font-size: 12px; font-weight: 700; color: var(--ink-2); text-align: right; padding-top: 2px; }
.tl-node { width: 10px; height: 10px; border-radius: 50%; margin-top: 5px; justify-self: center; background: var(--ink-3); box-shadow: 0 0 0 3px var(--surface); position: relative; z-index: 1; }
.tl-row.home .tl-node { background: var(--home-c, var(--acc)); }
.tl-row.away .tl-node { background: var(--away-c, var(--ink)); }
.tl-content { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.tl-meta { display: flex; align-items: center; gap: 8px; }
.tl-kind { padding: 2px 7px; border-radius: 6px; font-size: 10px; font-weight: 800; letter-spacing: 0.06em; background: var(--tint-2); color: var(--ink); }
.tl-kind.home { background: color-mix(in srgb, var(--home-c, var(--acc)) 18%, transparent); color: var(--home-c, var(--acc)); }
.tl-kind.away { background: color-mix(in srgb, var(--away-c, var(--ink)) 18%, transparent); color: var(--away-c, var(--ink)); }
.tl-team { font-size: 11px; font-weight: 600; color: var(--ink-3); }
.tl-row.home .tl-team { color: var(--home-c, var(--acc)); }
.tl-row.away .tl-team { color: var(--away-c, var(--ink)); }
.ref-card {
  display: inline-block;
  width: 13px;
  height: 18px;
  border-radius: 3px;
  transform: rotate(-7deg);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
}
.ref-card.yellow { background: linear-gradient(155deg, #fde047, #eab308); border: 1px solid #fef08a; }
.ref-card.red { background: linear-gradient(155deg, #f87171, #dc2626); border: 1px solid #fca5a5; }
.tl-content p { margin: 0; font-size: 13.5px; color: var(--ink-2); line-height: 1.42; }

/* Lineups + Live As-It-Stands Table */
.deck-tabs { overflow-x: auto; white-space: nowrap; }
.lineups-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 22px; }
.lu-col { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.lu-head { font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; padding-bottom: 8px; margin-bottom: 4px; border-bottom: 1px solid var(--line); }
.lu-col.home .lu-head { color: var(--home-c, var(--acc)); }
.lu-col.away .lu-head { color: var(--away-c, var(--ink)); }
.lu-row { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px solid color-mix(in srgb, var(--line) 65%, transparent); }
.lu-row:last-child { border-bottom: 0; }
.lu-num { font-family: var(--font-mono); font-size: 11.5px; font-weight: 800; color: var(--ink-3); text-align: center; }
.lu-col.home .lu-num { color: var(--home-c, var(--acc)); }
.lu-col.away .lu-num { color: var(--away-c, var(--ink)); }
.lu-name { font-size: 13px; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lu-pos { font-family: var(--font-mono); font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 5px; background: var(--tint-2); color: var(--ink-3); }

.live-table-wrap { display: flex; flex-direction: column; gap: 12px; overflow-x: auto; }
.lt-head { display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--acc); }
.lt-head small { color: var(--ink-3); font-family: var(--font-mono); }
.lt-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.lt-table th { font-size: 10px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--ink-3); padding: 6px 8px 10px; border-bottom: 1px solid var(--line); text-align: center; }
.lt-table th.left, .lt-table td.left { text-align: left; }
.lt-table td { padding: 10px 8px; border-bottom: 1px solid color-mix(in srgb, var(--line) 65%, transparent); text-align: center; color: var(--ink-2); }
.lt-table tr:last-child td { border-bottom: 0; }
.lt-table tr.focused td { background: color-mix(in srgb, var(--home-c, var(--acc)) 10%, transparent); color: var(--ink); font-weight: 600; }
.lt-rank { width: 58px; font-family: var(--font-mono); white-space: nowrap; }
.lt-rank-in { display: inline-flex; align-items: center; justify-content: center; gap: 5px; }
.delta { font-size: 9.5px; font-weight: 800; }
.delta.up { color: var(--ok); }
.delta.down { color: var(--bad); }
.lt-team { min-width: 180px; }
.lt-team-in { display: flex; align-items: center; gap: 9px; }
.lt-crest { width: 20px; height: 20px; object-fit: contain; flex-shrink: 0; }
.lt-table td.mono { font-family: var(--font-mono); font-size: 12.5px; }
.lt-table td.pts { font-weight: 800; color: var(--ink); }
.lt-live { display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: 999px; background: color-mix(in srgb, var(--acc) 14%, transparent); font-family: var(--font-mono); font-size: 11px; font-weight: 700; color: var(--acc); white-space: nowrap; }
.lt-idle { color: var(--ink-4); }

@media (max-width: 720px) {
  .lineups-grid { grid-template-columns: 1fr; }
}

/* Open Editorial Match Sheet (zero cards-in-cards) */
.match-sheet {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 28px;
  align-items: center;
}
.sheet-lead { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.sheet-kicker { font-size: 10px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--acc); }
.sheet-venue { font-family: var(--font-serif); font-size: clamp(28px, 3.6vw, 40px); font-weight: 400; line-height: 1.12; padding-bottom: 0.08em; color: var(--ink); }
.sheet-sub { font-size: 12.5px; color: var(--ink-3); }

.sheet-meta {
  margin: 0;
  padding-left: 24px;
  border-left: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sheet-meta > div { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.sheet-meta > div:last-child { border-bottom: 0; padding-bottom: 0; }
.sheet-meta dt { font-size: 11px; text-transform: uppercase; letter-spacing: 0.12em; color: var(--ink-3); flex-shrink: 0; }
.sheet-meta dd { margin: 0; font-size: 13.5px; font-weight: 600; color: var(--ink); text-align: right; }
.sheet-meta dd.mono { font-family: var(--font-mono); }
.sheet-meta dd.muted { color: var(--ink-4); font-weight: 400; font-style: italic; }

@media (max-width: 720px) {
  .match-sheet { grid-template-columns: 1fr; gap: 18px; }
  .sheet-meta { padding-left: 0; padding-top: 16px; border-left: 0; border-top: 1px solid var(--line); }
}

/* Rail / Bottom Row + Empty State */
.focus-aside { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.rail-head { display: flex; justify-content: space-between; align-items: center; padding: 0 4px; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--ink-3); }
.rail-head small { text-transform: none; letter-spacing: 0; font-weight: 400; }
.layout-rail .rail-list { display: flex; flex-direction: column; gap: 10px; }
.layout-strip .rail-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
.rail-item {
  position: relative;
  overflow: hidden;
  padding: 15px 15px 18px;
  border-radius: var(--r-lg);
  background: var(--surface);
  border: 1px solid var(--line);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 10px;
  cursor: pointer;
  transition: transform 0.2s var(--ease), border-color 0.2s var(--ease), background 0.2s var(--ease);
}
.rail-item:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--acc) 45%, var(--line)); background: var(--surface-2); }
.rail-clock { display: inline-flex; align-items: center; gap: 5px; font-family: var(--font-mono); font-size: 11px; font-weight: 700; color: var(--acc); flex-shrink: 0; }
.rail-score-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.rail-teams { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink); }
.rail-score { font-family: var(--font-mono); font-size: 14px; font-weight: 800; color: var(--acc); flex-shrink: 0; }

.rail-empty {
  padding: 26px 20px;
  border-radius: var(--r-xl);
  border: 1px dashed var(--line-strong);
  background: color-mix(in srgb, var(--surface) 60%, transparent);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
}
.layout-strip .rail-empty { flex-direction: row; justify-content: space-between; text-align: left; flex-wrap: wrap; gap: 16px; }
.rail-empty strong { font-size: 13.5px; color: var(--ink); }
.rail-empty p { margin: 0; font-size: 12.5px; color: var(--ink-3); max-width: 24ch; }

.radar-ping { position: relative; width: 34px; height: 34px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--acc) 40%, transparent); display: grid; place-items: center; margin-bottom: 4px; }
.radar-ping i { width: 8px; height: 8px; border-radius: 50%; background: var(--acc); }
.radar-ping::after { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 1px solid var(--acc); animation: radarOut 2.2s ease-out infinite; }

.rail-next { margin-top: 8px; padding: 10px 12px; width: 100%; max-width: 260px; border-radius: var(--r-md); background: var(--tint); border: 1px solid var(--line); display: flex; flex-direction: column; gap: 2px; }
.rn-label { font-family: var(--font-mono); font-size: 10px; font-weight: 700; color: var(--acc); text-transform: uppercase; letter-spacing: 0.08em; }
.rn-match { font-size: 12.5px; font-weight: 600; color: var(--ink); }

/* Upcoming */
.md-live-stage { display: flex; flex-direction: column; gap: 32px; }
.up-section { display: flex; flex-direction: column; gap: 14px; }
.up-sec-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding-top: 8px; border-top: 1px solid var(--line); }
.up-sec-title { margin: 0; font-family: var(--font-serif); font-size: clamp(26px, 3vw, 34px); font-weight: 400; line-height: 1.1; padding-bottom: 0.06em; color: var(--ink); }
.up-sec-title em { font-style: italic; color: var(--acc); }
.up-sec-count { font-family: var(--font-mono); font-size: 11px; color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.1em; }
.md-upcoming { display: flex; flex-direction: column; gap: 18px; }
.next-hero {
  position: relative;
  overflow: hidden;
  padding: clamp(24px, 3.6vw, 40px);
  border-radius: var(--r-xxl);
  background: radial-gradient(ellipse 90% 80% at 50% -15%, color-mix(in srgb, var(--acc) 16%, transparent), transparent 72%), var(--surface);
  border: 1px solid color-mix(in srgb, var(--acc) 22%, var(--line));
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.next-vs { font-family: var(--font-serif); font-style: italic; font-size: clamp(28px, 4vw, 42px); color: var(--acc); }
.next-hero.tourney {
  background: radial-gradient(ellipse 75% 95% at 50% -20%, rgba(230, 184, 92, 0.16), transparent 68%), var(--surface);
  border-color: rgba(230, 184, 92, 0.28);
}
.hero-tourney-body { display: flex; align-items: center; gap: 22px; flex-wrap: wrap; position: relative; z-index: 1; }
.hero-t-badge { width: 68px; height: 68px; border-radius: 18px; display: grid; place-items: center; background: rgba(230, 184, 92, 0.12); border: 1px solid rgba(230, 184, 92, 0.34); flex-shrink: 0; overflow: hidden; }
.hero-t-text { display: flex; flex-direction: column; gap: 4px; min-width: 0; flex: 1; }
.hero-t-text h2 { margin: 0; font-family: var(--font-serif); font-size: clamp(30px, 4vw, 46px); font-weight: 400; line-height: 1.08; padding-bottom: 0.08em; color: var(--ink); }
.hero-t-text p { margin: 0; font-size: 13.5px; color: var(--ink-2); }
.hero-t-when { margin-left: auto; text-align: right; display: flex; flex-direction: column; gap: 4px; }
.hero-t-cd { font-family: var(--font-mono); font-size: 20px; font-weight: 700; color: #e6b85c; }
.hero-t-when small { font-family: var(--font-mono); font-size: 12px; color: var(--ink-3); }

.league-pill { display: inline-flex; align-items: center; gap: 7px; min-width: 0; }
.league-pill .tile-league { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.l-badge-img { width: 18px; height: 18px; object-fit: contain; flex-shrink: 0; }
.l-badge {
  min-width: 20px; height: 18px; padding: 0 4px; border-radius: 5px;
  display: inline-grid; place-items: center;
  font-family: var(--font-mono); font-size: 8.5px; font-weight: 700;
  flex-shrink: 0;
  background: color-mix(in srgb, var(--acc) 14%, transparent);
  border: 1px solid color-mix(in srgb, var(--acc) 32%, transparent);
  color: var(--acc);
}
.l-badge.gold {
  background: rgba(230, 184, 92, 0.14);
  border-color: rgba(230, 184, 92, 0.36);
  color: #e6b85c;
}
.l-badge.lg { width: 100%; height: 100%; border-radius: 0; font-size: 12px; border: 0; background: transparent; padding: 0; }
.l-badge.xl { width: 68px; height: 68px; border-radius: 18px; font-size: 17px; border: 0; background: transparent; }
.tk-chip.tourney { border-color: rgba(230, 184, 92, 0.34); background: rgba(230, 184, 92, 0.08); }
.tk-chip.tourney .tk-status { background: rgba(230, 184, 92, 0.2); color: #e6b85c; }
.tk-fb.gold { background: rgba(230, 184, 92, 0.16); color: #e6b85c; }
.type-tag {
  font-family: var(--font-mono); font-size: 9.5px; font-weight: 700;
  letter-spacing: 0.08em; text-transform: uppercase;
  padding: 2px 7px; border-radius: 999px;
  background: rgba(230, 184, 92, 0.14); color: #e6b85c;
  border: 1px solid rgba(230, 184, 92, 0.28);
  flex-shrink: 0;
}

.up-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 12px; }
.up-card {
  position: relative;
  overflow: hidden;
  padding: 16px 18px;
  border-radius: var(--r-lg);
  background:
    radial-gradient(ellipse 75% 110% at 0% 50%, color-mix(in srgb, var(--hc, var(--acc)) 20%, transparent), transparent 64%),
    radial-gradient(ellipse 75% 110% at 100% 50%, color-mix(in srgb, var(--ac, var(--acc)) 20%, transparent), transparent 64%),
    var(--surface);
  border: 1px solid color-mix(in srgb, var(--hc, var(--acc)) 20%, var(--line));
  display: flex;
  flex-direction: column;
  gap: 14px;
  animation: mdRise 0.4s cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: calc(var(--i) * 45ms);
  transition: transform 0.2s var(--ease), border-color 0.2s var(--ease), box-shadow 0.2s var(--ease);
}
.up-card:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--hc, var(--acc)) 50%, var(--line));
  box-shadow: 0 14px 36px -18px color-mix(in srgb, var(--hc, var(--acc)) 40%, transparent);
}
.up-split-wm { position: absolute; inset: 0; pointer-events: none; overflow: hidden; opacity: 0.16; }
.up-split-wm .wm-l { position: absolute; width: 120px; height: 120px; object-fit: contain; left: -18px; top: 50%; transform: translateY(-50%); filter: blur(1px) saturate(1.25); }
.up-split-wm .wm-r { position: absolute; width: 120px; height: 120px; object-fit: contain; right: -18px; top: 50%; transform: translateY(-50%); filter: blur(1px) saturate(1.25); }
.up-t-wm { position: absolute; width: 140px; height: 140px; object-fit: contain; left: 50%; top: 50%; transform: translate(-50%, -50%); opacity: 0.1; pointer-events: none; }
.up-card > :not(.up-split-wm):not(.up-t-wm) { position: relative; z-index: 1; }
.clickable { cursor: pointer; }
.linkable { cursor: pointer; transition: color 0.2s ease; }
.linkable:hover .tile-league, .linkable:hover .poster-team { color: var(--acc); }
.up-card.tourney {
  background: radial-gradient(ellipse 90% 90% at 100% 0%, rgba(230, 184, 92, 0.11), transparent 65%), var(--surface);
  border-color: rgba(230, 184, 92, 0.22);
}
.up-card.tourney:hover { border-color: rgba(230, 184, 92, 0.45); }
.up-cd { font-family: var(--font-mono); font-size: 11px; font-weight: 700; color: var(--acc); flex-shrink: 0; }
.up-cd.gold { color: #e6b85c; }

.poster-match {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: start;
  gap: 10px;
  text-align: center;
  padding: 6px 0;
  flex: 1;
}
.poster-side { display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 0; }
.poster-crest-well {
  width: 44px; height: 44px;
  display: grid; place-items: center;
  background: transparent;
  border: 0;
  padding: 0;
}
.poster-crest { width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.45)); }
.poster-crest-well .crest-fb { font-family: var(--font-mono); font-size: 13px; font-weight: 800; color: var(--hc, var(--ink)); letter-spacing: 0.04em; }
.poster-side:last-child .poster-crest-well .crest-fb { color: var(--ac, var(--ink)); }
.poster-team { font-size: 13px; font-weight: 600; line-height: 1.25; color: var(--ink); word-break: break-word; }
.poster-vs { font-family: var(--font-serif); font-style: italic; font-size: 22px; color: var(--acc); padding-top: 7px; }

.poster-tourney {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  padding: 4px 0;
  flex: 1;
  justify-content: center;
}
.poster-t-badge {
  width: 48px; height: 48px;
  display: grid; place-items: center;
  background: transparent;
  border: 0;
  overflow: visible;
}
.poster-t-badge .poster-crest { padding: 0; }
.poster-t-badge .l-badge.lg { font-size: 15px; letter-spacing: 0.08em; }
.poster-t-title { font-family: var(--font-serif); font-size: 21px; font-weight: 400; line-height: 1.15; padding-bottom: 0.06em; color: var(--ink); }
.poster-t-sub { font-size: 12px; color: var(--ink-3); }

.up-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
}
.up-when { font-family: var(--font-mono); font-size: 11px; color: var(--ink-3); }

/* Transitions */
.md-stage-enter-active, .md-stage-leave-active { transition: opacity 0.28s var(--ease), transform 0.32s var(--ease); }
.md-stage-enter-from { opacity: 0; transform: translateY(14px) scale(0.985); }
.md-stage-leave-to { opacity: 0; transform: translateY(-10px) scale(0.99); }

.md-layout-enter-active, .md-layout-leave-active { transition: opacity 0.24s var(--ease), transform 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
.md-layout-enter-from { opacity: 0; transform: translateY(12px) scale(0.99); }
.md-layout-leave-to { opacity: 0; transform: translateY(-8px) scale(0.99); }

.md-card-swap-enter-active, .md-card-swap-leave-active { transition: opacity 0.22s var(--ease), transform 0.28s var(--ease); }
.md-card-swap-enter-from { opacity: 0; transform: scale(0.97) translateY(12px); }
.md-card-swap-leave-to { opacity: 0; transform: scale(1.015) translateY(-8px); }

.md-tab-swap-enter-active, .md-tab-swap-leave-active { transition: opacity 0.18s ease, transform 0.22s var(--ease); }
.md-tab-swap-enter-from { opacity: 0; transform: translateY(8px); }
.md-tab-swap-leave-to { opacity: 0; transform: translateY(-6px); }

.md-title-fade-enter-active, .md-title-fade-leave-active,
.md-fade-enter-active, .md-fade-leave-active { transition: opacity 0.2s ease; }
.md-title-fade-enter-from, .md-title-fade-leave-to,
.md-fade-enter-from, .md-fade-leave-to { opacity: 0; }

.md-rail-move { transition: transform 0.3s var(--ease); }
.md-rail-enter-active, .md-rail-leave-active { transition: opacity 0.22s ease, transform 0.25s var(--ease); }
.md-rail-enter-from, .md-rail-leave-to { opacity: 0; transform: translateX(14px); }

@keyframes mdRise { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
@keyframes mdPulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.85); } }
@keyframes mdSpin { to { transform: rotate(360deg); } }
@keyframes eqPulse { from { height: 22%; } to { height: 100%; } }
@keyframes mdScroll { from { transform: translateX(0); } to { transform: translateX(-50%); } }
@keyframes radarOut { 0% { transform: scale(0.6); opacity: 0.7; } 100% { transform: scale(1.55); opacity: 0; } }
@keyframes scorePop { 0% { transform: scale(1); } 30% { transform: scale(1.22); text-shadow: 0 0 26px var(--acc); } 100% { transform: scale(1); } }

@media (max-width: 960px) {
  .md-focus.layout-rail { grid-template-columns: minmax(0, 1fr); }
  .layout-rail .rail-list { flex-direction: row; overflow-x: auto; padding-bottom: 6px; }
  .layout-rail .rail-item { min-width: 220px; flex-shrink: 0; }
}
</style>
