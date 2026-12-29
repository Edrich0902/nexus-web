<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import IndexTemplate from '@design/templates/IndexTemplate.vue'
import NxStage from '@design/components/NxStage.vue'
import NxIcon from '@design/components/NxIcon.vue'
import NxSectionHeader from '@design/components/NxSectionHeader.vue'
import NxEmptyState from '@design/components/NxEmptyState.vue'
import NxPillNav, { type PillNavItem } from '@design/components/NxPillNav.vue'
import NxSkeletonRows from '@design/components/skeletons/NxSkeletonRows.vue'
import type { ViewState } from '@design/templates/types'
import NexusSportIcon from '@components/nexus-sport-icon/NexusSportIcon.vue'
import NexusTeamBadge from '@components/nexus-team-badge/NexusTeamBadge.vue'
import CollectionFields from '@routes/collections/CollectionFields.vue'
import { plural, type CollectionField } from '@routes/collections/collectionFields'
import { fetchFollowingFeed, searchSports } from '@services/sports/hubs.service'
import type { SportsNewsItem, SportsSearchPayload } from '@/types/sports/hubs'
import { useSportsStore } from '@stores/sports/sports.store'
import { SPORT_LABELS, type SportsEventSummary, type SportsSlug } from '@/types/sports/sports'
import SportsEventRow from './SportsEventRow.vue'
import SportsTable from './SportsTable.vue'
import {
  eventName,
  eventWhen,
  hasMatchup,
  hasScore,
  safeHttpUrl,
  sizedImage,
  tableRows,
  teamLabel,
} from './sports'

const route = useRoute()
const sports = useSportsStore()

const slug = computed(() => String(route.params.sport ?? 'football') as SportsSlug | 'following')
const isFollowing = computed(() => slug.value === 'following')
const label = computed(() => (isFollowing.value ? 'Following' : (SPORT_LABELS[slug.value as SportsSlug] ?? slug.value)))

const globalQuery = ref('')
const searchResults = ref<SportsSearchPayload | null>(null)
const searchLoading = ref(false)
const showFilters = ref(false)
const showAllUpcoming = ref(false)
const showAllRecent = ref(false)
const selectedTableIdx = ref(0)
const dateWindow = ref<'all' | 'today' | 'week' | 'month'>('all')
const statusFilter = ref<'all' | 'upcoming' | 'results'>('all')
const groupByLeague = ref(false)
const selectedLeague = ref<string>('')
const favoritesOnly = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | null = null
let searchReqId = 0

watch(globalQuery, (q) => {
  if (searchTimer) clearTimeout(searchTimer)
  const clean = q.trim()
  if (clean.length < 2) {
    searchResults.value = null
    searchLoading.value = false
    return
  }
  searchLoading.value = true
  searchTimer = setTimeout(async () => {
    const reqId = ++searchReqId
    try {
      const res = await searchSports(clean)
      if (reqId === searchReqId) searchResults.value = res
    } catch {
      if (reqId === searchReqId) searchResults.value = null
    } finally {
      if (reqId === searchReqId) searchLoading.value = false
    }
  }, 240)
})

const activeFilterCount = computed(() =>
  (selectedLeague.value ? 1 : 0) +
  (dateWindow.value !== 'all' ? 1 : 0) +
  (statusFilter.value !== 'all' ? 1 : 0) +
  (favoritesOnly.value ? 1 : 0) +
  (groupByLeague.value ? 1 : 0),
)

watch(slug, async (s) => {
  globalQuery.value = ''
  searchResults.value = null
  selectedLeague.value = ''
  favoritesOnly.value = false
  dateWindow.value = 'all'
  statusFilter.value = 'all'
  showFilters.value = false
  showAllUpcoming.value = false
  showAllRecent.value = false
  selectedTableIdx.value = 0
  if (s === 'following') {
    await sports.loadFavorites()
    await loadFollowingFeed()
  } else {
    void sports.loadSport(s)
    void sports.loadFavorites()
  }
}, { immediate: true })

const overview = computed(() => (isFollowing.value ? null : (sports.overview?.sport === slug.value ? sports.overview : null)))

const hasLive = computed(() => {
  const o = overview.value
  if (!o) return false
  return [...o.upcoming, ...o.recent].some((e) => e.is_live)
})

let liveTimer: ReturnType<typeof setInterval> | null = null
function stopLivePoll(): void {
  if (liveTimer) {
    clearInterval(liveTimer)
    liveTimer = null
  }
}

watch(
  hasLive,
  (live) => {
    stopLivePoll()
    if (live) {
      liveTimer = setInterval(() => {
        if (document.visibilityState === 'visible') {
          void sports.refreshSportSilent(slug.value)
        }
      }, 60_000)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  stopLivePoll()
  if (searchTimer) clearTimeout(searchTimer)
})

const state = computed<ViewState>(() => {
  if (isFollowing.value) return 'ready'
  if (!overview.value) return sports.overviewLoading ? 'loading' : 'error'
  const o = overview.value
  return o.leagues.length || o.upcoming.length || o.recent.length ? 'ready' : 'empty'
})

const nav = computed<PillNavItem[]>(() => [
  {
    key: 'following',
    label: 'Following',
    to: { name: 'sports-sport', params: { sport: 'following' } },
  },
  ...(Object.keys(SPORT_LABELS) as SportsSlug[]).map((s) => ({
    key: s,
    label: SPORT_LABELS[s],
    to: { name: 'sports-sport', params: { sport: s } },
  })),
])

function matchesFilters(e: { league_name: string | null; home_team: string | null; away_team: string | null; name: string; starts_at?: string | null }): boolean {
  if (favoritesOnly.value) {
    const favLeague = sports.isFavorite('league', slug.value, e.league_name)
    const favHome = sports.isFavorite('team', slug.value, e.home_team)
    const favAway = sports.isFavorite('team', slug.value, e.away_team)
    if (!favLeague && !favHome && !favAway) return false
  }
  if (selectedLeague.value && e.league_name !== selectedLeague.value) return false
  if (dateWindow.value !== 'all' && e.starts_at) {
    const days = Math.abs(Date.now() - new Date(e.starts_at).getTime()) / 86_400_000
    if (dateWindow.value === 'today' && days > 1) return false
    if (dateWindow.value === 'week' && days > 7) return false
    if (dateWindow.value === 'month' && days > 30) return false
  }
  return true
}

const favTeams = computed(() => sports.favorites.filter((f) => f.kind === 'team'))
const favLeagues = computed(() => sports.favorites.filter((f) => f.kind === 'league'))

const followingLoading = ref(false)
const followingUpcoming = ref<SportsEventSummary[]>([])
const followingRecent = ref<SportsEventSummary[]>([])
const followingNews = ref<SportsNewsItem[]>([])
let followingReqId = 0

async function loadFollowingFeed(): Promise<void> {
  const reqId = ++followingReqId
  followingLoading.value = true
  try {
    const feed = await fetchFollowingFeed()
    if (reqId !== followingReqId) return
    followingUpcoming.value = [...(feed.live ?? []), ...(feed.upcoming ?? [])].slice(0, 25) as unknown as SportsEventSummary[]
    followingRecent.value = (feed.recent ?? []).slice(0, 25) as unknown as SportsEventSummary[]
    followingNews.value = feed.news ?? []
  } catch {
    if (reqId === followingReqId) {
      followingUpcoming.value = []
      followingRecent.value = []
      followingNews.value = []
    }
  } finally {
    if (reqId === followingReqId) followingLoading.value = false
  }
}

watch(
  [isFollowing, () => sports.favorites.length],
  ([active]) => {
    if (active) void loadFollowingFeed()
  },
)

const allUpcoming = computed(() => overview.value?.upcoming ?? [])
const allRecent = computed(() => overview.value?.recent ?? [])
const live = computed(() => {
  const seen = new Set<number>()
  return [...allUpcoming.value, ...allRecent.value].filter((e) => {
    if (!e.is_live || seen.has(e.id) || !matchesFilters(e)) return false
    seen.add(e.id)
    return true
  })
})
const upcoming = computed(() =>
  statusFilter.value === 'results' ? [] : allUpcoming.value.filter((e) => !e.is_live && matchesFilters(e)),
)
const recent = computed(() =>
  statusFilter.value === 'upcoming' ? [] : allRecent.value.filter((e) => !e.is_live && matchesFilters(e)),
)

function groupEvents(list: SportsEventSummary[]): Array<{ league: string; events: SportsEventSummary[] }> {
  const map = new Map<string, SportsEventSummary[]>()
  for (const e of list) {
    const k = e.league_name ?? 'Other'
    const bucket = map.get(k)
    if (bucket) bucket.push(e)
    else map.set(k, [e])
  }
  return [...map.entries()].map(([league, events]) => ({ league, events }))
}

const upcomingGroups = computed(() => groupEvents(upcoming.value))
const recentGroups = computed(() => groupEvents(recent.value))
const majors = computed(() => (overview.value?.majors ?? []).filter(matchesFilters))
const leagues = computed(() => overview.value?.leagues ?? [])
const tables = computed(() => (overview.value?.standings ?? []).filter((b) => b.rows?.length))
const visibleUpcoming = computed(() => (showAllUpcoming.value ? upcoming.value : upcoming.value.slice(0, 5)))
const visibleRecent = computed(() => (showAllRecent.value ? recent.value : recent.value.slice(0, 5)))
const activeTable = computed(() => {
  if (!tables.value.length) return null
  const idx = Math.min(selectedTableIdx.value, tables.value.length - 1)
  return tables.value[idx] ?? null
})
function tableBadge(leagueId: number | null | undefined, direct?: string | null): string | null {
  if (direct) return direct
  if (!leagueId) return null
  return leagues.value.find((lg) => lg.id === leagueId)?.badge_url ?? null
}

const activeTablePreview = computed(() => {
  const b = activeTable.value
  if (!b) return null
  return { ...b, rows: (b.rows ?? []).slice(0, 5) }
})

const hero = computed(() => {
  const next = upcoming.value[0]
  if (next) return { event: next, kind: 'Next up' }
  const last = recent.value[0]
  return last ? { event: last, kind: 'Latest' } : null
})

const heading = computed(() => {
  if (isFollowing.value) return { title: 'Following', accent: 'feed' }
  const e = hero.value?.event
  if (!e) return { title: label.value, accent: 'on hold' }
  if (!hasMatchup(e)) return { title: eventName(e), accent: '' }
  const home = teamLabel(e.home_team, slug.value as SportsSlug)
  const away = teamLabel(e.away_team, slug.value as SportsSlug)
  if (hasScore(e)) return { title: `${home} ${e.home_score ?? 0}–${e.away_score ?? 0}`, accent: away }
  return { title: home, accent: `vs ${away}` }
})

const eyebrow = computed(() => {
  if (isFollowing.value) return 'Sports · Following'
  return [label.value, hero.value?.kind, hero.value?.event.series ?? hero.value?.event.league_name].filter(Boolean).join(' · ')
})

const lede = computed(() => {
  if (isFollowing.value) {
    return favTeams.value.length || favLeagues.value.length
      ? `${plural(favTeams.value.length, 'team')} and ${plural(favLeagues.value.length, 'competition')} pinned across all sports.`
      : 'Star teams or competitions across any sport to build your personal feed.'
  }
  const e = hero.value?.event
  if (!e) return 'Nothing synced for this sport yet. Run a sync to pull fixtures and results from TheSportsDB.'
  const where = [e.venue, e.country].filter(Boolean).join(', ')
  return [eventWhen(e), where].filter(Boolean).join(' · ')
})

const heroThumb = computed(() => (isFollowing.value ? null : sizedImage(hero.value?.event.thumb_url || null, 'medium')))

const fields = computed<CollectionField[]>(() => {
  if (isFollowing.value) {
    return [
      {
        key: 'teams',
        label: 'Followed teams',
        value: favTeams.value.length,
        variant: 'solid',
        span: 3,
      },
      {
        key: 'leagues',
        label: 'Competitions',
        value: favLeagues.value.length,
        variant: 'tint',
        span: 3,
      },
      {
        key: 'upcoming',
        label: 'Your upcoming',
        value: followingUpcoming.value.length,
        variant: 'outline',
        span: 3,
      },
      {
        key: 'recent',
        label: 'Recent results',
        value: followingRecent.value.length,
        variant: 'tint',
        span: 3,
      },
    ]
  }
  const next = upcoming.value[0]
  const last = recent.value[0]
  const out: CollectionField[] = [
    {
      key: 'upcoming',
      label: 'Coming up',
      value: upcoming.value.length,
      sub: next ? eventWhen(next) : 'Nothing scheduled yet',
      variant: 'solid',
      span: 4,
    },
    {
      key: 'recent',
      label: 'Results',
      value: recent.value.length,
      sub: last ? `Latest: ${eventName(last)}` : undefined,
      variant: 'tint',
      span: 3,
    },
    {
      key: 'leagues',
      label: 'Competitions',
      value: leagues.value.length,
      sub: leagues.value.length ? undefined : 'Awaiting sync',
      variant: 'outline',
      span: 2,
    },
  ]
  const table = tables.value[0]
  const top = table ? tableRows(table, 1)[0] : undefined
  if (table && top) {
    out.push({
      key: 'leader',
      label: `Top of the ${table.league ?? 'table'}`,
      title: top.team,
      sub: `${top.points} pts · ${plural(Number(top.played) || 0, 'game')}`,
      variant: 'tint',
      span: 3,
    })
  } else {
    out.push({
      key: 'majors',
      label: 'Majors',
      value: majors.value.length,
      sub: majors.value[0] ? (majors.value[0].series ?? eventName(majors.value[0])) : 'None on the calendar',
      variant: 'tint',
      span: 3,
    })
  }
  return out
})
</script>

<template>
  <IndexTemplate
    :state="state"
    :empty-title="`No ${label.toLowerCase()} yet`"
    empty-body="Run a sync to pull competitions, fixtures and results from TheSportsDB."
    error-title="Could not load this sport"
  >
    <template #stage>
      <NxStage :eyebrow="eyebrow" :title="heading.title" :accent="heading.accent" :lede="lede">
        <template #visual>
          <img v-if="heroThumb" :src="heroThumb" alt="" />
          <div v-else-if="hero?.event.league_badge_url" class="plate">
            <NexusTeamBadge :src="hero.event.league_badge_url" :label="hero.event.league_name" :size="120" />
          </div>
          <div v-else class="plate">
            <NexusSportIcon :sport="slug === 'following' ? 'hub' : slug" :size="72" />
          </div>
        </template>
        <template #actions>
          <Button
            rounded
            severity="secondary"
            label="Sync"
            :loading="sports.syncPending"
            @click="sports.syncNow('all')"
          >
            <template #icon="{ class: iconClass }">
              <NxIcon name="refresh" :size="16" :class="iconClass" />
            </template>
          </Button>
        </template>
      </NxStage>
    </template>

    <template #fields>
      <CollectionFields section="sports" :fields="fields" />
    </template>

    <template #toolbar>
      <NxPillNav :items="nav" label="Sports" />
    </template>

    <template #empty>
      <NxEmptyState
        :title="`No ${label.toLowerCase()} yet`"
        body="Run a sync to pull competitions, fixtures and results from TheSportsDB."
        icon="sports"
      />
    </template>

    <div class="blocks">
      <RouterLink to="/sports/matchday" class="md-cta" :class="{ live: hasLive }">
        <div class="md-cta-left">
          <span class="md-cta-pill">{{ hasLive ? `${live.length} LIVE` : 'MATCHDAY' }}</span>
          <div class="md-cta-copy">
            <strong>Live scores &amp; match center</strong>
            <small>
              {{
                live.length
                  ? 'Tap in for live stats, timelines, lineups & as-it-stands tables'
                  : 'Realtime stats, lineups, standings & upcoming fixtures'
              }}
            </small>
          </div>
        </div>
        <span class="md-cta-btn">Open Matchday →</span>
      </RouterLink>

      <div class="discovery-bar">
        <div class="global-search">
          <input
            v-model="globalQuery"
            type="search"
            class="filter-input g-input"
            placeholder="Search teams, leagues or matches…"
            aria-label="Search sports"
          />
          <div v-if="globalQuery.trim().length >= 2" class="search-drop">
            <div v-if="searchLoading" class="sd-muted">Searching…</div>
            <template v-else-if="searchResults">
              <div v-if="!searchResults.teams.length && !searchResults.leagues.length && !searchResults.events.length" class="sd-muted">
                No matches for "{{ globalQuery.trim() }}".
              </div>
              <template v-if="searchResults.teams.length">
                <div class="sd-label">Teams</div>
                <RouterLink
                  v-for="t in searchResults.teams.slice(0, 5)"
                  :key="t.name"
                  :to="`/sports/teams/${encodeURIComponent(t.name)}?sport=${encodeURIComponent(t.sport_slug)}`"
                  class="sd-row"
                  @click="globalQuery = ''"
                >
                  <NexusTeamBadge :src="t.badge_url" :label="t.name" :size="20" />
                  <strong>{{ t.name }}</strong>
                  <small>{{ t.league_name || t.sport_slug }}</small>
                </RouterLink>
              </template>
              <template v-if="searchResults.leagues.length">
                <div class="sd-label">Competitions</div>
                <RouterLink
                  v-for="l in searchResults.leagues.slice(0, 5)"
                  :key="l.id"
                  :to="`/sports/leagues/${l.id}`"
                  class="sd-row"
                  @click="globalQuery = ''"
                >
                  <NexusTeamBadge :src="l.badge_url" :label="l.name" :size="20" />
                  <strong>{{ l.name }}</strong>
                  <small>{{ l.sport_slug }}</small>
                </RouterLink>
              </template>
              <template v-if="searchResults.events.length">
                <div class="sd-label">Matches</div>
                <RouterLink
                  v-for="e in searchResults.events.slice(0, 5)"
                  :key="e.id"
                  :to="`/sports/events/${e.id}`"
                  class="sd-row"
                  @click="globalQuery = ''"
                >
                  <NexusTeamBadge :src="e.home_badge_url || e.league_badge_url" :label="e.name" :size="20" />
                  <strong>{{ e.home_team && e.away_team ? `${e.home_team} vs ${e.away_team}` : e.name }}</strong>
                  <small>{{ e.event_date || e.league_name }}</small>
                </RouterLink>
              </template>
            </template>
          </div>
        </div>

        <div v-if="!isFollowing" class="filter-pop-wrap">
          <button type="button" class="filter-fav" :class="{ active: activeFilterCount > 0 || showFilters }" @click="showFilters = !showFilters">
            Filters{{ activeFilterCount ? ` (${activeFilterCount})` : '' }}
          </button>
          <Transition name="filter-pop">
            <div v-if="showFilters" class="filter-pop">
            <div class="fp-group">
              <span class="sd-label">Date window</span>
              <div class="fp-chips">
                <button v-for="w in (['all', 'today', 'week', 'month'] as const)" :key="w" type="button" :class="{ on: dateWindow === w }" @click="dateWindow = w">
                  {{ w === 'all' ? 'All' : w === 'today' ? 'Today' : w === 'week' ? '7 days' : '30 days' }}
                </button>
              </div>
            </div>
            <div class="fp-group">
              <span class="sd-label">Show</span>
              <div class="fp-chips">
                <button v-for="s in (['all', 'upcoming', 'results'] as const)" :key="s" type="button" :class="{ on: statusFilter === s }" @click="statusFilter = s">
                  {{ s === 'all' ? 'All' : s === 'upcoming' ? 'Upcoming' : 'Results' }}
                </button>
              </div>
            </div>
            <div v-if="leagues.length" class="fp-group">
              <span class="sd-label">Competition</span>
              <div class="fp-chips">
                <button type="button" :class="{ on: !selectedLeague }" @click="selectedLeague = ''">All</button>
                <button
                  v-for="lg in leagues"
                  :key="lg.id"
                  type="button"
                  class="fp-chip-badge"
                  :class="{ on: selectedLeague === lg.name }"
                  @click="selectedLeague = lg.name"
                >
                  <NexusTeamBadge :src="lg.badge_url" :label="lg.name" :size="16" />
                  <span>{{ lg.name }}</span>
                </button>
              </div>
            </div>
            <div class="fp-chips">
              <button type="button" :class="{ on: favoritesOnly }" @click="favoritesOnly = !favoritesOnly">Favourites only</button>
              <button type="button" :class="{ on: groupByLeague }" @click="groupByLeague = !groupByLeague">Group by competition</button>
            </div>
            <button
              v-if="activeFilterCount > 0"
              type="button"
              class="filter-clear"
              @click="selectedLeague = ''; favoritesOnly = false; dateWindow = 'all'; statusFilter = 'all'; groupByLeague = false"
            >
              Reset all
            </button>
            </div>
          </Transition>
        </div>
      </div>

      <section v-if="isFollowing" class="following-panel">
        <template v-if="favTeams.length">
          <NxSectionHeader title="Followed teams" />
          <ul class="leagues">
            <li v-for="t in favTeams" :key="t.id">
              <RouterLink :to="`/sports/teams/${encodeURIComponent(t.name)}?sport=${encodeURIComponent(t.sport_slug)}`" class="league-link">
                <NexusTeamBadge :src="t.badge_url" :label="t.name" :size="18" />
                <span>{{ t.name }}</span>
              </RouterLink>
            </li>
          </ul>
        </template>
        <template v-if="favLeagues.length">
          <NxSectionHeader title="Followed competitions" />
          <ul class="leagues">
            <li v-for="l in favLeagues" :key="l.id">
              <RouterLink :to="`/sports/${l.sport_slug}`" class="league-link">
                <NexusTeamBadge :src="l.badge_url" :label="l.name" :size="18" />
                <span>{{ l.name }}</span>
              </RouterLink>
            </li>
          </ul>
        </template>
        <template v-if="favTeams.length || favLeagues.length">
          <div v-if="followingLoading" class="following-sk">
            <NxSectionHeader title="Latest news" />
            <NxSkeletonRows :rows="4" :thumb="true" />
          </div>
          <template v-else>
            <section v-if="followingUpcoming.length">
              <NxSectionHeader title="Your upcoming" />
              <div class="rows">
                <SportsEventRow v-for="e in followingUpcoming" :key="e.id" :event="e" />
              </div>
            </section>
            <section v-if="followingRecent.length">
              <NxSectionHeader title="Your recent results" />
              <div class="rows">
                <SportsEventRow v-for="e in followingRecent" :key="e.id" :event="e" />
              </div>
            </section>
            <section v-if="followingNews.length">
              <NxSectionHeader title="Latest news" />
              <div class="f-news-list">
                <component
                  :is="safeHttpUrl(n.url) ? 'a' : 'div'"
                  v-for="(n, ni) in followingNews"
                  :key="ni"
                  :href="safeHttpUrl(n.url) ?? undefined"
                  :target="safeHttpUrl(n.url) ? '_blank' : undefined"
                  :rel="safeHttpUrl(n.url) ? 'noopener noreferrer' : undefined"
                  class="f-news-row"
                >
                  <img v-if="n.image_url" :src="n.image_url" alt="" class="f-news-thumb" />
                  <div class="f-news-copy">
                    <strong>{{ n.headline }}</strong>
                    <small v-if="n.description">{{ n.description }}</small>
                  </div>
                  <span class="f-news-src">{{ n.source }}</span>
                </component>
              </div>
            </section>
            <div v-if="!followingUpcoming.length && !followingRecent.length && !followingNews.length" class="sd-muted">
              No upcoming fixtures or recent results for your followed teams yet.
            </div>
          </template>
        </template>
        <NxEmptyState
          v-if="!favTeams.length && !favLeagues.length"
          title="Nothing followed yet"
          body="Star teams or competitions across any sport to pin them here."
          icon="sports"
        />
      </section>

      <template v-else>
      <section v-if="live.length">
        <NxSectionHeader title="Live now" />
        <div class="rows">
          <SportsEventRow v-for="e in live" :key="e.id" :event="e" />
        </div>
      </section>

      <section v-if="statusFilter !== 'results' && upcoming.length">
        <NxSectionHeader title="Coming up" />
        <template v-if="groupByLeague">
          <div v-for="g in upcomingGroups" :key="g.league" class="league-group">
            <div class="sd-label lg-head">
              <NexusTeamBadge :src="leagues.find((l) => l.name === g.league)?.badge_url ?? g.events[0]?.league_badge_url ?? null" :label="g.league" :size="16" />
              <span>{{ g.league }}</span>
            </div>
            <div class="rows">
              <SportsEventRow v-for="e in g.events" :key="e.id" :event="e" />
            </div>
          </div>
        </template>
        <div v-else class="rows">
          <SportsEventRow v-for="e in visibleUpcoming" :key="e.id" :event="e" />
        </div>
        <button v-if="!groupByLeague && upcoming.length > 5" type="button" class="ledger-more" @click="showAllUpcoming = !showAllUpcoming">
          <span>{{ showAllUpcoming ? 'Show less' : `Show all ${upcoming.length} upcoming` }}</span>
          <span aria-hidden="true">{{ showAllUpcoming ? '↑' : '↓' }}</span>
        </button>
      </section>

      <section v-if="statusFilter !== 'upcoming'">
        <NxSectionHeader title="Results" />
        <template v-if="recent.length && groupByLeague">
          <div v-for="g in recentGroups" :key="g.league" class="league-group">
            <div class="sd-label lg-head">
              <NexusTeamBadge :src="leagues.find((l) => l.name === g.league)?.badge_url ?? g.events[0]?.league_badge_url ?? null" :label="g.league" :size="16" />
              <span>{{ g.league }}</span>
            </div>
            <div class="rows">
              <SportsEventRow v-for="e in g.events" :key="e.id" :event="e" />
            </div>
          </div>
        </template>
        <div v-else-if="recent.length" class="rows">
          <SportsEventRow v-for="e in visibleRecent" :key="e.id" :event="e" />
        </div>
        <p v-else class="nx-muted">No results cached yet.</p>
        <button v-if="!groupByLeague && recent.length > 5" type="button" class="ledger-more" @click="showAllRecent = !showAllRecent">
          <span>{{ showAllRecent ? 'Show less' : `Show all ${recent.length} results` }}</span>
          <span aria-hidden="true">{{ showAllRecent ? '↑' : '↓' }}</span>
        </button>
      </section>

      <section v-if="majors.length">
        <NxSectionHeader title="Majors & signature events" />
        <div class="rows">
          <SportsEventRow v-for="e in majors" :key="e.id" :event="e" />
        </div>
      </section>

      <section v-if="activeTable && activeTablePreview">
        <NxSectionHeader title="Tables" />
        <div v-if="tables.length > 1" class="table-tabs">
          <button
            v-for="(b, i) in tables"
            :key="`${b.league_id}-${b.season}`"
            type="button"
            class="table-tab"
            :class="{ on: i === Math.min(selectedTableIdx, tables.length - 1) }"
            @click="selectedTableIdx = i"
          >
            <NexusTeamBadge :src="tableBadge(b.league_id)" :label="b.league" :size="16" />
            <span>{{ b.league || `League ${i + 1}` }}</span>
          </button>
        </div>
        <SportsTable :block="activeTablePreview" />
        <RouterLink
          v-if="activeTable.league_id && (activeTable.rows?.length ?? 0) > 5"
          :to="`/sports/leagues/${activeTable.league_id}`"
          class="ledger-more"
        >
          <span>View full table ({{ activeTable.rows?.length }} teams)</span>
          <span aria-hidden="true">→</span>
        </RouterLink>
      </section>

      <section v-if="leagues.length">
        <NxSectionHeader title="Competitions we follow" />
        <ul class="leagues">
          <li v-for="l in leagues" :key="l.id">
            <RouterLink :to="`/sports/leagues/${l.id}`" class="league-link">
              <NexusTeamBadge :src="l.badge_url" :label="l.name" :size="22" />
              <span>{{ l.name }}</span>
            </RouterLink>
            <button
              type="button"
              class="league-star"
              :class="{ active: sports.isFavorite('league', slug, l.name) }"
              :aria-label="sports.isFavorite('league', slug, l.name) ? `Unfavorite ${l.name}` : `Favorite ${l.name}`"
              @click="sports.toggleFavorite({ kind: 'league', sport_slug: slug, name: l.name, badge_url: l.badge_url })"
            >
              {{ sports.isFavorite('league', slug, l.name) ? '★' : '☆' }}
            </button>
          </li>
        </ul>
      </section>
      </template>
    </div>
  </IndexTemplate>
</template>

<style scoped>
.plate {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  background: var(--surface-2);
}

.league-link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: inherit;
  text-decoration: none;
}

.league-link:hover {
  color: var(--acc);
}

.md-cta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
  padding: 16px 20px;
  border-radius: var(--r-lg);
  background: var(--surface);
  border: 1px solid color-mix(in srgb, var(--acc) 26%, var(--line));
  text-decoration: none;
  color: var(--ink);
  transition: border-color 0.2s ease, background 0.2s ease;
}
.md-cta:hover {
  background: var(--surface-2);
  border-color: color-mix(in srgb, var(--acc) 55%, var(--line));
}
.md-cta-left { display: flex; align-items: center; gap: 14px; min-width: 0; }
.md-cta-pill {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.1em;
  padding: 4px 9px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--acc) 14%, transparent);
  color: var(--acc);
  flex-shrink: 0;
}
.md-cta-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.md-cta-copy strong { font-size: 15px; font-weight: 600; color: var(--ink); }
.md-cta-copy small { font-size: 12.5px; color: var(--ink-3); }
.md-cta-btn {
  padding: 8px 16px;
  border-radius: 999px;
  background: var(--tint-2);
  border: 1px solid var(--line-strong);
  color: var(--ink);
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}
.md-cta:hover .md-cta-btn {
  background: var(--acc);
  border-color: var(--acc);
  color: var(--amb);
}

.plate :deep(.badge img) {
  object-fit: contain;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.discovery-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.global-search {
  position: relative;
  flex: 1 1 260px;
  min-width: 220px;
  max-width: 440px;
}
.filter-input.g-input {
  width: 100%;
  max-width: none;
}
.search-drop {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 25;
  padding: 10px 14px;
  border-radius: var(--r-lg);
  background: var(--surface);
  border: 1px solid var(--line-strong);
  box-shadow: 0 20px 50px -20px rgb(0 0 0 / 0.65);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sd-label {
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--acc);
  margin: 6px 0 4px;
}
.sd-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 4px;
  border-bottom: 1px solid var(--line);
  color: var(--ink);
  text-decoration: none;
  font-size: 13px;
}
.sd-row:hover { color: var(--acc); }
.sd-row small { margin-left: auto; color: var(--ink-3); font-size: 11px; }
.sd-muted { padding: 10px 4px; color: var(--ink-3); font-size: 12.5px; }

.filter-pop-wrap { position: relative; }
.filter-pop {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 25;
  width: min(290px, calc(100vw - 32px));
  padding: 14px;
  border-radius: var(--r-lg);
  background: var(--surface);
  border: 1px solid var(--line-strong);
  box-shadow: 0 20px 50px -20px rgb(0 0 0 / 0.65);
  display: flex;
  flex-direction: column;
  gap: 12px;
  transform-origin: top right;
}
.ledger-more {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 0;
  border: 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  background: transparent;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-2);
  text-decoration: none;
  cursor: pointer;
  transition: color 0.15s ease, background 0.15s ease;
}
.ledger-more:hover {
  color: var(--acc);
  background: color-mix(in srgb, var(--acc) 5%, transparent);
}
.table-tabs {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 12px;
}
.table-tab {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px 5px 7px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--tint);
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.table-tab.on {
  border-color: var(--acc);
  background: color-mix(in srgb, var(--acc) 16%, transparent);
  color: var(--acc);
}
.lg-head {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.league-group + .league-group {
  margin-top: 14px;
}
.filter-pop-enter-active {
  transition: opacity 0.18s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
.filter-pop-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}
.filter-pop-enter-from,
.filter-pop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.98);
}
.fp-group { display: flex; flex-direction: column; gap: 6px; }
.fp-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.fp-chips button {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--tint);
  color: var(--ink-2);
  font-size: 12px;
  cursor: pointer;
}
.fp-chips button.fp-chip-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 4px 6px;
}
.fp-chips button.on {
  border-color: var(--acc);
  background: color-mix(in srgb, var(--acc) 16%, transparent);
  color: var(--acc);
}
.following-panel { display: flex; flex-direction: column; gap: 18px; }
.f-news-list { display: flex; flex-direction: column; }
.f-news-row { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-bottom: 1px solid var(--line); color: var(--ink); text-decoration: none; }
.f-news-row:hover strong { color: var(--acc); }
.f-news-thumb { width: 64px; height: 42px; object-fit: cover; border-radius: 6px; flex-shrink: 0; }
.f-news-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.f-news-copy strong { font-size: 13.5px; font-weight: 600; }
.f-news-copy small { font-size: 12px; color: var(--ink-3); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.f-news-src { font-family: var(--font-mono); font-size: 10px; color: var(--ink-3); flex-shrink: 0; }

.filter-input,
.filter-select {
  height: 36px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--tint);
  color: var(--ink);
  font-size: 13px;
  outline: none;
}

.filter-select {
  appearance: none;
  -webkit-appearance: none;
  padding: 0 36px 0 14px;
  cursor: pointer;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%239aa6a0' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 14px center;
  background-size: 12px 12px;
}

.filter-input {
  flex: 1;
  min-width: 180px;
  max-width: 300px;
}

.filter-input::placeholder {
  color: var(--ink-3);
}

.filter-clear {
  height: 36px;
  padding: 0 12px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--acc);
  font-size: 12.5px;
  cursor: pointer;
}

.filter-fav {
  height: 36px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--tint);
  color: var(--ink-2);
  font-size: 13px;
  cursor: pointer;
}

.filter-fav.active {
  border-color: var(--acc);
  background: color-mix(in srgb, var(--acc) 16%, transparent);
  color: var(--acc);
}

.league-star {
  margin-left: 6px;
  border: 0;
  background: transparent;
  color: var(--ink-3);
  font-size: 14px;
  cursor: pointer;
  padding: 0 4px;
}

.league-star.active {
  color: var(--acc);
}

.blocks {
  display: flex;
  flex-direction: column;
  gap: 44px;
}

.rows > :first-child {
  border-top: 0;
}

.tables {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 36px 56px;
}

.leagues {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.leagues li {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px 6px 8px;
  border-radius: 999px;
  background: var(--tint);
  font-size: 13px;
}

@media (max-width: 960px) {
  .tables {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  .blocks {
    gap: 32px;
  }
  .filter-pop {
    left: 0;
    right: auto;
    transform-origin: top left;
  }
}
</style>
