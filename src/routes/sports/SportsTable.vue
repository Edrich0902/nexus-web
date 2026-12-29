<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import NexusTeamBadge from '@components/nexus-team-badge/NexusTeamBadge.vue'
import type { SportsStandingBlock } from '@/types/sports/sports'
import { tableRows } from './sports'

/** A league table as hairline rows with recent form. */
const props = defineProps<{
  block: SportsStandingBlock
}>()

const rows = computed(() => tableRows(props.block))

function zoneClass(note: string | null | undefined, rank: number, total: number): string {
  const n = (note ?? '').toLowerCase()
  if (n.includes('relegation')) return 'z-rel'
  if (n.includes('conference')) return 'z-conf'
  if (n.includes('europa')) return 'z-el'
  if (n.includes('champions')) return 'z-cl'
  if (n.includes('promotion') || n.includes('playoff')) return 'z-cl'

  // Standard fallback for full 18–20 team European top-flight tables when upstream omits strDescription.
  const league = (props.block.league ?? '').toLowerCase()
  const isTopFlight = /premier league|la liga|bundesliga|serie a|ligue 1/.test(league)
  if (isTopFlight && total >= 16) {
    if (rank <= 4) return 'z-cl'
    if (rank === 5) return 'z-el'
    if (rank === 6) return 'z-conf'
    if (rank >= total - 2) return 'z-rel'
  }
  return ''
}

const FORM: Record<string, string> = { W: 'var(--ok)', D: 'var(--ink-3)', L: 'var(--bad)' }
</script>

<template>
  <section class="table">
    <header>
      <h3>
        <RouterLink v-if="block.league_id" :to="`/sports/leagues/${block.league_id}`" class="tbl-link">{{ block.league }}</RouterLink>
        <template v-else>{{ block.league }}</template>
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
      <div v-for="(row, idx) in rows" :key="`${row.rank}-${row.team}`" class="r body" :class="[zoneClass(row.note, Number(row.rank), rows.length), { leader: idx === 0 }]" role="row" :title="row.note || undefined">
        <span class="rank" role="cell">{{ row.rank }}</span>
        <span class="club" role="cell">
          <NexusTeamBadge :src="row.badge" :label="row.team" :size="22" />
          <RouterLink :to="`/sports/teams/${encodeURIComponent(row.team)}`" class="name tbl-link">{{ row.team }}</RouterLink>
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
