<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { fetchEventDetail } from '@services/sports/hubs.service'
import type { EventDetailPayload } from '@/types/sports/hubs'

const route = useRoute()
const detail = ref<EventDetailPayload | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const tab = ref<'overview' | 'stats' | 'lineups' | 'table' | 'h2h' | 'leaderboard'>('overview')
const homeColor = ref('#4fc3b4')
const awayColor = ref('#9fb6b3')

const ev = computed(() => detail.value?.event ?? null)
const isTourney = computed(() => detail.value?.mode === 'tournament')
const isFinished = computed(() => Boolean(ev.value && !ev.value.is_live && ev.value.home_score != null && ev.value.away_score != null))
const hasStats = computed(() => Boolean(detail.value?.live.stats.length))
const hasLineups = computed(() => Boolean(detail.value?.live.lineups?.home.length || detail.value?.live.lineups?.away.length))
const hasTable = computed(() => Boolean(detail.value?.standings?.rows.length))
const hasH2h = computed(() => Boolean(detail.value?.h2h.length))
const hasLeaderboard = computed(() => Boolean(detail.value?.leaderboard.length))
const hasSets = computed(() => Boolean(detail.value?.sets.length))

const homeStanding = computed(() => {
  const name = ev.value?.home_team?.toLowerCase()
  if (!name) return null
  return detail.value?.standings?.rows.find((r) => r.team.toLowerCase() === name) ?? null
})
const awayStanding = computed(() => {
  const name = ev.value?.away_team?.toLowerCase()
  if (!name) return null
  return detail.value?.standings?.rows.find((r) => r.team.toLowerCase() === name) ?? null
})

function abbr(name: string | null | undefined): string {
  if (!name) return '—'
  return name.slice(0, 3).toUpperCase()
}

function fmtDate(iso: string | null): string {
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
  if (!iso) return ''
  const diff = new Date(iso).getTime() - Date.now()
  if (diff <= 0) return ''
  const mins = Math.floor(diff / 60000)
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  if (d > 0) return `Kickoff in ${d}d ${h}h`
  if (h > 0) return `Kickoff in ${h}h ${mins % 60}m`
  return `Kickoff in ${mins}m`
}

async function sampleColor(url: string | null | undefined, name: string | null | undefined, fallback: string): Promise<string> {
  const n = (name ?? '').toLowerCase()
  if (/lille|arsenal|liverpool|barcelona|bayern|man united|england/.test(n)) return '#e5484d'
  if (/le havre|chelsea|man city|psg|scotland|france/.test(n)) return '#3b82f6'
  if (/australia|wallabies|dortmund/.test(n)) return '#f4c542'
  if (/ireland|springboks|south africa/.test(n)) return '#2ea043'
  if (!url) return fallback
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 24
        canvas.height = 24
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve(fallback)
        ctx.drawImage(img, 0, 0, 24, 24)
        const d = ctx.getImageData(0, 0, 24, 24).data
        let r = 0, g = 0, b = 0, count = 0
        for (let i = 0; i < d.length; i += 4) {
          if ((d[i + 3] ?? 0) < 160) continue
          const pr = d[i] ?? 0, pg = d[i + 1] ?? 0, pb = d[i + 2] ?? 0
          if (Math.max(pr, pg, pb) - Math.min(pr, pg, pb) < 32) continue
          r += pr; g += pg; b += pb; count++
        }
        resolve(count ? `rgb(${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)})` : fallback)
      } catch {
        resolve(fallback)
      }
    }
    img.onerror = () => resolve(fallback)
    img.src = url
  })
}

let loadReqId = 0

async function load(id: number): Promise<void> {
  const reqId = ++loadReqId
  loading.value = true
  error.value = null
  try {
    const data = await fetchEventDetail(id)
    if (reqId !== loadReqId) return
    detail.value = data
    const [hc, ac] = await Promise.all([
      sampleColor(data.event.home_badge_url, data.event.home_team, '#4fc3b4'),
      sampleColor(data.event.away_badge_url, data.event.away_team, '#7fa6d9'),
    ])
    if (reqId !== loadReqId) return
    homeColor.value = hc
    awayColor.value = ac
    if (data.mode === 'tournament' && data.leaderboard.length) tab.value = 'leaderboard'
    else if (data.live.stats.length) tab.value = 'stats'
    else tab.value = 'overview'
  } catch {
    if (reqId !== loadReqId) return
    error.value = 'Could not load event details.'
    detail.value = null
  } finally {
    if (reqId === loadReqId) loading.value = false
  }
}

watch(
  () => Number(route.params.id),
  (id) => {
    if (Number.isFinite(id) && id > 0) void load(id)
  },
  { immediate: true },
)
</script>

<template>
  <div class="event-page" :style="{ '--home-c': homeColor, '--away-c': awayColor }">
    <div v-if="loading" class="state-box">
      <span class="loader-ring" />
      <span>Loading event center…</span>
    </div>

    <div v-else-if="error || !ev" class="state-box">
      <strong>{{ error || 'Event not found' }}</strong>
      <div class="state-actions">
        <button v-if="error" type="button" class="retry-btn" @click="load(Number(route.params.id))">Retry</button>
        <RouterLink to="/sports/matchday" class="back-link">← Return to Matchday</RouterLink>
      </div>
    </div>

    <template v-else>
      <Teleport to="body">
        <div class="hub-aurora" :style="{ '--home-c': homeColor, '--away-c': awayColor }" aria-hidden="true">
          <div class="hub-blob left" :class="{ gold: isTourney }" />
          <div class="hub-blob right" :class="{ gold: isTourney }" />
          <div v-if="!isTourney" class="hero-wm-split">
            <img v-if="ev.home_badge_url" :src="ev.home_badge_url" alt="" class="hwm-l" />
            <img v-if="ev.away_badge_url" :src="ev.away_badge_url" alt="" class="hwm-r" />
          </div>
          <img v-else-if="ev.league_badge_url" :src="ev.league_badge_url" alt="" class="hwm-t" />
        </div>
      </Teleport>

      <!-- Open Floating Dual-Color Poster Hero -->
      <section class="bleed-hero" :class="{ tourney: isTourney }">
        <svg v-if="!isTourney" class="pitch-wm" viewBox="0 0 800 320" fill="none" aria-hidden="true">
          <line x1="400" y1="0" x2="400" y2="320" stroke="currentColor" stroke-width="1" />
          <circle cx="400" cy="160" r="88" stroke="currentColor" stroke-width="1" />
          <circle cx="400" cy="160" r="4" fill="currentColor" />
        </svg>

        <div class="hero-top-bar">
          <RouterLink to="/sports/matchday" class="back-link">← Matchday</RouterLink>
          <RouterLink
            v-if="ev.sports_league_id"
            :to="`/sports/leagues/${ev.sports_league_id}`"
            class="league-pill"
          >
            <img v-if="ev.league_badge_url" :src="ev.league_badge_url" alt="" class="lp-img" />
            <span>{{ ev.league_name || ev.sport_slug }}</span>
          </RouterLink>
          <span v-else class="league-pill static">{{ ev.league_name || ev.sport_slug }}</span>
        </div>

        <div v-if="!isTourney" class="match-stage">
          <RouterLink
            v-if="ev.home_team"
            :to="`/sports/teams/${encodeURIComponent(ev.home_team)}`"
            class="side-link"
          >
            <div class="crest-stage home">
              <img v-if="ev.home_badge_url" :src="ev.home_badge_url" alt="" class="crest" />
              <span v-else class="crest-fb">{{ abbr(ev.home_team) }}</span>
            </div>
            <span class="team-title">{{ ev.home_team }}</span>
            <span v-if="homeStanding" class="pos-sub mono">#{{ homeStanding.rank }} · {{ homeStanding.points }} pts</span>
            <div v-if="detail?.form.home.length" class="form-row">
              <span v-for="(f, i) in detail.form.home" :key="i" class="form-pill" :class="f.result.toLowerCase()">{{ f.result }}</span>
            </div>
          </RouterLink>

          <div class="center-stage">
            <span class="status-tag" :class="{ live: ev.is_live, ft: isFinished }">
              {{ ev.is_live ? (ev.live_clock || 'LIVE') : isFinished ? 'FULL TIME' : (countdown(ev.starts_at) || 'UPCOMING') }}
            </span>
            <span class="big-score">
              {{ ev.home_score != null && ev.away_score != null ? `${ev.home_score}–${ev.away_score}` : 'VS' }}
            </span>
            <span class="when-sub mono">{{ fmtDate(ev.starts_at) }}</span>
            <span v-if="ev.venue || ev.country" class="venue-sub">{{ [ev.venue, ev.country].filter(Boolean).join(' · ') }}</span>
          </div>

          <RouterLink
            v-if="ev.away_team"
            :to="`/sports/teams/${encodeURIComponent(ev.away_team)}`"
            class="side-link"
          >
            <div class="crest-stage away">
              <img v-if="ev.away_badge_url" :src="ev.away_badge_url" alt="" class="crest" />
              <span v-else class="crest-fb">{{ abbr(ev.away_team) }}</span>
            </div>
            <span class="team-title">{{ ev.away_team }}</span>
            <span v-if="awayStanding" class="pos-sub mono">#{{ awayStanding.rank }} · {{ awayStanding.points }} pts</span>
            <div v-if="detail?.form.away.length" class="form-row">
              <span v-for="(f, i) in detail.form.away" :key="i" class="form-pill" :class="f.result.toLowerCase()">{{ f.result }}</span>
            </div>
          </RouterLink>
        </div>

        <div v-else class="tourney-stage">
          <div class="crest-stage gold">
            <img v-if="ev.league_badge_url" :src="ev.league_badge_url" alt="" class="crest" />
            <span v-else class="crest-fb gold">{{ abbr(ev.league_name || ev.sport_slug) }}</span>
          </div>
          <div class="t-copy">
            <span class="status-tag gold">{{ ev.is_live ? 'IN PLAY' : 'TOURNAMENT' }}</span>
            <h1>{{ ev.name }}</h1>
            <p>{{ [ev.venue, ev.country].filter(Boolean).join(' · ') || ev.league_name || ev.sport_slug }}</p>
            <small class="mono">{{ fmtDate(ev.starts_at) }}</small>
          </div>
        </div>
      </section>

      <!-- Open Tabs directly on canvas -->
      <nav class="open-tabs" aria-label="Event sections">
        <button type="button" :class="{ active: tab === 'overview' }" @click="tab = 'overview'">Overview</button>
        <button v-if="hasLeaderboard" type="button" :class="{ active: tab === 'leaderboard' }" @click="tab = 'leaderboard'">Leaderboard</button>
        <button v-if="hasStats" type="button" :class="{ active: tab === 'stats' }" @click="tab = 'stats'">Stats &amp; timeline</button>
        <button v-if="hasLineups" type="button" :class="{ active: tab === 'lineups' }" @click="tab = 'lineups'">Lineups</button>
        <button v-if="hasTable" type="button" :class="{ active: tab === 'table' }" @click="tab = 'table'">Table</button>
        <button v-if="hasH2h" type="button" :class="{ active: tab === 'h2h' }" @click="tab = 'h2h'">Head-to-head</button>
      </nav>

      <!-- Seamless Open Body -->
      <section class="open-stage">
        <Transition name="hub-tab" mode="out-in">
        <!-- OVERVIEW: Tale of the Tape + Editorial Match Sheet -->
        <div v-if="tab === 'overview'" key="overview" class="overview-stack">
          <div v-if="!isTourney && (homeStanding || awayStanding)" class="tape-section">
            <div class="tape-head">Tale of the tape</div>
            <div class="tape-row">
              <b class="mono home-c">{{ homeStanding ? `#${homeStanding.rank}` : '—' }}</b>
              <span>League position</span>
              <b class="mono away-c">{{ awayStanding ? `#${awayStanding.rank}` : '—' }}</b>
            </div>
            <div class="tape-row">
              <b class="mono home-c">{{ homeStanding?.points ?? '—' }}</b>
              <span>Points</span>
              <b class="mono away-c">{{ awayStanding?.points ?? '—' }}</b>
            </div>
            <div class="tape-row">
              <b class="mono home-c">{{ homeStanding?.played ?? '—' }}</b>
              <span>Played</span>
              <b class="mono away-c">{{ awayStanding?.played ?? '—' }}</b>
            </div>
            <div class="tape-row">
              <b class="mono home-c">{{ homeStanding ? (homeStanding.gd > 0 ? `+${homeStanding.gd}` : homeStanding.gd) : '—' }}</b>
              <span>Goal difference</span>
              <b class="mono away-c">{{ awayStanding ? (awayStanding.gd > 0 ? `+${awayStanding.gd}` : awayStanding.gd) : '—' }}</b>
            </div>
          </div>

          <div v-if="!isTourney && (detail?.splits?.home || detail?.splits?.away)" class="tape-section">
            <div class="tape-head">Form &amp; season splits</div>
            <div class="tape-row">
              <b class="mono home-c">{{ detail?.splits?.home ? `${detail.splits.home.wins}W–${detail.splits.home.draws}D–${detail.splits.home.losses}L` : '—' }}</b>
              <span>Recent record</span>
              <b class="mono away-c">{{ detail?.splits?.away ? `${detail.splits.away.wins}W–${detail.splits.away.draws}D–${detail.splits.away.losses}L` : '—' }}</b>
            </div>
            <div class="tape-row">
              <b class="mono home-c">{{ detail?.splits?.home?.avg_gf ?? '—' }}</b>
              <span>Avg scored</span>
              <b class="mono away-c">{{ detail?.splits?.away?.avg_gf ?? '—' }}</b>
            </div>
            <div class="tape-row">
              <b class="mono home-c">{{ detail?.splits?.home?.clean_sheets ?? '—' }}</b>
              <span>Clean sheets</span>
              <b class="mono away-c">{{ detail?.splits?.away?.clean_sheets ?? '—' }}</b>
            </div>
            <div class="tape-row">
              <b class="mono home-c">{{ detail?.splits?.home?.streak ?? '—' }}</b>
              <span>Streak</span>
              <b class="mono away-c">{{ detail?.splits?.away?.streak ?? '—' }}</b>
            </div>
          </div>

          <dl class="meta-strip">
            <div><dt>{{ ev.sport_slug === 'golf' ? 'Course' : 'Venue' }}</dt><dd>{{ detail?.live.venue || ev.venue || 'TBC' }}</dd></div>
            <div><dt>Country</dt><dd>{{ ev.country || '—' }}</dd></div>
            <div v-if="!isTourney && ev.sport_slug !== 'golf'"><dt>Referee</dt><dd>{{ detail?.live.referee || 'Awaiting feed' }}</dd></div>
            <div v-if="detail?.live.attendance || (!isTourney && ev.sport_slug !== 'golf')"><dt>Attendance</dt><dd class="mono">{{ detail?.live.attendance ? detail.live.attendance.toLocaleString() : 'Awaiting feed' }}</dd></div>
            <div><dt>{{ isTourney ? 'Tour' : 'Competition' }}</dt><dd>{{ ev.league_name || ev.sport_slug }}</dd></div>
          </dl>

          <div v-if="hasSets" class="sets-wrap">
            <div class="tape-head">Set scores</div>
            <table class="mini-table">
              <tbody>
                <tr v-for="(s, i) in detail?.sets" :key="i" :class="{ winner: s.winner }">
                  <td class="left strong">{{ s.player }}</td>
                  <td v-for="(val, j) in s.sets" :key="j" class="mono">{{ val }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p v-else-if="detail?.live.note && !homeStanding && !awayStanding" class="muted-note">{{ detail.live.note }}</p>
        </div>

        <!-- LEADERBOARD -->
        <div v-else-if="tab === 'leaderboard'" key="leaderboard" class="table-scroll">
          <table class="mini-table">
            <thead>
              <tr><th>#</th><th class="left">Player</th><th>Score</th><th>Rounds</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in detail?.leaderboard" :key="r.rank + r.name">
                <td class="mono muted">{{ r.rank }}</td>
                <td class="left strong">{{ r.name }}</td>
                <td class="mono gold">{{ r.score }}</td>
                <td class="mono muted">{{ r.rounds.join(' · ') || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- STATS & TIMELINE -->
        <div v-else-if="tab === 'stats'" key="stats" class="stats-split">
          <div class="stat-col">
            <div v-for="s in detail?.live.stats" :key="s.label" class="stat-row">
              <div class="stat-head">
                <b class="mono home-c">{{ s.display_home }}</b>
                <span>{{ s.label }}</span>
                <b class="mono away-c">{{ s.display_away }}</b>
              </div>
              <div class="bar-track">
                <i class="b-home" :style="{ width: `${((s.home ?? 0) / Math.max(1, (s.home ?? 0) + (s.away ?? 0))) * 100}%` }" />
              </div>
            </div>
          </div>
          <ul v-if="detail?.live.timeline.length" class="tl-list">
            <li v-for="(t, i) in detail.live.timeline" :key="i">
              <span class="tl-min mono">{{ t.time }}</span>
              <span>{{ t.text }}</span>
            </li>
          </ul>
        </div>

        <!-- LINEUPS (CLICKABLE PLAYERS!) -->
        <div v-else-if="tab === 'lineups'" key="lineups" class="lu-grid">
          <div>
            <h3 class="lu-head home-c">{{ ev.home_team }}</h3>
            <RouterLink
              v-for="(p, i) in detail?.live.lineups?.home"
              :key="i"
              :to="`/sports/teams/${encodeURIComponent(p.name)}`"
              class="lu-row"
            >
              <span class="mono muted">{{ p.jersey || '·' }}</span>
              <span class="strong">{{ p.name }}</span>
              <small class="pos-pill">{{ p.position }}</small>
            </RouterLink>
          </div>
          <div>
            <h3 class="lu-head away-c">{{ ev.away_team }}</h3>
            <RouterLink
              v-for="(p, i) in detail?.live.lineups?.away"
              :key="i"
              :to="`/sports/teams/${encodeURIComponent(p.name)}`"
              class="lu-row"
            >
              <span class="mono muted">{{ p.jersey || '·' }}</span>
              <span class="strong">{{ p.name }}</span>
              <small class="pos-pill">{{ p.position }}</small>
            </RouterLink>
          </div>
        </div>

        <!-- TABLE -->
        <div v-else-if="tab === 'table'" key="table" class="table-scroll">
          <table class="mini-table">
            <thead>
              <tr><th>#</th><th class="left">Team</th><th>P</th><th>GD</th><th>Pts</th></tr>
            </thead>
            <tbody>
              <tr v-for="(r, idx) in detail?.standings?.rows" :key="r.team" :class="{ focused: r.is_focused, top4: idx < 4 }">
                <td class="mono muted rank-cell">{{ r.rank }}</td>
                <td class="left">
                  <RouterLink :to="`/sports/teams/${encodeURIComponent(r.team)}`" class="team-inline">
                    <img v-if="r.badge_url" :src="r.badge_url" alt="" class="t-crest" />
                    <span v-else class="mini-fb">{{ abbr(r.team) }}</span>
                    <span>{{ r.team }}</span>
                  </RouterLink>
                </td>
                <td class="mono">{{ r.played }}</td>
                <td class="mono">{{ r.gd > 0 ? `+${r.gd}` : r.gd }}</td>
                <td class="mono strong">{{ r.points }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- H2H -->
        <div v-else-if="tab === 'h2h'" key="h2h" class="ledger-list">
          <div v-if="detail?.h2h_summary && detail.h2h_summary.played > 0" class="h2h-summary">
            <div class="h2h-sum-head">
              <b class="mono home-c">{{ detail.h2h_summary.home_wins }} {{ ev.home_team }} wins</b>
              <span class="mono muted">{{ detail.h2h_summary.draws }} draws · avg {{ detail.h2h_summary.avg_goals }}/g</span>
              <b class="mono away-c">{{ detail.h2h_summary.away_wins }} {{ ev.away_team }} wins</b>
            </div>
            <div class="h2h-bar">
              <i class="hb-home" :style="{ width: `${(detail.h2h_summary.home_wins / detail.h2h_summary.played) * 100}%` }" />
              <i class="hb-draw" :style="{ width: `${(detail.h2h_summary.draws / detail.h2h_summary.played) * 100}%` }" />
              <i class="hb-away" :style="{ width: `${(detail.h2h_summary.away_wins / detail.h2h_summary.played) * 100}%` }" />
            </div>
          </div>
          <RouterLink v-for="m in detail?.h2h" :key="m.id" :to="`/sports/events/${m.id}`" class="h2h-row">
            <span class="mono muted">{{ m.event_date }}</span>
            <span class="h2h-teams">
              <span class="mini-fb">{{ abbr(m.home_team) }}</span>
              <strong>{{ m.home_team }}</strong>
              <span class="score-pill mono">{{ m.home_score }}–{{ m.away_score }}</span>
              <strong>{{ m.away_team }}</strong>
              <span class="mini-fb">{{ abbr(m.away_team) }}</span>
            </span>
            <span class="muted">→</span>
          </RouterLink>
        </div>
        </Transition>
      </section>
    </template>
  </div>
</template>

<style scoped>
.event-page { display: flex; flex-direction: column; gap: 22px; padding-bottom: 64px; }
.state-box { min-height: 40vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--ink-3); }
.loader-ring { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--acc); animation: spin 0.8s linear infinite; }
.state-actions { display: flex; align-items: center; gap: 14px; }
.retry-btn { border: 1px solid var(--line-strong); background: var(--tint); color: var(--ink); border-radius: 999px; padding: 7px 16px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
.retry-btn:hover { border-color: var(--acc); color: var(--acc); }

/* Full-Bleed Dual-Color Poster Hero */
.bleed-hero {
  animation: hubFade 0.35s cubic-bezier(0.22, 1, 0.36, 1) both;
  position: relative;
  z-index: 1;
  padding: 8px 0 36px;
  background: transparent;
  border: 0;
}
.bleed-hero.tourney { background: transparent; }
.pitch-wm { position: absolute; inset: 0; width: 100%; height: 100%; color: var(--ink); opacity: 0.05; pointer-events: none; }
.hero-top-bar { position: relative; z-index: 1; max-width: 1240px; margin: 0 auto 24px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.back-link { font-size: 12.5px; font-weight: 600; color: var(--ink-2); text-decoration: none; }
.back-link:hover { color: var(--acc); }
.league-pill { display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 999px; background: color-mix(in srgb, var(--amb) 55%, transparent); border: 1px solid var(--line); font-size: 12px; font-weight: 600; color: var(--ink); text-decoration: none; }
.league-pill:not(.static):hover { border-color: var(--acc); color: var(--acc); }
.lp-img { width: 18px; height: 18px; object-fit: contain; }

.match-stage { position: relative; z-index: 1; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 24px; max-width: 1040px; margin: 0 auto; text-align: center; }
.side-link { display: flex; flex-direction: column; align-items: center; gap: 10px; text-decoration: none; color: inherit; }
.side-link:hover .team-title { color: var(--acc); }
.crest-stage { width: clamp(78px, 9vw, 108px); height: clamp(78px, 9vw, 108px); display: grid; place-items: center; background: transparent; border: 0; padding: 0; }
.crest-stage.home .crest { filter: drop-shadow(0 12px 28px color-mix(in srgb, var(--home-c) 55%, rgba(0, 0, 0, 0.55))); }
.crest-stage.away .crest { filter: drop-shadow(0 12px 28px color-mix(in srgb, var(--away-c) 55%, rgba(0, 0, 0, 0.55))); }
.crest-stage.gold .crest { filter: drop-shadow(0 12px 28px rgba(230, 184, 92, 0.45)); }
.crest { width: 100%; height: 100%; object-fit: contain; }
.crest-fb { font-family: var(--font-mono); font-size: 16px; font-weight: 800; color: var(--ink); }
.crest-fb.gold { color: #e6b85c; }
.team-title { font-family: var(--font-serif); font-size: clamp(26px, 3.6vw, 40px); line-height: 1.05; padding-bottom: 0.06em; color: var(--ink); transition: color 0.18s ease; }
.pos-sub { font-size: 11px; color: var(--ink-3); }
.form-row { display: inline-flex; gap: 4px; }
.form-pill { width: 18px; height: 18px; border-radius: 5px; display: grid; place-items: center; font-family: var(--font-mono); font-size: 9.5px; font-weight: 800; }
.form-pill.w { background: rgba(46, 160, 67, 0.22); color: #56d364; }
.form-pill.d { background: var(--tint-2); color: var(--ink-3); }
.form-pill.l { background: rgba(248, 81, 73, 0.2); color: #ff7b72; }

.center-stage { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.status-tag { font-family: var(--font-mono); font-size: 10px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; padding: 4px 10px; border-radius: 999px; background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--acc); }
.status-tag.ft { background: var(--tint-2); color: var(--ink-2); }
.status-tag.gold { background: rgba(230, 184, 92, 0.18); color: #e6b85c; width: fit-content; }
.big-score { font-family: var(--font-mono); font-size: clamp(38px, 6vw, 62px); font-weight: 800; color: var(--ink); line-height: 1; letter-spacing: -0.02em; }
.when-sub { font-size: 12px; color: var(--ink-2); }
.venue-sub { font-size: 12px; color: var(--ink-3); }

.tourney-stage { position: relative; z-index: 1; display: flex; align-items: center; gap: 24px; max-width: 1040px; margin: 0 auto; flex-wrap: wrap; }
.t-copy { display: flex; flex-direction: column; gap: 6px; }
.t-copy h1 { margin: 0; font-family: var(--font-serif); font-size: clamp(36px, 5vw, 56px); font-weight: 400; line-height: 1.02; padding-bottom: 0.06em; }
.t-copy p { margin: 0; font-size: 14px; color: var(--ink-2); }
.t-copy small { font-size: 12px; color: var(--ink-3); }

/* Open Tabs */
.open-tabs { display: flex; gap: 28px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
.open-tabs button { position: relative; border: 0; background: transparent; padding: 12px 0 14px; font-size: 13.5px; font-weight: 600; color: var(--ink-3); cursor: pointer; white-space: nowrap; }
.open-tabs button:hover { color: var(--ink-2); }
.open-tabs button.active { color: var(--ink); }
.open-tabs button.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--acc); border-radius: 2px; }

/* Open Body */
.overview-stack { display: flex; flex-direction: column; gap: 28px; }
.tape-head { font-family: var(--font-mono); font-size: 10.5px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--acc); margin-bottom: 12px; }
.tape-row { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.tape-row span { color: var(--ink-3); font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.08em; }
.tape-row b:first-child { text-align: left; font-size: 18px; }
.tape-row b:last-child { text-align: right; font-size: 18px; }

.meta-strip { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 18px 24px; padding-top: 4px; }
.meta-strip > div { display: flex; flex-direction: column; gap: 4px; }
.meta-strip dt { font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--ink-3); }
.meta-strip dd { margin: 0; font-size: 14.5px; font-weight: 600; color: var(--ink); }
.muted-note { margin: 0; font-size: 13px; color: var(--ink-3); }

.table-scroll { overflow-x: auto; }
.mini-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.mini-table th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em; color: var(--ink-3); padding: 8px 10px 12px; border-bottom: 1px solid var(--line); text-align: center; }
.mini-table td { padding: 12px 10px; border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent); text-align: center; color: var(--ink-2); }
.mini-table tbody tr:hover td { background: var(--tint); }
.mini-table tbody tr.top4 td.rank-cell { box-shadow: inset 3px 0 0 var(--acc); }
.mini-table tbody tr.focused td { background: color-mix(in srgb, var(--acc) 10%, transparent); color: var(--ink); }
.mini-table .left { text-align: left; }
.team-inline { display: inline-flex; align-items: center; gap: 9px; color: var(--ink); text-decoration: none; font-weight: 600; }
.team-inline:hover { color: var(--acc); }
.t-crest { width: 22px; height: 22px; object-fit: contain; }
.mini-fb { width: 22px; height: 22px; border-radius: 6px; display: inline-grid; place-items: center; background: var(--tint-2); border: 1px solid var(--line); font-family: var(--font-mono); font-size: 8.5px; font-weight: 800; color: var(--ink-2); flex-shrink: 0; }

.stats-split { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 32px; }
.stat-row { margin-bottom: 16px; }
.stat-head { display: flex; justify-content: space-between; font-size: 12.5px; margin-bottom: 7px; }
.bar-track { height: 6px; border-radius: 999px; background: color-mix(in srgb, var(--away-c) 35%, var(--tint-2)); overflow: hidden; }
.b-home { display: block; height: 100%; background: var(--home-c); border-radius: 999px; }
.tl-list { list-style: none; margin: 0; padding: 0; }
.tl-list li { display: flex; gap: 12px; font-size: 13.5px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.tl-min { color: var(--acc); font-weight: 700; min-width: 38px; }

.lu-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 32px; }
.lu-head { margin: 0 0 10px; font-family: var(--font-mono); font-size: 11px; text-transform: uppercase; letter-spacing: 0.14em; }
.lu-row { display: grid; grid-template-columns: 30px 1fr auto; align-items: center; gap: 10px; padding: 10px 6px; border-bottom: 1px solid var(--line); font-size: 13.5px; color: var(--ink); text-decoration: none; transition: background 0.15s ease; }
.lu-row:hover { background: var(--tint); }
.pos-pill { font-family: var(--font-mono); font-size: 10px; color: var(--ink-3); text-transform: uppercase; }

.ledger-list { display: flex; flex-direction: column; }
.h2h-summary {
  padding: 14px 0 18px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.h2h-sum-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 12.5px; flex-wrap: wrap; }
.h2h-bar { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: var(--tint); }
.hb-home { background: var(--home-c, var(--acc)); height: 100%; }
.hb-draw { background: var(--ink-3); opacity: 0.45; height: 100%; }
.hb-away { background: var(--away-c, #94a3b8); height: 100%; }

.h2h-row { display: grid; grid-template-columns: 100px 1fr auto; align-items: center; gap: 14px; padding: 14px 8px; border-bottom: 1px solid var(--line); text-decoration: none; color: var(--ink); font-size: 13.5px; transition: background 0.15s ease; }
.h2h-row:hover { background: var(--tint); }
.h2h-teams { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.score-pill { padding: 3px 10px; border-radius: 999px; background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--acc); font-size: 12.5px; font-weight: 800; }

.home-c { color: var(--home-c); }
.away-c { color: var(--away-c); }
.gold { color: #e6b85c; }
.mono { font-family: var(--font-mono); }
.strong { font-weight: 700; color: var(--ink); }
.muted { color: var(--ink-3); }
.open-tabs, .open-stage { position: relative; z-index: 1; }
.hub-aurora { position: fixed; inset: -10% 0 -25%; pointer-events: none; z-index: 0; overflow: hidden; }
.hub-blob { position: absolute; border-radius: 50%; filter: blur(100px); opacity: 0.34; }
.hub-blob.left { width: 520px; height: 520px; background: var(--home-c); top: -120px; left: -60px; }
.hub-blob.right { width: 520px; height: 520px; background: var(--away-c); top: -120px; right: -60px; }
.hub-blob.gold { background: #e6b85c; opacity: 0.24; }
.hero-wm-split {
  position: absolute;
  inset: 0 0 28%;
  pointer-events: none;
  mask-image: linear-gradient(to bottom, #000 0%, rgb(0 0 0 / 0.72) 55%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, rgb(0 0 0 / 0.72) 55%, transparent 100%);
}
.hwm-l, .hwm-r {
  position: absolute;
  width: min(38vw, 420px);
  height: min(38vw, 420px);
  object-fit: contain;
  top: 6%;
  opacity: 0.14;
  filter: blur(2px) saturate(1.25);
}
.hwm-l { left: -40px; }
.hwm-r { right: -40px; }
.hwm-t {
  position: absolute;
  width: min(40vw, 420px);
  height: min(40vw, 420px);
  object-fit: contain;
  left: 50%;
  top: 4%;
  transform: translateX(-50%);
  opacity: 0.11;
  filter: blur(2px);
}
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes hubFade { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
.hub-tab-enter-active, .hub-tab-leave-active { transition: opacity 0.18s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1); }
.hub-tab-enter-from { opacity: 0; transform: translateY(8px); }
.hub-tab-leave-to { opacity: 0; transform: translateY(-6px); }

@media (max-width: 720px) {
  .match-stage { grid-template-columns: 1fr; gap: 18px; }
  .h2h-summary {
  padding: 14px 0 18px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.h2h-sum-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 12.5px; flex-wrap: wrap; }
.h2h-bar { display: flex; height: 8px; border-radius: 999px; overflow: hidden; background: var(--tint); }
.hb-home { background: var(--home-c, var(--acc)); height: 100%; }
.hb-draw { background: var(--ink-3); opacity: 0.45; height: 100%; }
.hb-away { background: var(--away-c, #94a3b8); height: 100%; }

.h2h-row { grid-template-columns: 1fr auto; }
  .h2h-row > span:first-child { display: none; }
}
</style>
