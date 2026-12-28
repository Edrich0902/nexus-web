<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { fetchLeagueDetail } from '@services/sports/hubs.service'
import type { LeagueDetailPayload } from '@/types/sports/hubs'

const route = useRoute()
const detail = ref<LeagueDetailPayload | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const tab = ref<'standings' | 'upcoming' | 'results'>('standings')

const league = computed(() => detail.value?.league ?? null)

function abbr(name: string | null | undefined): string {
  if (!name) return '—'
  return name.slice(0, 3).toUpperCase()
}

function fmtDate(iso: string | null): string {
  if (!iso) return 'TBD'
  return new Date(iso).toLocaleString('en-ZA', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

async function load(id: number): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const data = await fetchLeagueDetail(id)
    detail.value = data
    if (data.standings.length) tab.value = 'standings'
    else if (data.upcoming.length) tab.value = 'upcoming'
    else tab.value = 'results'
  } catch {
    error.value = 'Could not load league.'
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
      <RouterLink :to="league ? `/sports/${league.sport_slug}` : '/sports/matchday'" class="back-link">
        ← {{ league?.sport_slug || 'Sports' }}
      </RouterLink>
    </div>

    <div v-if="loading" class="hub-state"><span class="loader-ring" /><span>Loading league hub…</span></div>
    <div v-else-if="error || !league" class="hub-state"><strong>{{ error || 'League not found' }}</strong></div>

    <template v-else>
      <article class="hub-hero">
        <div class="hero-top">
          <div class="crest-well lg">
            <img v-if="league.badge_url" :src="league.badge_url" alt="" class="crest" />
            <span v-else class="crest-fb">{{ abbr(league.name) }}</span>
          </div>
          <div class="hero-copy">
            <span class="kicker">{{ league.sport_slug }}{{ league.season ? ` · ${league.season}` : '' }}</span>
            <h1>{{ league.name }}</h1>
            <p v-if="league.country" class="sub">{{ league.country }}</p>
          </div>
        </div>
        <p v-if="league.description" class="desc">{{ league.description }}</p>

        <div class="hub-tabs">
          <button type="button" :class="{ active: tab === 'standings' }" @click="tab = 'standings'">Standings ({{ detail?.standings.length ?? 0 }})</button>
          <button type="button" :class="{ active: tab === 'upcoming' }" @click="tab = 'upcoming'">Upcoming ({{ detail?.upcoming.length ?? 0 }})</button>
          <button type="button" :class="{ active: tab === 'results' }" @click="tab = 'results'">Results ({{ detail?.results.length ?? 0 }})</button>
        </div>

        <div class="hub-body">
          <div v-if="tab === 'standings'" class="table-scroll">
            <table v-if="detail?.standings.length" class="mini-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th class="left">Team</th>
                  <th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in detail.standings" :key="r.team">
                  <td class="mono">{{ r.rank }}</td>
                  <td class="left">
                    <RouterLink :to="`/sports/teams/${encodeURIComponent(r.team)}`" class="team-inline">
                      <img v-if="r.badge_url" :src="r.badge_url" alt="" class="t-crest" />
                      <span>{{ r.team }}</span>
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
            <p v-else class="muted">No standings synced for this league yet.</p>
          </div>

          <div v-else-if="tab === 'upcoming'" class="event-grid">
            <RouterLink v-for="e in detail?.upcoming" :key="e.id" :to="`/sports/events/${e.id}`" class="ev-card">
              <div class="ev-teams">
                <strong>{{ e.home_team && e.away_team ? `${e.home_team} vs ${e.away_team}` : e.name }}</strong>
              </div>
              <span class="mono muted">{{ fmtDate(e.starts_at) }}</span>
            </RouterLink>
            <p v-if="!detail?.upcoming.length" class="muted">No upcoming fixtures scheduled.</p>
          </div>

          <div v-else class="event-grid">
            <RouterLink v-for="e in detail?.results" :key="e.id" :to="`/sports/events/${e.id}`" class="ev-card">
              <div class="ev-teams">
                <strong>{{ e.home_team && e.away_team ? `${e.home_team} vs ${e.away_team}` : e.name }}</strong>
                <span v-if="e.home_score != null && e.away_score != null" class="mono acc">{{ e.home_score }}–{{ e.away_score }}</span>
              </div>
              <span class="mono muted">{{ fmtDate(e.starts_at) }}</span>
            </RouterLink>
            <p v-if="!detail?.results.length" class="muted">No recent results available.</p>
          </div>
        </div>
      </article>
    </template>
  </div>
</template>

<style scoped>
.hub-page { display: flex; flex-direction: column; gap: 18px; padding-bottom: 52px; }
.back-link { font-size: 12.5px; font-weight: 600; color: var(--ink-2); text-decoration: none; text-transform: capitalize; }
.back-link:hover { color: var(--acc); }
.hub-state { min-height: 36vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--ink-3); }
.loader-ring { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--acc); animation: spin 0.8s linear infinite; }

.hub-hero { border-radius: var(--r-xxl); overflow: hidden; background: radial-gradient(ellipse 90% 70% at 20% -15%, color-mix(in srgb, var(--acc) 16%, transparent), transparent 68%), var(--surface); border: 1px solid var(--line); }
.hero-top { display: flex; align-items: center; gap: 20px; padding: 28px 28px 16px; flex-wrap: wrap; }
.crest-well { width: 68px; height: 68px; border-radius: 18px; display: grid; place-items: center; background: var(--tint-2); border: 1px solid var(--line); padding: 10px; flex-shrink: 0; }
.crest { width: 100%; height: 100%; object-fit: contain; }
.crest-fb { font-family: var(--font-mono); font-size: 15px; font-weight: 800; color: var(--acc); }
.kicker { font-family: var(--font-mono); font-size: 10.5px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--acc); }
.hero-copy h1 { margin: 4px 0 0; font-family: var(--font-serif); font-size: clamp(30px, 4vw, 46px); font-weight: 400; line-height: 1.08; padding-bottom: 0.06em; }
.sub { margin: 4px 0 0; font-size: 13px; color: var(--ink-3); }
.desc { margin: 0; padding: 0 28px 20px; font-size: 13px; line-height: 1.55; color: var(--ink-2); max-width: 78ch; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }

.hub-tabs { display: flex; gap: 22px; padding: 0 28px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); overflow-x: auto; }
.hub-tabs button { position: relative; border: 0; background: transparent; padding: 14px 0; font-size: 13px; font-weight: 600; color: var(--ink-3); cursor: pointer; white-space: nowrap; }
.hub-tabs button.active { color: var(--ink); }
.hub-tabs button.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--acc); }

.hub-body { padding: 24px 28px; }
.table-scroll { overflow-x: auto; }
.mini-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.mini-table th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--ink-3); padding: 8px; border-bottom: 1px solid var(--line); text-align: center; }
.mini-table td { padding: 10px 8px; border-bottom: 1px solid color-mix(in srgb, var(--line) 65%, transparent); text-align: center; color: var(--ink-2); }
.mini-table .left { text-align: left; }
.team-inline { display: inline-flex; align-items: center; gap: 8px; color: var(--ink); text-decoration: none; font-weight: 600; }
.team-inline:hover { color: var(--acc); }
.t-crest { width: 20px; height: 20px; object-fit: contain; }
.live-chip { font-family: var(--font-mono); font-size: 10.5px; font-weight: 700; color: var(--acc); }

.event-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.ev-card { padding: 16px; border-radius: var(--r-lg); background: var(--tint); border: 1px solid var(--line); text-decoration: none; color: inherit; display: flex; flex-direction: column; gap: 8px; transition: border-color 0.2s ease, transform 0.2s ease; }
.ev-card:hover { border-color: var(--acc); transform: translateY(-2px); }
.ev-teams { display: flex; justify-content: space-between; gap: 10px; font-size: 13.5px; }
.mono { font-family: var(--font-mono); }
.strong { font-weight: 700; color: var(--ink); }
.acc { color: var(--acc); }
.muted { color: var(--ink-3); font-size: 11.5px; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
