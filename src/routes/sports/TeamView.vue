<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { fetchTeamDetail } from '@services/sports/hubs.service'
import { useSportsStore } from '@stores/sports/sports.store'
import type { TeamDetailPayload } from '@/types/sports/hubs'
import { safeHttpUrl } from './sports'

const route = useRoute()
const sports = useSportsStore()
const detail = ref<TeamDetailPayload | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)
const tab = ref<'fixtures' | 'results' | 'roster' | 'stats' | 'news' | 'about'>('fixtures')
const teamAccent = ref('#4fc3b4')

const profile = computed(() => detail.value?.profile ?? null)
const primaryStanding = computed(() => detail.value?.standings[0] ?? null)
const isFollowing = computed(() => {
  if (!profile.value || profile.value.kind === 'player') return false
  return sports.isFavorite('team', String(profile.value.sport_slug ?? ''), profile.value.name)
})

function toggleFollow(): void {
  if (!profile.value || profile.value.kind === 'player') return
  void sports.toggleFavorite({
    kind: 'team',
    sport_slug: String(profile.value.sport_slug ?? ''),
    name: profile.value.name,
    badge_url: profile.value.badge_url ?? null,
  })
}

function abbr(name: string | null | undefined): string {
  if (!name) return '—'
  return name.slice(0, 3).toUpperCase()
}

function fmtDate(iso: string | null): string {
  if (!iso) return 'TBD'
  return new Date(iso).toLocaleString('en-ZA', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

async function sampleAccent(url: string | null | undefined, name: string): Promise<string> {
  const n = name.toLowerCase()
  if (/barcelona/.test(n)) return '#e04f5f'
  if (/real madrid/.test(n)) return '#e6c56f'
  if (/arsenal|liverpool|manchester united|bayern/.test(n)) return '#e5484d'
  if (/chelsea|man city|manchester city|psg/.test(n)) return '#3b82f6'
  if (/australia|wallabies|dortmund/.test(n)) return '#f4c542'
  if (/springboks|south africa|ireland|celtic/.test(n)) return '#2ea043'
  if (!url) return '#4fc3b4'
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 24
        canvas.height = 24
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve('#4fc3b4')
        ctx.drawImage(img, 0, 0, 24, 24)
        const d = ctx.getImageData(0, 0, 24, 24).data
        let r = 0, g = 0, b = 0, count = 0
        for (let i = 0; i < d.length; i += 4) {
          const a = d[i + 3] ?? 0
          if (a < 160) continue
          const pr = d[i] ?? 0, pg = d[i + 1] ?? 0, pb = d[i + 2] ?? 0
          const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb)
          if (max - min < 32 || max < 40) continue
          r += pr; g += pg; b += pb; count++
        }
        if (!count) return resolve('#4fc3b4')
        resolve(`rgb(${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)})`)
      } catch {
        resolve('#4fc3b4')
      }
    }
    img.onerror = () => resolve('#4fc3b4')
    img.src = url
  })
}

let loadReqId = 0

async function load(slug: string): Promise<void> {
  const reqId = ++loadReqId
  loading.value = true
  error.value = null
  try {
    if (!sports.favorites.length) void sports.loadFavorites()
    const sport = typeof route.query.sport === 'string' ? route.query.sport : undefined
    const data = await fetchTeamDetail(slug, sport)
    if (reqId !== loadReqId) return
    detail.value = data
    const accent = await sampleAccent(data.profile.badge_url, data.profile.name)
    if (reqId !== loadReqId) return
    teamAccent.value = accent
    if (data.player_stats?.length) tab.value = 'stats'
    else if (data.upcoming.length) tab.value = 'fixtures'
    else if (data.results.length) tab.value = 'results'
    else if (data.roster.length) tab.value = 'roster'
    else tab.value = 'about'
  } catch {
    if (reqId !== loadReqId) return
    error.value = 'Could not load profile.'
    detail.value = null
  } finally {
    if (reqId === loadReqId) loading.value = false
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
  <div class="team-page" :style="{ '--t-acc': teamAccent }">
    <div v-if="loading" class="state-box"><span class="loader-ring" /><span>Loading profile…</span></div>
    <div v-else-if="error || !profile" class="state-box">
      <strong>{{ error || 'Not found' }}</strong>
      <button v-if="error" type="button" class="retry-btn" @click="load(String(route.params.slug ?? ''))">Retry</button>
    </div>

    <template v-else>
      <Teleport to="body">
        <div class="hub-aurora" :style="{ '--t-acc': teamAccent }" aria-hidden="true">
          <div class="hub-blob b1" />
          <div class="hub-blob b2" />
          <div
            v-if="profile.banner_url"
            class="hub-aurora-art"
            :style="{ backgroundImage: `url(${profile.banner_url})` }"
          />
        </div>
      </Teleport>

      <!-- Open Floating Poster Hero over Full-Page Aurora -->
      <section class="poster-hero">
        <div class="hero-top-nav">
          <RouterLink :to="profile?.league_id ? `/sports/leagues/${profile.league_id}` : '/sports/matchday'" class="back-link">
            ← {{ profile?.league_name || 'Sports' }}
          </RouterLink>
        </div>

        <div class="hero-inner">
          <div class="hero-left">
            <div class="crest-stage">
              <img v-if="profile.badge_url" :src="profile.badge_url" alt="" class="crest-img" />
              <span v-else class="crest-fb">{{ abbr(profile.name) }}</span>
            </div>
            <div class="identity">
              <span class="eyebrow">
                {{ profile.kind }}<template v-if="profile.sport_slug"> · {{ profile.sport_slug }}</template>
              </span>
              <h1 class="team-name">{{ profile.name }}</h1>
              <p class="meta-line">
                <span v-if="profile.stadium">{{ profile.stadium }}</span>
                <span v-if="profile.country">{{ profile.country }}</span>
                <span v-if="profile.formed_year">Est. {{ profile.formed_year }}</span>
              </p>
            </div>
          </div>

          <div class="hero-actions">
            <button
              v-if="profile.kind !== 'player'"
              type="button"
              class="follow-btn"
              :class="{ active: isFollowing }"
              :aria-pressed="isFollowing"
              @click="toggleFollow"
            >
              <span aria-hidden="true">{{ isFollowing ? '★' : '☆' }}</span>
              <span>{{ isFollowing ? 'Following' : 'Follow' }}</span>
            </button>
            <div v-if="profile.jersey_url" class="kit-stage">
              <img :src="profile.jersey_url" alt="Team kit" class="kit-img" />
            </div>
          </div>
        </div>

        <!-- Editorial Standing Ledger Ribbon (replaces the awkward chip) -->
        <RouterLink
          v-if="primaryStanding"
          :to="`/sports/leagues/${primaryStanding.league_id}`"
          class="ledger-ribbon"
        >
          <div class="lr-rank">
            <small>POS</small>
            <strong>{{ primaryStanding.rank }}</strong>
          </div>
          <div class="lr-league">
            <img v-if="primaryStanding.league_badge_url" :src="primaryStanding.league_badge_url" alt="" class="lr-badge" />
            <div>
              <b>{{ primaryStanding.league_name }}</b>
              <span>{{ primaryStanding.season || 'Current season' }}</span>
            </div>
          </div>
          <div class="lr-stats">
            <div><small>P</small><b class="mono">{{ primaryStanding.played }}</b></div>
            <div><small>W</small><b class="mono">{{ primaryStanding.won }}</b></div>
            <div><small>D</small><b class="mono">{{ primaryStanding.drawn }}</b></div>
            <div><small>L</small><b class="mono">{{ primaryStanding.lost }}</b></div>
            <div><small>GD</small><b class="mono">{{ primaryStanding.gd > 0 ? `+${primaryStanding.gd}` : primaryStanding.gd }}</b></div>
            <div class="pts"><small>PTS</small><b class="mono">{{ primaryStanding.points }}</b></div>
          </div>
          <div v-if="detail?.form.length" class="lr-form">
            <span v-for="(f, i) in detail.form" :key="i" class="form-dot" :class="f.result.toLowerCase()">{{ f.result }}</span>
          </div>
          <span class="lr-arrow" aria-hidden="true">→</span>
        </RouterLink>
        <!-- Player Vitals Ribbon (editorial ledger style) -->
        <div v-else-if="profile.kind === 'player' && profile.vitals" class="ledger-ribbon vitals-ribbon">
          <div v-if="profile.vitals.number" class="lr-rank">
            <small>NO.</small>
            <strong>{{ profile.vitals.number }}</strong>
          </div>
          <div class="lr-stats vitals-grid">
            <div v-if="profile.vitals.position"><small>POS</small><b>{{ profile.vitals.position }}</b></div>
            <div v-if="profile.vitals.height"><small>HEIGHT</small><b class="mono">{{ profile.vitals.height }}</b></div>
            <div v-if="profile.vitals.weight"><small>WEIGHT</small><b class="mono">{{ profile.vitals.weight }}</b></div>
            <div v-if="profile.vitals.foot"><small>FOOT</small><b>{{ profile.vitals.foot }}</b></div>
            <div v-if="profile.vitals.national_team"><small>COUNTRY</small><b>{{ profile.vitals.national_team }}</b></div>
            <div v-if="profile.vitals.value" class="pts"><small>VALUE</small><b class="mono">{{ profile.vitals.value }}</b></div>
          </div>
        </div>
      </section>

      <section v-if="detail?.season_splits" class="splits-strip">
        <div class="sp-cell"><small>RECORD</small><b class="mono">{{ detail.season_splits.wins }}W–{{ detail.season_splits.draws }}D–{{ detail.season_splits.losses }}L</b></div>
        <div class="sp-cell"><small>HOME</small><b class="mono">{{ detail.season_splits.home.wins }}-{{ detail.season_splits.home.draws }}-{{ detail.season_splits.home.losses }}</b></div>
        <div class="sp-cell"><small>AWAY</small><b class="mono">{{ detail.season_splits.away.wins }}-{{ detail.season_splits.away.draws }}-{{ detail.season_splits.away.losses }}</b></div>
        <div class="sp-cell"><small>AVG FOR / AG</small><b class="mono">{{ detail.season_splits.avg_gf }} / {{ detail.season_splits.avg_ga }}</b></div>
        <div class="sp-cell"><small>CLEAN SHEETS</small><b class="mono">{{ detail.season_splits.clean_sheets }}</b></div>
        <div v-if="detail.season_splits.streak" class="sp-cell"><small>STREAK</small><b class="mono acc">{{ detail.season_splits.streak }}</b></div>
      </section>

      <!-- Clean Tabs (zero bracketed numbers!) -->
      <nav class="open-tabs" aria-label="Team sections">
        <button v-if="detail?.player_stats?.length" type="button" :class="{ active: tab === 'stats' }" @click="tab = 'stats'">Stats</button>
        <button type="button" :class="{ active: tab === 'fixtures' }" @click="tab = 'fixtures'">Fixtures</button>
        <button type="button" :class="{ active: tab === 'results' }" @click="tab = 'results'">Results</button>
        <button v-if="detail?.roster.length" type="button" :class="{ active: tab === 'roster' }" @click="tab = 'roster'">Squad</button>
        <button v-if="detail?.news?.length" type="button" :class="{ active: tab === 'news' }" @click="tab = 'news'">News</button>
        <button type="button" :class="{ active: tab === 'about' }" @click="tab = 'about'">About</button>
      </nav>

      <!-- Seamless Open Content (NO card-in-card!) -->
      <section class="open-stage">
        <Transition name="hub-tab" mode="out-in">
        <div v-if="tab === 'fixtures'" key="fixtures" class="ledger-list">
          <component
            :is="e.id > 0 ? RouterLink : 'div'"
            v-for="e in detail?.upcoming"
            :key="`${e.id}-${e.starts_at}-${e.home_team}-${e.away_team}`"
            :to="e.id > 0 ? `/sports/events/${e.id}` : undefined"
            class="match-line"
            :class="{ static: e.id <= 0 }"
          >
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
            <span class="ml-comp">{{ e.league_name || e.sport_slug }}</span>
            <span v-if="e.id > 0" class="ml-arrow">→</span>
            <span v-else class="ml-arrow" />
          </component>
          <div v-if="!detail?.upcoming.length" class="empty-line">No upcoming fixtures scheduled yet.</div>
        </div>

        <div v-else-if="tab === 'results'" key="results" class="ledger-list">
          <component
            :is="e.id > 0 ? RouterLink : 'div'"
            v-for="e in detail?.results"
            :key="`${e.id}-${e.starts_at}-${e.home_team}-${e.away_team}`"
            :to="e.id > 0 ? `/sports/events/${e.id}` : undefined"
            class="match-line"
            :class="{ static: e.id <= 0 }"
          >
            <span class="ml-when mono">{{ fmtDate(e.starts_at) }}</span>
            <div class="ml-teams">
              <img v-if="e.home_badge_url" :src="e.home_badge_url" alt="" class="ml-crest" />
              <strong>{{ e.home_team || e.name }}</strong>
              <span v-if="e.home_score != null && e.away_score != null" class="score-pill mono">
                {{ e.home_score }}–{{ e.away_score }}
              </span>
              <em v-else class="ml-vs">vs</em>
              <strong v-if="e.away_team">{{ e.away_team }}</strong>
              <img v-if="e.away_badge_url" :src="e.away_badge_url" alt="" class="ml-crest" />
            </div>
            <span class="ml-comp">{{ e.league_name || e.sport_slug }}</span>
            <span v-if="e.id > 0" class="ml-arrow">→</span>
            <span v-else class="ml-arrow" />
          </component>
          <div v-if="!detail?.results.length" class="empty-line">No recent results recorded yet.</div>
        </div>

        <div v-else-if="tab === 'roster'" key="roster" class="roster-ledger">
          <RouterLink
            v-for="(p, i) in detail?.roster"
            :key="i"
            :to="`/sports/teams/${encodeURIComponent(String(p.id || p.name))}`"
            class="roster-row"
          >
            <span class="rr-num mono">{{ p.jersey || '—' }}</span>
            <div class="rr-photo">
              <img v-if="p.thumb_url" :src="p.thumb_url" alt="" />
              <span v-else class="mono">{{ abbr(p.name) }}</span>
            </div>
            <div class="rr-meta">
              <strong>{{ p.name }}</strong>
              <small v-if="p.nationality">{{ p.nationality }}</small>
            </div>
            <span v-if="p.position" class="pos-tag">{{ p.position }}</span>
          </RouterLink>
        </div>

        <div v-else-if="tab === 'stats'" key="stats" class="pstats-wrap">
          <div v-for="(cat, ci) in detail?.player_stats" :key="ci" class="pstat-block">
            <div class="pstat-head">{{ cat.title }}</div>
            <div class="table-scroll">
              <table class="pstat-table">
                <thead>
                  <tr>
                    <th class="left">Season</th>
                    <th v-for="lbl in cat.labels" :key="lbl">{{ lbl }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(r, ri) in cat.rows" :key="ri">
                    <td class="left mono strong">{{ r.season }}</td>
                    <td v-for="(val, vi) in r.stats" :key="vi" class="mono">{{ val }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div v-else-if="tab === 'news'" key="news" class="news-block" style="margin-top: 0">
          <component
            :is="safeHttpUrl(n.url) ? 'a' : 'div'"
            v-for="(n, ni) in detail?.news"
            :key="ni"
            :href="safeHttpUrl(n.url) ?? undefined"
            :target="safeHttpUrl(n.url) ? '_blank' : undefined"
            :rel="safeHttpUrl(n.url) ? 'noopener noreferrer' : undefined"
            class="news-row"
          >
            <img v-if="n.image_url" :src="n.image_url" alt="" class="news-thumb" />
            <div class="news-copy">
              <strong>{{ n.headline }}</strong>
              <small v-if="n.description">{{ n.description }}</small>
            </div>
            <span class="news-src mono">{{ n.source }}</span>
          </component>
        </div>

        <div v-else key="about" class="about-editorial">
          <p v-if="profile.description" class="bio-text">{{ profile.description }}</p>
          <p v-else class="empty-line">No club biography available yet.</p>
          <a
            v-if="profile.website"
            :href="profile.website.startsWith('http') ? profile.website : `https://${profile.website}`"
            target="_blank"
            rel="noopener"
            class="site-cta"
          >
            Official website →
          </a>
        </div>
        </Transition>
      </section>
    </template>
  </div>
</template>

<style scoped>
.team-page { display: flex; flex-direction: column; gap: 22px; padding-bottom: 60px; }
.splits-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 12px 20px;
  padding: 14px 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}
.sp-cell { display: flex; flex-direction: column; gap: 2px; }
.sp-cell small { font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.1em; color: var(--ink-3); }
.sp-cell b { font-size: 14px; font-weight: 700; color: var(--ink); }
.sp-cell b.acc { color: var(--t-acc); }
.news-block { margin-top: 24px; display: flex; flex-direction: column; }
.news-head { font-family: var(--font-mono); font-size: 10px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: var(--t-acc); margin-bottom: 8px; }
.news-row { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-bottom: 1px solid var(--line); color: var(--ink); text-decoration: none; }
.news-row:hover strong { color: var(--t-acc); }
.news-thumb { width: 64px; height: 42px; object-fit: cover; border-radius: 6px; flex-shrink: 0; }
.news-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.news-copy strong { font-size: 13.5px; font-weight: 600; }
.news-copy small { font-size: 12px; color: var(--ink-3); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.news-src { font-size: 10px; color: var(--ink-3); flex-shrink: 0; }

.back-link { font-size: 12.5px; font-weight: 600; color: var(--ink-2); text-decoration: none; }
.back-link:hover { color: var(--t-acc); }
.state-box { min-height: 36vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; color: var(--ink-3); }
.loader-ring { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--line); border-top-color: var(--t-acc); animation: spin 0.8s linear infinite; }
.retry-btn { border: 1px solid var(--line-strong); background: var(--tint); color: var(--ink); border-radius: 999px; padding: 7px 16px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
.retry-btn:hover { border-color: var(--t-acc); color: var(--t-acc); }

.poster-hero {
  animation: hubFade 0.35s cubic-bezier(0.22, 1, 0.36, 1) both;
  position: relative;
  z-index: 1;
  background: transparent;
  border: 0;
}
.hero-top-nav { position: relative; z-index: 2; padding: 8px 0 0; }
.hero-banner-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  opacity: 0.14;
  filter: blur(8px) saturate(1.1);
  transform: scale(1.06);
}
.hero-glow {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse 65% 95% at 10% 0%, color-mix(in srgb, var(--t-acc) 28%, transparent), transparent 68%),
    radial-gradient(ellipse 50% 70% at 92% 30%, color-mix(in srgb, var(--t-acc) 14%, transparent), transparent 66%),
    linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--amb) 55%, transparent) 100%);
}
.hero-inner {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: clamp(24px, 4vw, 44px) 0 28px;
  flex-wrap: wrap;
}
.hero-left { display: flex; align-items: center; gap: 22px; min-width: 0; flex: 1; }
.crest-stage {
  width: clamp(78px, 9vw, 108px);
  height: clamp(78px, 9vw, 108px);
  border-radius: 26px;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--amb) 45%, transparent);
  border: 1px solid color-mix(in srgb, var(--t-acc) 28%, var(--line-strong));
  box-shadow: 0 20px 44px -18px color-mix(in srgb, var(--t-acc) 55%, transparent);
  padding: 14px;
  flex-shrink: 0;
}
.crest-img { width: 100%; height: 100%; object-fit: contain; }
.crest-fb { font-family: var(--font-mono); font-size: 20px; font-weight: 800; color: var(--t-acc); }
.identity { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.eyebrow { font-family: var(--font-mono); font-size: 10.5px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: var(--t-acc); }
.team-name { margin: 0; font-family: var(--font-serif); font-size: clamp(42px, 6vw, 68px); font-weight: 400; line-height: 0.98; padding-bottom: 0.08em; color: var(--ink); letter-spacing: -0.01em; }
.meta-line { margin: 0; display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 13px; color: var(--ink-2); }
.meta-line span + span::before { content: '·'; margin-right: 14px; color: var(--ink-3); }

.hero-actions { display: flex; align-items: center; gap: 16px; flex-shrink: 0; }
.follow-btn {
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
.follow-btn:hover { border-color: var(--t-acc); color: var(--t-acc); }
.follow-btn.active {
  border-color: color-mix(in srgb, var(--t-acc) 55%, transparent);
  background: color-mix(in srgb, var(--t-acc) 18%, transparent);
  color: var(--t-acc);
}
.kit-stage {
  width: 96px;
  height: 96px;
  display: grid;
  place-items: center;
  border-radius: 22px;
  background: radial-gradient(circle, color-mix(in srgb, var(--t-acc) 20%, transparent), transparent 70%);
  flex-shrink: 0;
}
.kit-img { width: 82px; height: 82px; object-fit: contain; filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.45)); }

/* Full-width Editorial Standing Ledger Ribbon */
.ledger-ribbon {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: auto minmax(160px, 1fr) auto auto auto;
  align-items: center;
  gap: 20px;
  padding: 16px 0;
  border-top: 1px solid color-mix(in srgb, var(--t-acc) 22%, var(--line));
  border-bottom: 1px solid var(--line);
  background: transparent;
  text-decoration: none;
  color: inherit;
  transition: background 0.2s ease;
}
.ledger-ribbon:hover { background: color-mix(in srgb, var(--t-acc) 8%, color-mix(in srgb, var(--amb) 50%, transparent)); }
.lr-rank { display: flex; align-items: baseline; gap: 8px; padding-right: 20px; border-right: 1px solid var(--line); }
.lr-rank small { font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.14em; color: var(--ink-3); }
.lr-rank strong { font-family: var(--font-serif); font-size: 38px; font-weight: 400; line-height: 0.9; color: var(--t-acc); }
.lr-league { display: flex; align-items: center; gap: 10px; min-width: 0; }
.lr-badge { width: 26px; height: 26px; object-fit: contain; flex-shrink: 0; }
.lr-league div { display: flex; flex-direction: column; min-width: 0; }
.lr-league b { font-size: 13.5px; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lr-league span { font-size: 11.5px; color: var(--ink-3); }
.lr-stats { display: flex; gap: 18px; }
.lr-stats > div { display: flex; flex-direction: column; align-items: center; gap: 1px; }
.lr-stats small { font-family: var(--font-mono); font-size: 9px; letter-spacing: 0.1em; color: var(--ink-3); }
.lr-stats b { font-size: 13.5px; color: var(--ink-2); }
.lr-stats .pts b { color: var(--t-acc); font-weight: 800; }
.lr-form { display: flex; gap: 4px; }
.form-dot { width: 19px; height: 19px; border-radius: 5px; display: grid; place-items: center; font-family: var(--font-mono); font-size: 9.5px; font-weight: 800; }
.form-dot.w { background: rgba(46, 160, 67, 0.22); color: #56d364; }
.form-dot.d { background: var(--tint-2); color: var(--ink-3); }
.form-dot.l { background: rgba(248, 81, 73, 0.2); color: #ff7b72; }
.lr-arrow { color: var(--ink-3); transition: transform 0.2s ease, color 0.2s ease; }
.ledger-ribbon:hover .lr-arrow { transform: translateX(4px); color: var(--t-acc); }

/* Clean Open Tabs */
.open-tabs { display: flex; gap: 28px; border-bottom: 1px solid var(--line); padding: 0 4px; flex-wrap: wrap; }
.open-tabs button { position: relative; border: 0; background: transparent; padding: 12px 0 14px; font-size: 13.5px; font-weight: 600; color: var(--ink-3); cursor: pointer; white-space: nowrap; transition: color 0.2s ease; }
.open-tabs button:hover { color: var(--ink-2); }
.open-tabs button.active { color: var(--ink); }
.open-tabs button.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--t-acc); border-radius: 2px; }

/* Seamless Open Ledger Rows */
.open-stage { min-height: 160px; }
.ledger-list { display: flex; flex-direction: column; }
.match-line {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr) 160px 24px;
  align-items: center;
  gap: 16px;
  padding: 16px 8px;
  border-bottom: 1px solid var(--line);
  text-decoration: none;
  color: inherit;
  transition: background 0.16s ease;
}
.match-line:hover { background: var(--tint); }
.match-line.static:hover { background: transparent; }
.ml-fb { width: 22px; height: 22px; border-radius: 6px; display: inline-grid; place-items: center; background: var(--tint-2); border: 1px solid var(--line); font-family: var(--font-mono); font-size: 8px; font-weight: 800; color: var(--ink-2); flex-shrink: 0; }
.ml-when { font-size: 12px; color: var(--ink-3); }
.ml-teams { display: flex; align-items: center; gap: 10px; font-size: 14.5px; min-width: 0; flex-wrap: wrap; }
.ml-crest { width: 22px; height: 22px; object-fit: contain; flex-shrink: 0; }
.ml-vs { font-family: var(--font-serif); font-style: italic; color: var(--ink-3); }
.score-pill { padding: 3px 10px; border-radius: 999px; background: color-mix(in srgb, var(--t-acc) 16%, transparent); color: var(--t-acc); font-size: 13px; font-weight: 800; }
.ml-comp { font-size: 12px; color: var(--ink-3); text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ml-arrow { color: var(--ink-3); text-align: right; }
.match-line:hover .ml-arrow { color: var(--t-acc); }
.empty-line { padding: 32px 0; font-size: 13.5px; color: var(--ink-3); }

/* Open Hairline Roster Ledger (zero card-in-card) */
.roster-ledger { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); column-gap: 36px; }
.roster-row {
  display: grid;
  grid-template-columns: 32px 42px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 12px 6px;
  border-bottom: 1px solid var(--line);
  text-decoration: none;
  color: inherit;
  transition: background 0.15s ease;
}
.roster-row:hover { background: var(--tint); }
.rr-num { font-size: 13px; font-weight: 800; color: var(--t-acc); text-align: center; }
.rr-photo { width: 42px; height: 42px; border-radius: 50%; overflow: hidden; background: var(--tint-2); display: grid; place-items: center; font-size: 10.5px; font-weight: 800; color: var(--ink-3); }
.rr-photo img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
.rr-meta { display: flex; flex-direction: column; min-width: 0; }
.rr-meta strong { font-size: 14px; font-weight: 600; color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rr-meta small { font-size: 11.5px; color: var(--ink-3); }
.pos-tag { font-family: var(--font-mono); font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-2); }

.about-editorial { max-width: 72ch; padding: 8px 0; }
.bio-text { margin: 0 0 18px; font-size: 14.5px; line-height: 1.7; color: var(--ink-2); }
.site-cta { font-size: 13px; font-weight: 700; color: var(--t-acc); text-decoration: none; }

.vitals-ribbon { grid-template-columns: auto 1fr; }
.vitals-grid { flex-wrap: wrap; gap: 18px 28px; }
.pstats-wrap { display: flex; flex-direction: column; gap: 28px; }
.pstat-head { font-family: var(--font-mono); font-size: 10.5px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--t-acc); margin-bottom: 10px; }
.table-scroll { overflow-x: auto; }
.pstat-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.pstat-table th { font-size: 11px; font-weight: 600; letter-spacing: 0.04em; color: var(--ink-2); padding: 10px 12px 12px; border-bottom: 1px solid var(--line); text-align: center; white-space: nowrap; }
.pstat-table td { padding: 11px 10px; border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent); text-align: center; color: var(--ink-2); }
.pstat-table .left { text-align: left; }
.pstat-table .strong { color: var(--ink); font-weight: 700; }
.pstat-table tbody tr:hover td { background: var(--tint); }

.mono { font-family: var(--font-mono); }
.open-tabs, .open-stage { position: relative; z-index: 1; }
.hub-aurora { position: fixed; inset: -10% 0 -25%; pointer-events: none; z-index: 0; overflow: hidden; }
.hub-blob { position: absolute; border-radius: 50%; filter: blur(90px); opacity: 0.36; }
.hub-blob.b1 { width: 520px; height: 520px; background: var(--t-acc); top: -120px; left: 6%; }
.hub-blob.b2 { width: 460px; height: 460px; background: var(--t-acc); top: 40px; right: -80px; opacity: 0.2; }
.hub-aurora-art {
  position: absolute;
  inset: 0 0 24%;
  background-size: cover;
  background-position: center center;
  filter: blur(22px) saturate(1.25);
  opacity: 0.34;
  mask-image: linear-gradient(to bottom, #000 0%, rgb(0 0 0 / 0.7) 58%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, rgb(0 0 0 / 0.7) 58%, transparent 100%);
}
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes hubFade { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
.hub-tab-enter-active, .hub-tab-leave-active { transition: opacity 0.18s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1); }
.hub-tab-enter-from { opacity: 0; transform: translateY(8px); }
.hub-tab-leave-to { opacity: 0; transform: translateY(-6px); }

@media (max-width: 820px) {
  .ledger-ribbon { grid-template-columns: auto 1fr auto; gap: 14px; }
  .lr-stats, .lr-form { display: none; }
  .match-line { grid-template-columns: 1fr auto; gap: 6px; }
  .ml-when, .ml-comp { display: none; }
}
</style>
