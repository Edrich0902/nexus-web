<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import IndexTemplate from '@design/templates/IndexTemplate.vue'
import NxStage from '@design/components/NxStage.vue'
import NxIcon from '@design/components/NxIcon.vue'
import NxSectionHeader from '@design/components/NxSectionHeader.vue'
import NxEmptyState from '@design/components/NxEmptyState.vue'
import NxPillNav, { type PillNavItem } from '@design/components/NxPillNav.vue'
import type { ViewState } from '@design/templates/types'
import NexusSportIcon from '@components/nexus-sport-icon/NexusSportIcon.vue'
import NexusTeamBadge from '@components/nexus-team-badge/NexusTeamBadge.vue'
import CollectionFields from '@routes/collections/CollectionFields.vue'
import { plural, type CollectionField } from '@routes/collections/collectionFields'
import { useSportsStore } from '@stores/sports/sports.store'
import { SPORT_LABELS, type SportsSlug } from '@/types/sports/sports'
import SportsEventRow from './SportsEventRow.vue'
import SportsTable from './SportsTable.vue'
import {
  eventName,
  eventWhen,
  hasMatchup,
  hasScore,
  sizedImage,
  tableRows,
  teamLabel,
} from './sports'

const route = useRoute()
const sports = useSportsStore()

const slug = computed(() => String(route.params.sport ?? 'football') as SportsSlug)
const label = computed(() => SPORT_LABELS[slug.value] ?? slug.value)

const teamQuery = ref('')
const selectedLeague = ref<string>('')
const favoritesOnly = ref(false)

watch(slug, (s) => {
  teamQuery.value = ''
  selectedLeague.value = ''
  favoritesOnly.value = false
  void sports.loadSport(s)
  void sports.loadFavorites()
}, { immediate: true })

const overview = computed(() => (sports.overview?.sport === slug.value ? sports.overview : null))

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

onBeforeUnmount(stopLivePoll)

const state = computed<ViewState>(() => {
  if (!overview.value) return sports.overviewLoading ? 'loading' : 'error'
  const o = overview.value
  return o.leagues.length || o.upcoming.length || o.recent.length ? 'ready' : 'empty'
})

const nav = computed<PillNavItem[]>(() =>
  (Object.keys(SPORT_LABELS) as SportsSlug[]).map((s) => ({
    key: s,
    label: SPORT_LABELS[s],
    to: { name: 'sports-sport', params: { sport: s } },
  })),
)

function matchesFilters(e: { league_name: string | null; home_team: string | null; away_team: string | null; name: string }): boolean {
  if (favoritesOnly.value) {
    const favLeague = sports.isFavorite('league', slug.value, e.league_name)
    const favHome = sports.isFavorite('team', slug.value, e.home_team)
    const favAway = sports.isFavorite('team', slug.value, e.away_team)
    if (!favLeague && !favHome && !favAway) return false
  }
  if (selectedLeague.value && e.league_name !== selectedLeague.value) return false
  const q = teamQuery.value.trim().toLowerCase()
  if (!q) return true
  return (
    (e.home_team ?? '').toLowerCase().includes(q) ||
    (e.away_team ?? '').toLowerCase().includes(q) ||
    e.name.toLowerCase().includes(q)
  )
}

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
const upcoming = computed(() => allUpcoming.value.filter((e) => !e.is_live && matchesFilters(e)))
const recent = computed(() => allRecent.value.filter((e) => !e.is_live && matchesFilters(e)))
const majors = computed(() => (overview.value?.majors ?? []).filter(matchesFilters))
const leagues = computed(() => overview.value?.leagues ?? [])
const tables = computed(() => (overview.value?.standings ?? []).filter((b) => b.rows?.length))

const hero = computed(() => {
  const next = upcoming.value[0]
  if (next) return { event: next, kind: 'Next up' }
  const last = recent.value[0]
  return last ? { event: last, kind: 'Latest' } : null
})

const heading = computed(() => {
  const e = hero.value?.event
  if (!e) return { title: label.value, accent: 'on hold' }
  if (!hasMatchup(e)) return { title: eventName(e), accent: '' }
  const home = teamLabel(e.home_team, slug.value)
  const away = teamLabel(e.away_team, slug.value)
  if (hasScore(e)) return { title: `${home} ${e.home_score ?? 0}–${e.away_score ?? 0}`, accent: away }
  return { title: home, accent: `vs ${away}` }
})

const eyebrow = computed(() =>
  [label.value, hero.value?.kind, hero.value?.event.series ?? hero.value?.event.league_name].filter(Boolean).join(' · '),
)

const lede = computed(() => {
  const e = hero.value?.event
  if (!e) return 'Nothing synced for this sport yet. Run a sync to pull fixtures and results from TheSportsDB.'
  const where = [e.venue, e.country].filter(Boolean).join(', ')
  return [eventWhen(e), where].filter(Boolean).join(' · ')
})

const heroThumb = computed(() => sizedImage(hero.value?.event.thumb_url || null, 'medium'))

const fields = computed<CollectionField[]>(() => {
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
            <NexusSportIcon :sport="slug" :size="72" />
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
        <svg class="md-cta-wm" viewBox="0 0 420 140" fill="none" aria-hidden="true">
          <line x1="210" y1="0" x2="210" y2="140" stroke="currentColor" stroke-width="1" />
          <circle cx="210" cy="70" r="46" stroke="currentColor" stroke-width="1" />
        </svg>
        <div class="md-cta-copy">
          <span class="md-cta-eyebrow">
            <span class="md-cta-eq" aria-hidden="true"><i /><i /><i /></span>
            {{ hasLive ? 'Live right now' : 'Broadcast center' }}
          </span>
          <strong>Matchday <em>live</em></strong>
          <small>
            {{
              live.length
                ? `${live.length} ${live.length === 1 ? 'match' : 'matches'} in play · live scores, stats & lineups`
                : 'Live scores, realtime stats, lineups & upcoming fixtures across every sport'
            }}
          </small>
        </div>
        <span class="md-cta-btn">Enter Matchday →</span>
      </RouterLink>

      <div class="filters">
        <input
          v-model="teamQuery"
          type="search"
          class="filter-input"
          placeholder="Search team…"
          aria-label="Search team"
        />
        <select v-if="leagues.length" v-model="selectedLeague" class="filter-select" aria-label="Filter by competition">
          <option value="">All competitions</option>
          <option v-for="lg in leagues" :key="lg.id" :value="lg.name">{{ lg.name }}</option>
        </select>
        <button
          type="button"
          class="filter-fav"
          :class="{ active: favoritesOnly }"
          @click="favoritesOnly = !favoritesOnly"
        >
          {{ favoritesOnly ? '★ Favorites' : '☆ Favorites' }}
        </button>
        <button
          v-if="teamQuery || selectedLeague || favoritesOnly"
          type="button"
          class="filter-clear"
          @click="teamQuery = ''; selectedLeague = ''; favoritesOnly = false"
        >
          Clear
        </button>
      </div>

      <section v-if="live.length">
        <NxSectionHeader title="Live now" />
        <div class="rows">
          <SportsEventRow v-for="e in live" :key="e.id" :event="e" />
        </div>
      </section>

      <section v-if="upcoming.length">
        <NxSectionHeader title="Coming up" />
        <div class="rows">
          <SportsEventRow v-for="e in upcoming" :key="e.id" :event="e" />
        </div>
      </section>

      <section>
        <NxSectionHeader title="Results" />
        <div v-if="recent.length" class="rows">
          <SportsEventRow v-for="e in recent" :key="e.id" :event="e" />
        </div>
        <p v-else class="nx-muted">No results cached yet.</p>
      </section>

      <section v-if="majors.length">
        <NxSectionHeader title="Majors & signature events" />
        <div class="rows">
          <SportsEventRow v-for="e in majors" :key="e.id" :event="e" />
        </div>
      </section>

      <section v-if="tables.length">
        <NxSectionHeader title="Tables" />
        <div class="tables">
          <SportsTable v-for="b in tables" :key="`${b.league_id}-${b.season}`" :block="b" />
        </div>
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
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  flex-wrap: wrap;
  padding: 22px 26px;
  border-radius: var(--r-xl);
  text-decoration: none;
  color: var(--ink);
  border: 1px solid color-mix(in srgb, var(--acc) 32%, var(--line));
  background:
    radial-gradient(ellipse 65% 130% at 8% 50%, color-mix(in srgb, var(--acc) 22%, transparent), transparent 65%),
    radial-gradient(ellipse 50% 110% at 92% 0%, color-mix(in srgb, var(--acc) 14%, transparent), transparent 68%),
    var(--surface);
  transition: transform 0.22s var(--ease), border-color 0.22s ease, box-shadow 0.22s ease;
}
.md-cta:hover {
  transform: translateY(-2px);
  border-color: var(--acc);
  box-shadow: 0 18px 44px -18px color-mix(in srgb, var(--acc) 45%, transparent);
}
.md-cta-wm {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  color: var(--acc);
  opacity: 0.08;
  pointer-events: none;
}
.md-cta-copy { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.md-cta-eyebrow { display: inline-flex; align-items: center; gap: 8px; font-family: var(--font-mono); font-size: 10.5px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: var(--acc); }
.md-cta-eq { display: inline-flex; align-items: flex-end; gap: 2px; height: 11px; }
.md-cta-eq i { display: block; width: 2.5px; border-radius: 2px; background: var(--acc); animation: ctaEq 0.9s ease-in-out infinite alternate; }
.md-cta-eq i:nth-child(1) { height: 55%; animation-delay: 0s; }
.md-cta-eq i:nth-child(2) { height: 100%; animation-delay: 0.2s; }
.md-cta-eq i:nth-child(3) { height: 40%; animation-delay: 0.35s; }
.md-cta-copy strong { font-family: var(--font-serif); font-size: clamp(28px, 3.2vw, 36px); font-weight: 400; line-height: 1.05; padding-bottom: 0.04em; }
.md-cta-copy em { font-style: italic; color: var(--acc); }
.md-cta-copy small { font-size: 13px; color: var(--ink-2); }
.md-cta-btn {
  position: relative;
  z-index: 1;
  padding: 10px 18px;
  border-radius: 999px;
  background: var(--acc);
  color: var(--amb);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
  transition: transform 0.2s var(--ease);
}
.md-cta:hover .md-cta-btn { transform: translateX(3px); }
@keyframes ctaEq { from { height: 25%; } to { height: 100%; } }

.plate :deep(.badge img) {
  object-fit: contain;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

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
}
</style>
