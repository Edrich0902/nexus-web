<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { fetchLeagueDetail } from '@services/sports/hubs.service'
import { useSportsStore } from '@stores/sports/sports.store'
import type { LeagueDetailPayload } from '@/types/sports/hubs'
import { zoneClass } from './sports'

const route = useRoute()
const sports = useSportsStore()
const detail = ref<LeagueDetailPayload | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const tab = ref<'standings' | 'upcoming' | 'results'>('standings')

const league = computed(() => detail.value?.league ?? null)
const isFollowingLeague = computed(() => {
  if (!league.value) return false
  return sports.isFavorite('league', String(league.value.sport_slug ?? ''), league.value.name)
})

function toggleFollowLeague(): void {
  if (!league.value) return
  void sports.toggleFavorite({
    kind: 'league',
    sport_slug: String(league.value.sport_slug ?? ''),
    name: league.value.name,
    badge_url: league.value.badge_url ?? null,
  })
}

function isFollowed(team: string): boolean {
  const sport = league.value?.sport_slug ?? ''
  if (sport) return sports.isFavorite('team', sport, team)
  const key = team.trim().toLowerCase()
  return sports.favorites.some((f) => f.kind === 'team' && f.name.trim().toLowerCase() === key)
}

function teamTo(team: string): string {
  const sport = league.value?.sport_slug ?? ''
  const base = `/sports/teams/${encodeURIComponent(team)}`
  return sport ? `${base}?sport=${encodeURIComponent(sport)}` : base
}

function abbr(name: string | null | undefined): string {
  if (!name) return '—'
  return name.slice(0, 3).toUpperCase()
}

const standingTotal = computed(() => detail.value?.standings.length ?? 0)

function fmtDate(iso: string | null): string {
  if (!iso) return 'TBD'
  return new Date(iso).toLocaleString('en-ZA', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

let loadReqId = 0

async function load(id: number): Promise<void> {
  const reqId = ++loadReqId
  loading.value = true
  error.value = null
  try {
    if (!sports.favorites.length) void sports.loadFavorites()
    const data = await fetchLeagueDetail(id)
    if (reqId !== loadReqId) return
    detail.value = data
    if (data.standings.length) tab.value = 'standings'
    else if (data.upcoming.length) tab.value = 'upcoming'
    else tab.value = 'results'
  } catch {
    if (reqId !== loadReqId) return
    error.value = 'Could not load league.'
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
  <div class="league-page">
    <div v-if="loading" class="state-box"><span class="loader-ring" /><span>Loading league hub…</span></div>
    <div v-else-if="error || !league" class="state-box">
      <strong>{{ error || 'League not found' }}</strong>
      <button v-if="error" type="button" class="retry-btn" @click="load(Number(route.params.id))">Retry</button>
    </div>

    <template v-else>
      <Teleport to="body">
        <div class="hub-aurora" aria-hidden="true">
          <div class="hub-blob b1" />
          <div class="hub-blob b2" />
        </div>
      </Teleport>

      <section class="poster-hero">
        <div class="hero-top-nav">
          <RouterLink :to="league ? `/sports/${league.sport_slug}` : '/sports/matchday'" class="back-link">
            ← {{ league?.sport_slug || 'Sports' }}
          </RouterLink>
        </div>
        <div class="hero-inner">
          <div class="crest-stage">
            <img v-if="league.badge_url" :src="league.badge_url" alt="" class="crest-img" />
            <span v-else class="crest-fb">{{ abbr(league.name) }}</span>
          </div>
          <div class="hero-copy">
            <span class="eyebrow">{{ league.sport_slug }}<template v-if="league.season"> · {{ league.season }}</template></span>
            <h1>{{ league.name }}</h1>
            <p v-if="league.country" class="meta-line">{{ league.country }}</p>
          </div>
          <button
            type="button"
            class="follow-btn"
            :class="{ active: isFollowingLeague }"
            :aria-pressed="isFollowingLeague"
            @click="toggleFollowLeague"
          >
            <span aria-hidden="true">{{ isFollowingLeague ? '★' : '☆' }}</span>
            <span>{{ isFollowingLeague ? 'Following' : 'Follow' }}</span>
          </button>
        </div>
        <p v-if="league.description" class="desc">{{ league.description }}</p>
      </section>

      <nav class="open-tabs" aria-label="League sections">
        <button type="button" :class="{ active: tab === 'standings' }" @click="tab = 'standings'">Standings</button>
        <button type="button" :class="{ active: tab === 'upcoming' }" @click="tab = 'upcoming'">Upcoming</button>
        <button type="button" :class="{ active: tab === 'results' }" @click="tab = 'results'">Results</button>
      </nav>

      <section class="open-stage">
        <Transition name="hub-tab" mode="out-in">
        <div v-if="tab === 'standings'" key="standings" class="table-scroll">
          <table v-if="detail?.standings.length" class="mini-table">
            <thead>
              <tr>
                <th>#</th>
                <th class="left">Team</th>
                <th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(r, idx) in detail.standings"
                :key="r.team"
                :class="[zoneClass(r.rank, standingTotal, (r as { description?: string }).description, detail?.league.name), { leader: idx === 0, live: r.is_live }]"
              >
                <td class="mono muted rank-cell">{{ r.rank }}</td>
                <td class="left">
                  <RouterLink :to="teamTo(r.team)" class="team-inline">
                    <img v-if="r.badge_url" :src="r.badge_url" alt="" class="t-crest" />
                    <span>{{ r.team }}</span>
                    <span v-if="isFollowed(r.team)" class="followed-badge" title="Following" aria-label="Following">★</span>
                  </RouterLink>
                </td>
                <td class="mono">{{ r.played }}</td>
                <td class="mono">{{ r.won }}</td>
                <td class="mono">{{ r.drawn }}</td>
                <td class="mono">{{ r.lost }}</td>
                <td class="mono">{{ r.gd > 0 ? `+${r.gd}` : r.gd }}</td>
                <td class="mono strong">{{ r.points }}</td>
                <td>
                  <span v-if="r.is_live" class="live-chip">● {{ r.live_score || r.live_clock || 'LIVE' }}</span>
                  <span v-else class="muted">—</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p v-else class="empty-line">No standings synced for this league yet.</p>
        </div>

        <div v-else-if="tab === 'upcoming'" key="upcoming" class="ledger-list">
          <RouterLink v-for="e in detail?.upcoming" :key="e.id" :to="`/sports/events/${e.id}`" class="match-line">
            <span class="ml-when mono">{{ fmtDate(e.starts_at) }}</span>
            <div class="ml-teams">
              <img v-if="e.home_badge_url" :src="e.home_badge_url" alt="" class="ml-crest" />
              <span v-else class="ml-fb">{{ abbr(e.home_team || e.name) }}</span>
              <strong>{{ e.home_team || e.name }}</strong>
              <template v-if="e.away_team">
                <em class="ml-vs">vs</em>
                <strong>{{ e.away_team }}</strong>
                <img v-if="e.away_badge_url" :src="e.away_badge_url" alt="" class="ml-crest" />
                <span v-else class="ml-fb">{{ abbr(e.away_team) }}</span>
              </template>
            </div>
            <span class="ml-arrow">→</span>
          </RouterLink>
          <p v-if="!detail?.upcoming.length" class="empty-line">No upcoming fixtures scheduled.</p>
        </div>

        <div v-else key="results" class="ledger-list">
          <RouterLink v-for="e in detail?.results" :key="e.id" :to="`/sports/events/${e.id}`" class="match-line">
            <span class="ml-when mono">{{ fmtDate(e.starts_at) }}</span>
            <div class="ml-teams">
              <img v-if="e.home_badge_url" :src="e.home_badge_url" alt="" class="ml-crest" />
              <strong>{{ e.home_team || e.name }}</strong>
              <span v-if="e.home_score != null && e.away_score != null" class="score-pill mono">{{ e.home_score }}–{{ e.away_score }}</span>
              <em v-else class="ml-vs">vs</em>
              <strong v-if="e.away_team">{{ e.away_team }}</strong>
              <img v-if="e.away_badge_url" :src="e.away_badge_url" alt="" class="ml-crest" />
            </div>
            <span class="ml-arrow">→</span>
          </RouterLink>
          <p v-if="!detail?.results.length" class="empty-line">No recent results available.</p>
        </div>
        </Transition>
      </section>
    </template>
  </div>
</template>

<style scoped>
.league-page { display: flex; flex-direction: column; gap: 22px; padding-bottom: 60px; }
.back-link { font-size: 12.5px; font-weight: 600; color: var(--ink-2); text-decoration: none; text-transform: capitalize; width: fit-content; }
.back-link:hover { color: var(--acc); }
.state-box { min-height: 36vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--ink-3); }
.loader-ring { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--acc); animation: spin 0.8s linear infinite; }
.retry-btn { border: 1px solid var(--line-strong); background: var(--tint); color: var(--ink); border-radius: 999px; padding: 7px 16px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
.retry-btn:hover { border-color: var(--acc); color: var(--acc); }

.poster-hero {
  animation: hubFade 0.35s cubic-bezier(0.22, 1, 0.36, 1) both;
  position: relative;
  z-index: 1;
  background: transparent;
  border: 0;
}
.hero-top-nav { padding: 8px 0 0; }
.hero-inner { display: flex; align-items: center; gap: 22px; padding: clamp(24px, 4vw, 44px) 0 18px; flex-wrap: wrap; }
.crest-stage { width: 88px; height: 88px; border-radius: 24px; display: grid; place-items: center; background: color-mix(in srgb, var(--amb) 45%, transparent); border: 1px solid var(--line-strong); padding: 14px; flex-shrink: 0; }
.crest-img { width: 100%; height: 100%; object-fit: contain; }
.crest-fb { font-family: var(--font-mono); font-size: 18px; font-weight: 800; color: var(--acc); }
.eyebrow { font-family: var(--font-mono); font-size: 10.5px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: var(--acc); }
.hero-copy h1 { margin: 4px 0 0; font-family: var(--font-serif); font-size: clamp(36px, 5vw, 56px); font-weight: 400; line-height: 1.02; padding-bottom: 0.08em; }
.meta-line { margin: 4px 0 0; font-size: 13px; color: var(--ink-2); }
.desc { margin: 0; padding: 0 clamp(24px, 4vw, 40px) 26px; font-size: 13.5px; line-height: 1.6; color: var(--ink-2); max-width: 78ch; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }

.open-tabs { display: flex; gap: 28px; border-bottom: 1px solid var(--line); padding: 0 4px; flex-wrap: wrap; }
.open-tabs button { position: relative; border: 0; background: transparent; padding: 12px 0 14px; font-size: 13.5px; font-weight: 600; color: var(--ink-3); cursor: pointer; white-space: nowrap; }
.open-tabs button.active { color: var(--ink); }
.open-tabs button.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--acc); border-radius: 2px; }

.table-scroll { overflow-x: auto; }
.mini-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.mini-table th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em; color: var(--ink-3); padding: 8px 10px 12px; border-bottom: 1px solid var(--line); text-align: center; }
.mini-table td { padding: 13px 10px; border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent); text-align: center; color: var(--ink-2); transition: background 0.16s ease; }
.mini-table tbody tr:hover td { background: var(--tint); }
.mini-table tbody tr.z-cl td.rank-cell { box-shadow: inset 3px 0 0 var(--acc); color: var(--ink); font-weight: 700; }
.mini-table tbody tr.z-el td.rank-cell { box-shadow: inset 3px 0 0 #f59e0b; color: var(--ink); font-weight: 700; }
.mini-table tbody tr.z-conf td.rank-cell { box-shadow: inset 3px 0 0 #3b82f6; color: var(--ink); font-weight: 700; }
.mini-table tbody tr.z-rel td.rank-cell { box-shadow: inset 3px 0 0 #ef4444; color: var(--ink); font-weight: 700; }
.mini-table tbody tr.leader td { background: color-mix(in srgb, var(--acc) 7%, transparent); }
.mini-table tbody tr.live td { background: color-mix(in srgb, var(--acc) 10%, transparent); }
.mini-table .left { text-align: left; }
.team-inline { display: inline-flex; align-items: center; gap: 10px; color: var(--ink); text-decoration: none; font-weight: 600; }
.team-inline:hover { color: var(--acc); }
.followed-badge { color: var(--acc); font-size: 11.5px; line-height: 1; flex-shrink: 0; }
.follow-btn {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 18px;
  border-radius: 999px;
  border: 1px solid var(--line-strong);
  background: color-mix(in srgb, var(--amb) 40%, transparent);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, color 0.18s ease;
}
.follow-btn:hover { border-color: var(--acc); color: var(--acc); }
.follow-btn.active {
  border-color: color-mix(in srgb, var(--acc) 55%, transparent);
  background: color-mix(in srgb, var(--acc) 18%, transparent);
  color: var(--acc);
}
.t-crest { width: 22px; height: 22px; object-fit: contain; }
.live-chip { font-family: var(--font-mono); font-size: 10.5px; font-weight: 700; color: var(--acc); }

.ledger-list { display: flex; flex-direction: column; }
.match-line { display: grid; grid-template-columns: 150px minmax(0, 1fr) 24px; align-items: center; gap: 16px; padding: 16px 8px; border-bottom: 1px solid var(--line); text-decoration: none; color: inherit; transition: background 0.15s ease; }
.match-line:hover { background: var(--tint); }
.ml-fb { width: 22px; height: 22px; border-radius: 6px; display: inline-grid; place-items: center; background: var(--tint-2); border: 1px solid var(--line); font-family: var(--font-mono); font-size: 8px; font-weight: 800; color: var(--ink-2); flex-shrink: 0; }
.ml-when { font-size: 12px; color: var(--ink-3); }
.ml-teams { display: flex; align-items: center; gap: 10px; font-size: 14.5px; flex-wrap: wrap; }
.ml-crest { width: 22px; height: 22px; object-fit: contain; flex-shrink: 0; }
.ml-vs { font-family: var(--font-serif); font-style: italic; color: var(--ink-3); }
.score-pill { padding: 3px 10px; border-radius: 999px; background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--acc); font-size: 13px; font-weight: 800; }
.ml-arrow { color: var(--ink-3); text-align: right; }
.match-line:hover .ml-arrow { color: var(--acc); }
.empty-line { padding: 32px 0; font-size: 13.5px; color: var(--ink-3); }
.mono { font-family: var(--font-mono); }
.strong { font-weight: 700; color: var(--ink); }
.muted { color: var(--ink-3); }
.open-tabs, .open-stage { position: relative; z-index: 1; }
.hub-aurora { position: fixed; inset: -10% 0 -25%; pointer-events: none; z-index: 0; overflow: hidden; }
.hub-blob { position: absolute; border-radius: 50%; filter: blur(95px); opacity: 0.3; }
.hub-blob.b1 { width: 520px; height: 520px; background: var(--acc); top: -140px; left: 4%; }
.hub-blob.b2 { width: 420px; height: 420px; background: var(--acc); top: 40px; right: 4%; opacity: 0.16; }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes hubFade { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
.hub-tab-enter-active, .hub-tab-leave-active { transition: opacity 0.18s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1); }
.hub-tab-enter-from { opacity: 0; transform: translateY(8px); }
.hub-tab-leave-to { opacity: 0; transform: translateY(-6px); }
</style>
