<script setup lang="ts">
import { computed, onMounted } from 'vue'
import IndexTemplate from '@design/templates/IndexTemplate.vue'
import type { ViewState } from '@design/templates/types'
import NxStage from '@design/components/NxStage.vue'
import NxPanel from '@design/components/NxPanel.vue'
import NxEmptyState from '@design/components/NxEmptyState.vue'
import NxIcon from '@design/components/NxIcon.vue'
import CollectionFields from '@routes/collections/CollectionFields.vue'
import type { CollectionField } from '@routes/collections/collectionFields'
import { useDigestStore } from '@stores/digest/digest.store'

const digest = useDigestStore()

onMounted(() => {
  void digest.loadIndex()
})

const state = computed<ViewState>(() => {
  if (digest.loading && !digest.active) return 'loading'
  if (digest.error && !digest.active) return 'error'
  return 'ready'
})

const summary = computed(() => digest.active?.summary ?? null)

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

const eyebrow = computed(() => {
  if (!digest.active) return 'Weekly recap'
  return `Week ${digest.active.iso_week} · ${digest.active.label}`
})

const lede = computed(() => {
  const s = summary.value
  if (!s) return 'Your week across music, sports, cellar, library and code.'
  const parts = [`${formatDuration(s.listening.minutes)} listened (${s.listening.plays} plays)`]
  if (s.cellar.tastings_count) parts.push(`${s.cellar.tastings_count} tastings`)
  if (s.sports.count) parts.push(`${s.sports.count} sports results`)
  if (s.library.count) parts.push(`${s.library.count} books`)
  return `${parts.join(', ')}.`
})

const fields = computed<CollectionField[]>(() => {
  const s = summary.value
  if (!s) return []
  const delta = s.listening.delta_percent
  return [
    {
      key: 'listening',
      label: 'Listened',
      aside: delta != null ? `${delta >= 0 ? '+' : ''}${delta}%` : undefined,
      value: formatDuration(s.listening.minutes),
      sub: `${s.listening.plays} plays`,
      variant: 'solid',
      span: 3,
    },
    {
      key: 'cellar',
      label: 'Tastings',
      value: s.cellar.tastings_count,
      sub: s.cellar.meals_count ? `${s.cellar.meals_count} meals cooked` : 'wine · beer · spirits',
      variant: 'tint',
      span: 3,
    },
    {
      key: 'sports',
      label: 'Sports',
      value: s.sports.count,
      sub: s.sports.starred_count ? `${s.sports.starred_count} starred teams` : 'completed results',
      variant: 'tint',
      span: 3,
    },
    {
      key: 'code',
      label: 'Active repos',
      value: s.github.active_repos,
      sub: s.library.count ? `${s.library.count} books touched` : 'GitHub pushes',
      variant: 'outline',
      span: 3,
    },
  ]
})

const maxDayMinutes = computed(() => {
  const days = summary.value?.listening.days ?? []
  return Math.max(1, ...days.map((d) => d.minutes))
})

function retry(): void {
  if (digest.selectedWeek) {
    void digest.loadWeek(digest.selectedWeek)
  } else {
    void digest.loadIndex()
  }
}
</script>

<template>
  <IndexTemplate :state="state">
    <template #stage>
      <NxStage
        size="compact"
        :eyebrow="eyebrow"
        :title="digest.active?.headline || 'Weekly recap'"
        :lede="lede"
      >
        <template #actions>
          <Button
            rounded
            severity="secondary"
            label="Refresh"
            :loading="digest.loading"
            @click="retry"
          >
            <template #icon="{ class: iconClass }">
              <NxIcon name="refresh" :size="16" :class="iconClass" />
            </template>
          </Button>
        </template>
      </NxStage>
    </template>

    <template #error>
      <NxEmptyState
        title="Could not load weekly recap"
        :body="digest.error || 'Try again in a moment.'"
        icon="close"
        tone="error"
      >
        <Button label="Retry" rounded severity="secondary" @click="retry" />
      </NxEmptyState>
    </template>

    <template v-if="summary" #fields>
      <CollectionFields section="home" :fields="fields" />
    </template>

    <div v-if="summary" class="digest">
      <div v-if="digest.weeks.length" class="weeks" role="tablist" aria-label="Select week">
        <button
          v-for="w in digest.weeks"
          :key="w.week_start"
          type="button"
          role="tab"
          :aria-selected="digest.selectedWeek === w.week_start"
          class="week-pill"
          :class="{ active: digest.selectedWeek === w.week_start }"
          @click="digest.loadWeek(w.week_start)"
        >
          {{ w.label }}
        </button>
      </div>

      <div v-if="digest.error" class="inline-error" role="alert">
        <span>{{ digest.error }}</span>
        <Button label="Retry" rounded severity="secondary" size="small" @click="retry" />
      </div>

      <div class="grid">
        <NxPanel title="Listening">
          <div class="listen-head">
            <div>
              <div class="big-stat">{{ formatDuration(summary.listening.minutes) }}</div>
              <div class="sub">{{ summary.listening.plays }} plays</div>
            </div>
            <div v-if="summary.listening.peak_day" class="peak">
              <div class="sub">Peak day</div>
              <div class="peak-val">{{ summary.listening.peak_day.day_name }} · {{ summary.listening.peak_day.minutes }}m</div>
            </div>
          </div>

          <div class="day-bars" role="img" aria-label="Daily listening minutes">
            <div v-for="day in summary.listening.days" :key="day.date" class="day-col">
              <div class="day-track">
                <i
                  class="day-fill"
                  :style="{ height: day.minutes > 0 ? `${Math.max(8, Math.round((day.minutes / maxDayMinutes) * 100))}%` : '4px' }"
                  :class="{ empty: day.minutes === 0 }"
                  :title="`${day.day_name}: ${day.minutes}m (${day.plays} plays)`"
                />
              </div>
              <span class="day-label">{{ day.label }}</span>
            </div>
          </div>

          <div class="tops">
            <div class="top-item">
              <span class="sub">Top track</span>
              <strong v-if="summary.listening.top_track" class="truncate">{{ summary.listening.top_track.name }}</strong>
              <span v-if="summary.listening.top_track" class="sub truncate">
                {{ summary.listening.top_track.artist }} · {{ summary.listening.top_track.plays }}×
              </span>
              <span v-else class="sub">—</span>
            </div>
            <div class="top-item">
              <span class="sub">Top artist</span>
              <strong v-if="summary.listening.top_artist" class="truncate">{{ summary.listening.top_artist.name }}</strong>
              <span v-if="summary.listening.top_artist" class="sub truncate">
                {{ summary.listening.top_artist.plays }} plays · {{ summary.listening.top_artist.minutes }}m
              </span>
              <span v-else class="sub">—</span>
            </div>
          </div>
        </NxPanel>

        <NxPanel title="Sports & F1">
          <div v-if="summary.sports.highlights.length" class="rows">
            <div v-for="ev in summary.sports.highlights" :key="ev.id" class="row">
              <div class="row-main">
                <div class="row-title">
                  <span v-if="ev.starred" class="star" aria-label="Favorite team">★</span>
                  {{ ev.home_team }} vs {{ ev.away_team }}
                </div>
                <div class="sub">{{ ev.league_name || ev.sport_slug }}</div>
              </div>
              <div class="score">{{ ev.home_score }} – {{ ev.away_score }}</div>
            </div>
          </div>
          <p v-else class="quiet">No completed results recorded this week.</p>

          <div v-if="summary.f1" class="f1-box">
            <strong>{{ summary.f1.meeting_name }}</strong>
            <span class="sub">{{ summary.f1.sessions_count }} sessions{{ summary.f1.replay_ready ? ' · Replay ready' : '' }}</span>
          </div>
        </NxPanel>

        <NxPanel title="Cellar & Kitchen">
          <div v-if="summary.cellar.items.length" class="stack-list">
            <div v-for="(item, idx) in summary.cellar.items" :key="`${item.tag}-${idx}`" class="card-item">
              <div class="card-top">
                <strong>{{ item.name }}</strong>
                <span class="tag">{{ item.tag }}</span>
              </div>
              <div class="sub">{{ item.note }}</div>
            </div>
          </div>
          <p v-else class="quiet">No tastings or new bottles logged this week.</p>
        </NxPanel>

        <NxPanel title="Library & Code">
          <div v-if="summary.library.items.length || summary.github.repos.length" class="stack-list">
            <div v-for="book in summary.library.items" :key="book.title" class="card-item">
              <div class="card-top">
                <strong>{{ book.title }}</strong>
                <span class="tag">{{ book.status }}</span>
              </div>
              <div v-if="book.rating" class="sub">Rated {{ book.rating }}/5</div>
            </div>
            <div v-for="repo in summary.github.repos" :key="repo.full_name" class="card-item">
              <div class="card-top">
                <strong>{{ repo.full_name }}</strong>
                <span class="tag">Code</span>
              </div>
              <div v-if="repo.language" class="sub">{{ repo.language }}</div>
            </div>
          </div>
          <p v-else class="quiet">No reading updates or repo pushes this week.</p>
        </NxPanel>
      </div>
    </div>
  </IndexTemplate>
</template>

<style scoped>
.digest {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.weeks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.week-pill {
  border: 1px solid var(--line);
  background: transparent;
  color: var(--ink-2);
  border-radius: 999px;
  padding: 7px 14px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}

.week-pill:focus-visible {
  outline: 2px solid var(--acc);
  outline-offset: 2px;
}

.week-pill.active {
  background: var(--acc);
  border-color: var(--acc);
  color: var(--ink-on-acc, #0c1b17);
  font-weight: 600;
}

.inline-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--r-md);
  background: color-mix(in srgb, var(--bad) 14%, transparent);
  font-size: 14px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.listen-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin-bottom: 16px;
}

.big-stat {
  font-size: 28px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.peak {
  text-align: right;
}

.peak-val {
  font-size: 13px;
  font-weight: 600;
}

.sub {
  color: var(--ink-3);
  font-size: 12.5px;
}

.quiet {
  margin: 0;
  color: var(--ink-3);
  font-size: 14px;
}

.day-bars {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
  padding: 14px 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}

.day-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.day-track {
  width: 100%;
  height: 84px;
  display: flex;
  align-items: flex-end;
}

.day-fill {
  display: block;
  width: 100%;
  border-radius: 6px 6px 2px 2px;
  background: var(--acc);
}

.day-fill.empty {
  background: var(--line);
}

.day-label {
  font-size: 12px;
  color: var(--ink-3);
}

.tops {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}

.top-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rows {
  display: flex;
  flex-direction: column;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid var(--line);
}

.row:first-child {
  border-top: none;
  padding-top: 0;
}

.row-main {
  min-width: 0;
}

.row-title {
  font-size: 14px;
  font-weight: 500;
}

.star {
  color: var(--acc);
  margin-right: 4px;
}

.score {
  font-family: var(--font-mono, monospace);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.f1-box {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}

.stack-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.card-item {
  padding: 10px 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 14px;
}

.tag {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ink-3);
}

@media (max-width: 960px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
