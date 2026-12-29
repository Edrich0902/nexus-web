<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import NexusTeamBadge from '@components/nexus-team-badge/NexusTeamBadge.vue'
import { useSportsStore } from '@stores/sports/sports.store'
import type { SportsStandingBlock } from '@/types/sports/sports'
import { tableRows, zoneClass } from './sports'

/** A league table as hairline rows with recent form. */
const props = defineProps<{
  block: SportsStandingBlock
}>()

const sports = useSportsStore()
onMounted(() => {
  if (!sports.favorites.length) void sports.loadFavorites()
})

const sportSlug = computed(() => (props.block as { sport_slug?: string }).sport_slug || sports.overviewSport || '')
const rows = computed(() => tableRows(props.block))

function isFollowed(team: string): boolean {
  if (sportSlug.value) return sports.isFavorite('team', sportSlug.value, team)
  const key = team.trim().toLowerCase()
  return sports.favorites.some((f) => f.kind === 'team' && f.name.trim().toLowerCase() === key)
}

function isLeagueFollowed(league: string | null | undefined): boolean {
  if (!league) return false
  if (sportSlug.value) return sports.isFavorite('league', sportSlug.value, league)
  const key = league.trim().toLowerCase()
  return sports.favorites.some((f) => f.kind === 'league' && f.name.trim().toLowerCase() === key)
}

function teamTo(team: string): string {
  const base = `/sports/teams/${encodeURIComponent(team)}`
  return sportSlug.value ? `${base}?sport=${encodeURIComponent(sportSlug.value)}` : base
}

const FORM: Record<string, string> = { W: 'var(--ok)', D: 'var(--ink-3)', L: 'var(--bad)' }
</script>

<template>
  <section class="table">
    <header>
      <h3>
        <RouterLink v-if="block.league_id" :to="`/sports/leagues/${block.league_id}`" class="tbl-link">{{ block.league }}</RouterLink>
        <template v-else>{{ block.league }}</template>
        <span
          v-if="isLeagueFollowed(block.league)"
          class="followed-badge"
          style="margin-left: 6px; vertical-align: middle"
          title="Following competition"
        >★</span>
      </h3>
      <span class="season">{{ block.season }}</span>
    </header>
    <div class="grid" role="table" :aria-label="`${block.league ?? 'League'} table`">
      <div class="r head" role="row">
        <span role="columnheader">#</span>
        <span role="columnheader">Club</span>
        <span role="columnheader" class="form-col">Form</span>
        <span role="columnheader" class="n">P</span>
        <span role="columnheader" class="n">GD</span>
        <span role="columnheader" class="n">Pts</span>
      </div>
      <div v-for="(row, idx) in rows" :key="`${row.rank}-${row.team}`" class="r body" :class="[zoneClass(Number(row.rank), rows.length, row.note, block.league), { leader: idx === 0 }]" role="row" :title="row.note || undefined">
        <span class="rank" role="cell">{{ row.rank }}</span>
        <span class="club" role="cell">
          <NexusTeamBadge :src="row.badge" :label="row.team" :size="22" />
          <RouterLink :to="teamTo(row.team)" class="name tbl-link">{{ row.team }}</RouterLink>
          <span v-if="isFollowed(row.team)" class="followed-badge" title="Following" aria-label="Following">★</span>
        </span>
        <span class="form-col form" role="cell">
          <i v-for="(f, i) in row.form" :key="i" :style="{ background: FORM[f] ?? 'var(--ink-4)' }" :title="f" />
        </span>
        <span class="n" role="cell">{{ row.played }}</span>
        <span class="n" role="cell">{{ row.gd }}</span>
        <span class="n pts" role="cell">{{ row.points }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.table {
  display: block;
  width: 100%;
}

.grid {
  display: block;
  width: 100%;
}

header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

h3 {
  margin: 0;
  font-family: var(--font-serif);
  font-weight: 400;
  font-size: 24px;
  line-height: 1.1;
}

.season {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--ink-3);
}

.r {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) 110px 48px 56px 56px;
  gap: 16px;
  align-items: center;
  padding: 12px 10px;
  border-top: 1px solid var(--line);
  font-size: 14px;
  transition: background 0.15s ease;
}
.r.body:hover { background: var(--tint); }
.r.leader { background: color-mix(in srgb, var(--acc) 7%, transparent); }
.r.z-cl { box-shadow: inset 3px 0 0 var(--acc); }
.r.z-el { box-shadow: inset 3px 0 0 #f59e0b; }
.r.z-conf { box-shadow: inset 3px 0 0 #3b82f6; }
.r.z-rel { box-shadow: inset 3px 0 0 #ef4444; }
.r.z-cl .rank, .r.z-el .rank, .r.z-conf .rank, .r.z-rel .rank { color: var(--ink); font-weight: 700; }
.tbl-link { color: inherit; text-decoration: none; }
.tbl-link:hover { color: var(--acc); }

.r.head {
  border-top: 0;
  padding-top: 0;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-3);
}

.rank {
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--ink-3);
}

.club {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.name {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.followed-badge {
  color: var(--acc);
  font-size: 11.5px;
  line-height: 1;
  flex-shrink: 0;
}

.form {
  display: flex;
  gap: 4px;
}

.form i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.n {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.pts {
  font-weight: 700;
}

@media (max-width: 640px) {
  .r {
    grid-template-columns: 22px minmax(0, 1fr) 28px 36px 36px;
  }

  .form-col {
    display: none;
  }
}
</style>
