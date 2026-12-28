<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { fetchTeamDetail } from '@services/sports/hubs.service'
import type { TeamDetailPayload } from '@/types/sports/hubs'

const route = useRoute()
const detail = ref<TeamDetailPayload | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const tab = ref<'fixtures' | 'results' | 'roster' | 'about'>('fixtures')

const profile = computed(() => detail.value?.profile ?? null)

function abbr(name: string | null | undefined): string {
  if (!name) return '—'
  return name.slice(0, 3).toUpperCase()
}

function fmtDate(iso: string | null): string {
  if (!iso) return 'TBD'
  return new Date(iso).toLocaleString('en-ZA', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

async function load(slug: string): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const data = await fetchTeamDetail(slug)
    detail.value = data
    if (data.upcoming.length) tab.value = 'fixtures'
    else if (data.results.length) tab.value = 'results'
    else if (data.roster.length) tab.value = 'roster'
    else tab.value = 'about'
  } catch {
    error.value = 'Could not load profile.'
    detail.value = null
  } finally {
    loading.value = false
  }
}

watch(
  () => String(route.params.slug ?? ''),
  (slug) => {
    if (slug) void load(slug)
  },
  { immediate: true },
)
</script>

<template>
  <div class="hub-page">
    <div class="hub-nav">
      <RouterLink :to="profile?.league_id ? `/sports/leagues/${profile.league_id}` : '/sports/matchday'" class="back-link">
        ← {{ profile?.league_name || 'Sports' }}
      </RouterLink>
    </div>

    <div v-if="loading" class="hub-state"><span class="loader-ring" /><span>Loading profile…</span></div>
    <div v-else-if="error || !profile" class="hub-state"><strong>{{ error || 'Not found' }}</strong></div>

    <template v-else>
      <article class="hub-hero">
        <div class="hero-top">
          <div class="crest-well">
            <img v-if="profile.badge_url" :src="profile.badge_url" alt="" class="crest" />
            <span v-else class="crest-fb">{{ abbr(profile.name) }}</span>
          </div>
          <div class="hero-copy">
            <span class="kicker">{{ profile.kind }}{{ profile.sport_slug ? ` · ${profile.sport_slug}` : '' }}</span>
            <h1>{{ profile.name }}</h1>
            <p class="sub">{{ [profile.stadium, profile.country, profile.formed_year].filter(Boolean).join(' · ') }}</p>
            <div v-if="detail?.form.length" class="form-row">
              <span v-for="(f, i) in detail.form" :key="i" class="form-pill" :class="f.result.toLowerCase()">{{ f.result }}</span>
            </div>
          </div>
          <img v-if="profile.jersey_url" :src="profile.jersey_url" alt="Kit" class="jersey-img" />
        </div>

        <div v-if="detail?.standings.length" class="standing-strip">
          <RouterLink
            v-for="st in detail.standings"
            :key="st.league_id"
            :to="`/sports/leagues/${st.league_id}`"
            class="st-pill"
          >
            <strong>#{{ st.rank }}</strong>
            <span>{{ st.league_name }}</span>
            <small class="mono">{{ st.played }}P · {{ st.points }}pts</small>
          </RouterLink>
        </div>

        <div class="hub-tabs">
          <button type="button" :class="{ active: tab === 'fixtures' }" @click="tab = 'fixtures'">Fixtures ({{ detail?.upcoming.length ?? 0 }})</button>
          <button type="button" :class="{ active: tab === 'results' }" @click="tab = 'results'">Results ({{ detail?.results.length ?? 0 }})</button>
          <button v-if="detail?.roster.length" type="button" :class="{ active: tab === 'roster' }" @click="tab = 'roster'">Squad ({{ detail.roster.length }})</button>
          <button type="button" :class="{ active: tab === 'about' }" @click="tab = 'about'">About</button>
        </div>

        <div class="hub-body">
          <div v-if="tab === 'fixtures'" class="event-grid">
            <RouterLink v-for="e in detail?.upcoming" :key="e.id" :to="`/sports/events/${e.id}`" class="ev-card">
              <strong>{{ e.home_team && e.away_team ? `${e.home_team} vs ${e.away_team}` : e.name }}</strong>
              <span class="mono muted">{{ fmtDate(e.starts_at) }}</span>
            </RouterLink>
            <p v-if="!detail?.upcoming.length" class="muted">No upcoming fixtures found in local DB.</p>
          </div>

          <div v-else-if="tab === 'results'" class="event-grid">
            <RouterLink v-for="e in detail?.results" :key="e.id" :to="`/sports/events/${e.id}`" class="ev-card">
              <div class="ev-row">
                <strong>{{ e.home_team && e.away_team ? `${e.home_team} vs ${e.away_team}` : e.name }}</strong>
                <span v-if="e.home_score != null && e.away_score != null" class="mono acc">{{ e.home_score }}–{{ e.away_score }}</span>
              </div>
              <span class="mono muted">{{ fmtDate(e.starts_at) }}</span>
            </RouterLink>
            <p v-if="!detail?.results.length" class="muted">No recent results found in local DB.</p>
          </div>

          <div v-else-if="tab === 'roster'" class="roster-grid">
            <div v-for="(p, i) in detail?.roster" :key="i" class="player-card">
              <img v-if="p.thumb_url" :src="p.thumb_url" alt="" class="p-img" />
              <span v-else class="p-num mono">{{ p.jersey || '·' }}</span>
              <div class="p-info">
                <strong>{{ p.name }}</strong>
                <small>{{ [p.position, p.nationality].filter(Boolean).join(' · ') }}</small>
              </div>
            </div>
          </div>

          <div v-else class="about-block">
            <p v-if="profile.description" class="desc">{{ profile.description }}</p>
            <p v-else class="muted">No biography available yet.</p>
            <a v-if="profile.website" :href="profile.website.startsWith('http') ? profile.website : `https://${profile.website}`" target="_blank" rel="noopener" class="web-link">
              Official site →
            </a>
          </div>
        </div>
      </article>
    </template>
  </div>
</template>

<style scoped>
.hub-page { display: flex; flex-direction: column; gap: 18px; padding-bottom: 52px; }
.back-link { font-size: 12.5px; font-weight: 600; color: var(--ink-2); text-decoration: none; }
.back-link:hover { color: var(--acc); }
.hub-state { min-height: 36vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--ink-3); }
.loader-ring { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--acc); animation: spin 0.8s linear infinite; }

.hub-hero { border-radius: var(--r-xxl); overflow: hidden; background: radial-gradient(ellipse 90% 70% at 15% -15%, color-mix(in srgb, var(--acc) 16%, transparent), transparent 68%), var(--surface); border: 1px solid var(--line); }
.hero-top { display: flex; align-items: center; gap: 20px; padding: 28px; flex-wrap: wrap; }
.crest-well { width: 76px; height: 76px; border-radius: 20px; display: grid; place-items: center; background: var(--tint-2); border: 1px solid var(--line); padding: 10px; flex-shrink: 0; }
.crest { width: 100%; height: 100%; object-fit: contain; }
.crest-fb { font-family: var(--font-mono); font-size: 16px; font-weight: 800; color: var(--acc); }
.hero-copy { display: flex; flex-direction: column; gap: 5px; flex: 1; min-width: 180px; }
.kicker { font-family: var(--font-mono); font-size: 10.5px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--acc); }
.hero-copy h1 { margin: 0; font-family: var(--font-serif); font-size: clamp(30px, 4vw, 46px); font-weight: 400; line-height: 1.08; padding-bottom: 0.06em; }
.sub { margin: 0; font-size: 13px; color: var(--ink-3); }
.jersey-img { width: 64px; height: 64px; object-fit: contain; opacity: 0.92; }

.form-row { display: inline-flex; gap: 5px; margin-top: 4px; }
.form-pill { width: 20px; height: 20px; border-radius: 5px; display: grid; place-items: center; font-family: var(--font-mono); font-size: 10px; font-weight: 800; }
.form-pill.w { background: rgba(46, 160, 67, 0.22); color: #56d364; }
.form-pill.d { background: var(--tint-2); color: var(--ink-3); }
.form-pill.l { background: rgba(248, 81, 73, 0.2); color: #ff7b72; }

.standing-strip { display: flex; flex-wrap: wrap; gap: 10px; padding: 0 28px 20px; }
.st-pill { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; background: var(--tint); border: 1px solid var(--line); color: var(--ink); text-decoration: none; font-size: 12.5px; }
.st-pill:hover { border-color: var(--acc); }
.st-pill strong { font-family: var(--font-mono); color: var(--acc); }
.st-pill small { color: var(--ink-3); }

.hub-tabs { display: flex; gap: 22px; padding: 0 28px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); overflow-x: auto; }
.hub-tabs button { position: relative; border: 0; background: transparent; padding: 14px 0; font-size: 13px; font-weight: 600; color: var(--ink-3); cursor: pointer; white-space: nowrap; }
.hub-tabs button.active { color: var(--ink); }
.hub-tabs button.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--acc); }

.hub-body { padding: 24px 28px; }
.event-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.ev-card { padding: 16px; border-radius: var(--r-lg); background: var(--tint); border: 1px solid var(--line); text-decoration: none; color: inherit; display: flex; flex-direction: column; gap: 8px; transition: border-color 0.2s ease, transform 0.2s ease; }
.ev-card:hover { border-color: var(--acc); transform: translateY(-2px); }
.ev-row { display: flex; justify-content: space-between; gap: 10px; }

.roster-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
.player-card { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: var(--r-md); background: var(--tint); border: 1px solid var(--line); }
.p-img { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
.p-num { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; background: var(--tint-2); color: var(--acc); font-weight: 800; flex-shrink: 0; }
.p-info { display: flex; flex-direction: column; min-width: 0; }
.p-info strong { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.p-info small { font-size: 11px; color: var(--ink-3); }

.desc { margin: 0 0 14px; font-size: 13.5px; line-height: 1.6; color: var(--ink-2); max-width: 78ch; }
.web-link { font-size: 13px; font-weight: 600; color: var(--acc); text-decoration: none; }
.mono { font-family: var(--font-mono); }
.acc { color: var(--acc); }
.muted { color: var(--ink-3); font-size: 12px; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
