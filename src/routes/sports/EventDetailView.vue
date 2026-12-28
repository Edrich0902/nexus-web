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

const ev = computed(() => detail.value?.event ?? null)
const isTourney = computed(() => detail.value?.mode === 'tournament')
const hasStats = computed(() => Boolean(detail.value?.live.stats.length))
const hasLineups = computed(() => Boolean(detail.value?.live.lineups?.home.length || detail.value?.live.lineups?.away.length))
const hasTable = computed(() => Boolean(detail.value?.standings?.rows.length))
const hasH2h = computed(() => Boolean(detail.value?.h2h.length))
const hasLeaderboard = computed(() => Boolean(detail.value?.leaderboard.length))
const hasSets = computed(() => Boolean(detail.value?.sets.length))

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

async function load(id: number): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const data = await fetchEventDetail(id)
    detail.value = data
    if (data.mode === 'tournament' && data.leaderboard.length) tab.value = 'leaderboard'
    else if (data.live.stats.length) tab.value = 'stats'
    else tab.value = 'overview'
  } catch {
    error.value = 'Could not load event details.'
    detail.value = null
  } finally {
    loading.value = false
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
  <div class="hub-page">
    <div class="hub-nav">
      <RouterLink to="/sports/matchday" class="back-link">← Matchday</RouterLink>
      <RouterLink
        v-if="ev?.sports_league_id"
        :to="`/sports/leagues/${ev.sports_league_id}`"
        class="league-chip"
      >
        <img v-if="ev.league_badge_url" :src="ev.league_badge_url" alt="" class="lc-img" />
        <span>{{ ev.league_name || ev.sport_slug }}</span>
      </RouterLink>
      <span v-else-if="ev" class="league-chip static">{{ ev.league_name || ev.sport_slug }}</span>
    </div>

    <div v-if="loading" class="hub-state">
      <span class="loader-ring" />
      <span>Loading event center…</span>
    </div>

    <div v-else-if="error || !ev" class="hub-state err">
      <strong>{{ error || 'Event not found' }}</strong>
      <RouterLink to="/sports/matchday" class="back-link">Return to Matchday</RouterLink>
    </div>

    <template v-else>
      <article class="hub-hero" :class="{ tourney: isTourney }">
        <div class="hero-meta">
          <span class="kicker" :class="{ gold: isTourney }">
            {{ ev.is_live ? (ev.live_clock || 'LIVE') : isTourney ? 'TOURNAMENT' : (ev.status || 'UPCOMING') }}
          </span>
          <span class="meta-date">{{ fmtDate(ev.starts_at) }}</span>
        </div>

        <div v-if="!isTourney" class="match-hero">
          <RouterLink
            v-if="ev.home_team"
            :to="`/sports/teams/${encodeURIComponent(ev.home_team)}`"
            class="hero-team-link"
          >
            <div class="crest-well">
              <img v-if="ev.home_badge_url" :src="ev.home_badge_url" alt="" class="crest" />
              <span v-else class="crest-fb">{{ abbr(ev.home_team) }}</span>
            </div>
            <span class="team-title">{{ ev.home_team }}</span>
            <div v-if="detail?.form.home.length" class="form-row">
              <span v-for="(f, i) in detail.form.home" :key="i" class="form-pill" :class="f.result.toLowerCase()">{{ f.result }}</span>
            </div>
          </RouterLink>

          <div class="hero-mid">
            <span class="big-score">
              {{ ev.home_score != null && ev.away_score != null ? `${ev.home_score}–${ev.away_score}` : 'VS' }}
            </span>
            <span class="hero-venue">{{ ev.venue || ev.country || 'Venue TBC' }}</span>
          </div>

          <RouterLink
            v-if="ev.away_team"
            :to="`/sports/teams/${encodeURIComponent(ev.away_team)}`"
            class="hero-team-link"
          >
            <div class="crest-well">
              <img v-if="ev.away_badge_url" :src="ev.away_badge_url" alt="" class="crest" />
              <span v-else class="crest-fb">{{ abbr(ev.away_team) }}</span>
            </div>
            <span class="team-title">{{ ev.away_team }}</span>
            <div v-if="detail?.form.away.length" class="form-row">
              <span v-for="(f, i) in detail.form.away" :key="i" class="form-pill" :class="f.result.toLowerCase()">{{ f.result }}</span>
            </div>
          </RouterLink>
        </div>

        <div v-else class="tourney-hero">
          <div class="crest-well gold lg">
            <img v-if="ev.league_badge_url" :src="ev.league_badge_url" alt="" class="crest" />
            <span v-else class="crest-fb gold">{{ abbr(ev.league_name || ev.sport_slug) }}</span>
          </div>
          <div>
            <h1 class="t-title">{{ ev.name }}</h1>
            <p class="t-sub">{{ [ev.venue, ev.country].filter(Boolean).join(' · ') || ev.league_name || ev.sport_slug }}</p>
          </div>
        </div>

        <div class="hub-tabs">
          <button type="button" :class="{ active: tab === 'overview' }" @click="tab = 'overview'">Overview</button>
          <button v-if="hasLeaderboard" type="button" :class="{ active: tab === 'leaderboard' }" @click="tab = 'leaderboard'">Leaderboard</button>
          <button v-if="hasStats" type="button" :class="{ active: tab === 'stats' }" @click="tab = 'stats'">Stats &amp; timeline</button>
          <button v-if="hasLineups" type="button" :class="{ active: tab === 'lineups' }" @click="tab = 'lineups'">Lineups</button>
          <button v-if="hasTable" type="button" :class="{ active: tab === 'table' }" @click="tab = 'table'">Table</button>
          <button v-if="hasH2h" type="button" :class="{ active: tab === 'h2h' }" @click="tab = 'h2h'">Head-to-head</button>
        </div>

        <div class="hub-body">
          <!-- OVERVIEW -->
          <div v-if="tab === 'overview'" class="overview-grid">
            <dl class="sheet-meta">
              <div><dt>Venue</dt><dd>{{ detail?.live.venue || ev.venue || 'TBC' }}</dd></div>
              <div><dt>Country</dt><dd>{{ ev.country || '—' }}</dd></div>
              <div><dt>Referee</dt><dd>{{ detail?.live.referee || 'Awaiting feed' }}</dd></div>
              <div><dt>Attendance</dt><dd class="mono">{{ detail?.live.attendance ? detail.live.attendance.toLocaleString() : 'Awaiting feed' }}</dd></div>
              <div><dt>Competition</dt><dd>{{ ev.league_name || ev.sport_slug }}</dd></div>
            </dl>

            <div v-if="hasSets" class="sets-box">
              <h3>Set scores</h3>
              <table class="mini-table">
                <tbody>
                  <tr v-for="(s, i) in detail?.sets" :key="i" :class="{ winner: s.winner }">
                    <td class="left">{{ s.player }}</td>
                    <td v-for="(val, j) in s.sets" :key="j" class="mono">{{ val }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-else-if="detail?.live.note" class="note-line">{{ detail.live.note }}</div>
          </div>

          <!-- LEADERBOARD (GOLF) -->
          <div v-else-if="tab === 'leaderboard'" class="table-scroll">
            <table class="mini-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th class="left">Player</th>
                  <th>Score</th>
                  <th>Rounds</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in detail?.leaderboard" :key="r.rank + r.name">
                  <td class="mono">{{ r.rank }}</td>
                  <td class="left strong">{{ r.name }}</td>
                  <td class="mono acc">{{ r.score }}</td>
                  <td class="mono muted">{{ r.rounds.join(' · ') || '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- STATS & TIMELINE -->
          <div v-else-if="tab === 'stats'" class="stats-split">
            <div class="stat-col">
              <div v-for="s in detail?.live.stats" :key="s.label" class="stat-row">
                <div class="stat-head">
                  <b class="mono">{{ s.display_home }}</b>
                  <span>{{ s.label }}</span>
                  <b class="mono">{{ s.display_away }}</b>
                </div>
                <div class="bar-track">
                  <i :style="{ width: `${((s.home ?? 0) / Math.max(1, (s.home ?? 0) + (s.away ?? 0))) * 100}%` }" />
                </div>
              </div>
            </div>
            <ul v-if="detail?.live.timeline.length" class="tl-list">
              <li v-for="(t, i) in detail.live.timeline" :key="i">
                <span class="tl-min mono">{{ t.time }}</span>
                <span class="tl-text">{{ t.text }}</span>
              </li>
            </ul>
          </div>

          <!-- LINEUPS -->
          <div v-else-if="tab === 'lineups'" class="lu-grid">
            <div>
              <h3 class="lu-head">{{ ev.home_team }}</h3>
              <div v-for="(p, i) in detail?.live.lineups?.home" :key="i" class="lu-row">
                <span class="mono muted">{{ p.jersey || '·' }}</span>
                <span>{{ p.name }}</span>
                <small class="pos-pill">{{ p.position }}</small>
              </div>
            </div>
            <div>
              <h3 class="lu-head">{{ ev.away_team }}</h3>
              <div v-for="(p, i) in detail?.live.lineups?.away" :key="i" class="lu-row">
                <span class="mono muted">{{ p.jersey || '·' }}</span>
                <span>{{ p.name }}</span>
                <small class="pos-pill">{{ p.position }}</small>
              </div>
            </div>
          </div>

          <!-- TABLE -->
          <div v-else-if="tab === 'table'" class="table-scroll">
            <table class="mini-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th class="left">Team</th>
                  <th>P</th>
                  <th>GD</th>
                  <th>Pts</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in detail?.standings?.rows" :key="r.team" :class="{ focused: r.is_focused }">
                  <td class="mono">{{ r.rank }}</td>
                  <td class="left">
                    <RouterLink :to="`/sports/teams/${encodeURIComponent(r.team)}`" class="team-inline">
                      <img v-if="r.badge_url" :src="r.badge_url" alt="" class="t-crest" />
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
          <div v-else-if="tab === 'h2h'" class="h2h-list">
            <RouterLink v-for="m in detail?.h2h" :key="m.id" :to="`/sports/events/${m.id}`" class="h2h-row">
              <span class="mono muted">{{ m.event_date }}</span>
              <span class="h2h-teams">{{ m.home_team }} vs {{ m.away_team }}</span>
              <strong class="mono acc">{{ m.home_score }}–{{ m.away_score }}</strong>
            </RouterLink>
          </div>
        </div>
      </article>
    </template>
  </div>
</template>

<style scoped>
.hub-page { display: flex; flex-direction: column; gap: 18px; padding-bottom: 52px; }
.hub-nav { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.back-link { font-size: 12.5px; font-weight: 600; color: var(--ink-2); text-decoration: none; }
.back-link:hover { color: var(--acc); }
.league-chip { display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 999px; background: var(--tint); border: 1px solid var(--line); font-size: 12px; font-weight: 600; color: var(--ink); text-decoration: none; transition: border-color 0.2s ease; }
.league-chip:not(.static):hover { border-color: var(--acc); color: var(--acc); }
.lc-img { width: 18px; height: 18px; object-fit: contain; }

.hub-state { min-height: 36vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--ink-3); }
.loader-ring { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--acc); animation: spin 0.8s linear infinite; }

.hub-hero { border-radius: var(--r-xxl); overflow: hidden; background: radial-gradient(ellipse 90% 70% at 50% -15%, color-mix(in srgb, var(--acc) 16%, transparent), transparent 68%), var(--surface); border: 1px solid var(--line); }
.hub-hero.tourney { background: radial-gradient(ellipse 85% 75% at 50% -15%, rgba(230, 184, 92, 0.16), transparent 68%), var(--surface); border-color: rgba(230, 184, 92, 0.25); }
.hero-meta { display: flex; align-items: center; justify-content: space-between; padding: 18px 24px 0; }
.kicker { font-family: var(--font-mono); font-size: 10.5px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; padding: 3px 9px; border-radius: 999px; background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--acc); }
.kicker.gold { background: rgba(230, 184, 92, 0.16); color: #e6b85c; }
.meta-date { font-family: var(--font-mono); font-size: 11.5px; color: var(--ink-3); }

.match-hero { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 18px; padding: 28px 28px 32px; text-align: center; }
.hero-team-link { display: flex; flex-direction: column; align-items: center; gap: 10px; text-decoration: none; color: inherit; }
.hero-team-link:hover .team-title { color: var(--acc); }
.crest-well { width: 64px; height: 64px; border-radius: 18px; display: grid; place-items: center; background: var(--tint-2); border: 1px solid var(--line); padding: 8px; }
.crest-well.gold { background: rgba(230, 184, 92, 0.12); border-color: rgba(230, 184, 92, 0.34); }
.crest-well.lg { width: 72px; height: 72px; }
.crest { width: 100%; height: 100%; object-fit: contain; }
.crest-fb { font-family: var(--font-mono); font-size: 14px; font-weight: 800; color: var(--ink); }
.crest-fb.gold { color: #e6b85c; }
.team-title { font-family: var(--font-serif); font-size: clamp(22px, 3vw, 32px); line-height: 1.1; padding-bottom: 0.06em; color: var(--ink); transition: color 0.2s ease; }
.form-row { display: inline-flex; gap: 4px; }
.form-pill { width: 18px; height: 18px; border-radius: 5px; display: grid; place-items: center; font-family: var(--font-mono); font-size: 9.5px; font-weight: 800; }
.form-pill.w { background: rgba(46, 160, 67, 0.22); color: #56d364; }
.form-pill.d { background: var(--tint-2); color: var(--ink-3); }
.form-pill.l { background: rgba(248, 81, 73, 0.2); color: #ff7b72; }

.hero-mid { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.big-score { font-family: var(--font-mono); font-size: clamp(32px, 5vw, 52px); font-weight: 800; color: var(--acc); }
.hero-venue { font-size: 12px; color: var(--ink-3); }

.tourney-hero { display: flex; align-items: center; gap: 20px; padding: 28px; flex-wrap: wrap; }
.t-title { margin: 0; font-family: var(--font-serif); font-size: clamp(30px, 4vw, 44px); font-weight: 400; line-height: 1.08; padding-bottom: 0.06em; }
.t-sub { margin: 4px 0 0; font-size: 13.5px; color: var(--ink-2); }

.hub-tabs { display: flex; gap: 22px; padding: 0 24px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); overflow-x: auto; }
.hub-tabs button { position: relative; border: 0; background: transparent; padding: 14px 0; font-size: 13px; font-weight: 600; color: var(--ink-3); cursor: pointer; white-space: nowrap; }
.hub-tabs button.active { color: var(--ink); }
.hub-tabs button.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--acc); }

.hub-body { padding: 24px; min-height: 140px; }
.sheet-meta { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; }
.sheet-meta > div { display: flex; flex-direction: column; gap: 3px; }
.sheet-meta dt { font-size: 10.5px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--ink-3); }
.sheet-meta dd { margin: 0; font-size: 14.5px; font-weight: 600; color: var(--ink); }
.note-line { margin-top: 16px; font-size: 13px; color: var(--ink-3); }

.table-scroll { overflow-x: auto; }
.mini-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.mini-table th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--ink-3); padding: 8px; border-bottom: 1px solid var(--line); text-align: center; }
.mini-table td { padding: 10px 8px; border-bottom: 1px solid color-mix(in srgb, var(--line) 65%, transparent); text-align: center; color: var(--ink-2); }
.mini-table .left { text-align: left; }
.mini-table tr.focused td { background: color-mix(in srgb, var(--acc) 10%, transparent); color: var(--ink); }
.team-inline { display: inline-flex; align-items: center; gap: 8px; color: var(--ink); text-decoration: none; font-weight: 600; }
.team-inline:hover { color: var(--acc); }
.t-crest { width: 20px; height: 20px; object-fit: contain; }

.stats-split { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 24px; }
.stat-row { margin-bottom: 14px; }
.stat-head { display: flex; justify-content: space-between; font-size: 12.5px; margin-bottom: 6px; }
.bar-track { height: 6px; border-radius: 999px; background: var(--tint-2); overflow: hidden; }
.bar-track i { display: block; height: 100%; background: var(--acc); border-radius: 999px; }
.tl-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.tl-list li { display: flex; gap: 12px; font-size: 13px; padding-bottom: 8px; border-bottom: 1px solid var(--line); }
.tl-min { color: var(--acc); font-weight: 700; min-width: 36px; }

.lu-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 24px; }
.lu-head { margin: 0 0 10px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.12em; color: var(--acc); }
.lu-row { display: grid; grid-template-columns: 28px 1fr auto; gap: 8px; padding: 7px 0; border-bottom: 1px solid var(--line); font-size: 13px; }
.pos-pill { font-family: var(--font-mono); font-size: 10px; padding: 2px 6px; border-radius: 5px; background: var(--tint-2); color: var(--ink-3); }

.h2h-list { display: flex; flex-direction: column; gap: 8px; }
.h2h-row { display: grid; grid-template-columns: 96px 1fr auto; align-items: center; gap: 12px; padding: 12px 14px; border-radius: var(--r-md); background: var(--tint); border: 1px solid var(--line); text-decoration: none; color: var(--ink); font-size: 13px; }
.h2h-row:hover { border-color: var(--acc); }
.h2h-teams { font-weight: 600; }

.mono { font-family: var(--font-mono); }
.strong { font-weight: 700; color: var(--ink); }
.acc { color: var(--acc); }
.muted { color: var(--ink-3); }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
