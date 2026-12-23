<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import IndexTemplate from '@design/templates/IndexTemplate.vue'
import type { ViewState } from '@design/templates/types'
import { usePaletteAmbient } from '@design/usePaletteAmbient'
import NxStage from '@design/components/NxStage.vue'
import NxPanel from '@design/components/NxPanel.vue'
import NxEmptyState from '@design/components/NxEmptyState.vue'
import NxIcon from '@design/components/NxIcon.vue'
import CollectionFields from '@routes/collections/CollectionFields.vue'
import type { CollectionField } from '@routes/collections/collectionFields'
import { useDigestStore, type DigestMode } from '@stores/digest/digest.store'
import DigestWrappedStory from './DigestWrappedStory.vue'

const digest = useDigestStore()
const storyOpen = ref(false)

onMounted(() => {
  void digest.loadIndex()
})

const heroImage = computed(() => digest.active?.summary.listening.top_track?.album_image_url ?? null)
usePaletteAmbient(() => heroImage.value)

const state = computed<ViewState>(() => {
  if (digest.loading && !digest.active) return 'loading'
  if (digest.error && !digest.active) return 'error'
  return 'ready'
})

const summary = computed(() => digest.active?.summary ?? null)

const modes: { id: DigestMode; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
]

const periodPills = computed(() => {
  if (digest.mode === 'week') return digest.weeks.map((w) => ({ key: w.week_start, label: w.label }))
  if (digest.mode === 'month') return digest.months
  return digest.years
})

const topTracks = computed(() => summary.value?.listening.top_tracks ?? (summary.value?.listening.top_track ? [summary.value.listening.top_track] : []))
const topArtists = computed(() => summary.value?.listening.top_artists ?? (summary.value?.listening.top_artist ? [summary.value.listening.top_artist] : []))

const maxArtistPlays = computed(() => Math.max(1, ...topArtists.value.map((a) => a.plays)))

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

const eyebrow = computed(() => {
  if (!digest.active) return 'Recap'
  if (digest.mode === 'week' && digest.active.iso_week) return `Week ${digest.active.iso_week} · ${digest.active.label}`
  if (digest.mode === 'month') return `Month in review · ${digest.active.label}`
  return `Year in review · ${digest.active.label}`
})

const stageTitle = computed(() => {
  const headline = digest.active?.headline || 'Your recap'
  const words = headline.trim().split(' ')
  if (words.length <= 2) return { title: headline, accent: '' }
  const accent = words.pop() ?? ''
  return { title: words.join(' '), accent }
})

const lede = computed(() => {
  const s = summary.value
  if (!s) return 'Music, sports, cellar, library and code — gathered into one edition.'
  const parts = [`${formatDuration(s.listening.minutes)} listened (${s.listening.plays.toLocaleString()} plays)`]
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
      aside: digest.mode === 'week' && delta != null ? `${delta >= 0 ? '+' : ''}${delta}%` : undefined,
      value: formatDuration(s.listening.minutes),
      sub: `${s.listening.plays.toLocaleString()} plays`,
      variant: 'solid',
      span: 3,
      imageUrl: heroImage.value ?? undefined,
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

const maxDayMinutes = computed(() => Math.max(1, ...(summary.value?.listening.days ?? []).map((d) => d.minutes)))

function selectPeriod(key: string): void {
  if (digest.mode === 'week') void digest.loadWeek(key)
  else void digest.loadPeriod(digest.mode, key)
}

function retry(): void {
  if (digest.selectedKey) selectPeriod(digest.selectedKey)
  else void digest.loadIndex()
}
</script>

<template>
  <IndexTemplate :state="state">
    <template #stage>
      <NxStage
        :eyebrow="eyebrow"
        :title="stageTitle.title"
        :accent="stageTitle.accent"
        :lede="lede"
      >
        <template v-if="heroImage" #visual>
          <img :src="heroImage" alt="" class="hero-art" />
        </template>
        <template #actions>
          <div class="mode-switch" role="tablist" aria-label="Recap period type">
            <button
              v-for="m in modes"
              :key="m.id"
              type="button"
              role="tab"
              :aria-selected="digest.mode === m.id"
              class="mode-btn"
              :class="{ active: digest.mode === m.id }"
              @click="digest.switchMode(m.id)"
            >
              {{ m.label }}
            </button>
          </div>
          <Button rounded severity="contrast" label="Play story" :disabled="!digest.active" @click="storyOpen = true">
            <template #icon="{ class: iconClass }">
              <NxIcon name="play" :size="16" :class="iconClass" />
            </template>
          </Button>
          <Button rounded severity="secondary" label="Refresh" :loading="digest.loading" @click="retry">
            <template #icon="{ class: iconClass }">
              <NxIcon name="refresh" :size="16" :class="iconClass" />
            </template>
          </Button>
        </template>
      </NxStage>
    </template>

    <template #error>
      <NxEmptyState title="Could not load recap" :body="digest.error || 'Try again in a moment.'" icon="close" tone="error">
        <Button label="Retry" rounded severity="secondary" @click="retry" />
      </NxEmptyState>
    </template>

    <template v-if="summary" #fields>
      <CollectionFields section="listening" :fields="fields" />
    </template>

    <div v-if="summary" class="digest">
      <div v-if="periodPills.length" class="periods nx-rise" role="tablist" aria-label="Select period">
        <button
          v-for="p in periodPills"
          :key="p.key"
          type="button"
          role="tab"
          :aria-selected="digest.selectedKey === p.key"
          class="period-pill"
          :class="{ active: digest.selectedKey === p.key }"
          @click="selectPeriod(p.key)"
        >
          {{ p.label }}
        </button>
      </div>

      <div v-if="digest.error" class="inline-error" role="alert">
        <span>{{ digest.error }}</span>
        <Button label="Retry" rounded severity="secondary" size="small" @click="retry" />
      </div>

      <div class="grid">
        <!-- Top Tracks with real album covers -->
        <NxPanel title="Heavy rotation" class="nx-rise" style="--i: 1">
          <div v-if="topTracks.length" class="track-list">
            <div v-for="(t, i) in topTracks" :key="`${t.name}-${i}`" class="track-row" :style="{ '--i': i }">
              <span class="rank">{{ String(i + 1).padStart(2, '0') }}</span>
              <img v-if="t.album_image_url" :src="t.album_image_url" alt="" class="art" loading="lazy" />
              <span v-else class="art art-fallback"><NxIcon name="music" :size="16" /></span>
              <div class="row-main">
                <strong class="truncate">{{ t.name }}</strong>
                <span class="sub truncate">{{ t.artist }}</span>
              </div>
              <span class="plays">{{ t.plays }}×</span>
            </div>
          </div>
          <p v-else class="quiet">No plays logged in this period.</p>

          <div v-if="digest.mode === 'week' && summary.listening.days.length" class="day-bars" role="img" aria-label="Daily listening minutes">
            <div v-for="(day, i) in summary.listening.days" :key="day.date" class="day-col" :style="{ '--i': i }">
              <div class="day-track">
                <i
                  class="day-fill"
                  :style="{ height: day.minutes > 0 ? `${Math.max(10, Math.round((day.minutes / maxDayMinutes) * 100))}%` : '4px' }"
                  :class="{ empty: day.minutes === 0 }"
                  :title="`${day.day_name}: ${day.minutes}m (${day.plays} plays)`"
                />
              </div>
              <span class="day-label">{{ day.label }}</span>
            </div>
          </div>
        </NxPanel>

        <!-- Top Artists with circular avatars -->
        <NxPanel title="Top artists" class="nx-rise" style="--i: 2">
          <div v-if="topArtists.length" class="artist-list">
            <div v-for="(a, i) in topArtists" :key="`${a.name}-${i}`" class="artist-row" :style="{ '--i': i }">
              <img v-if="a.image_url" :src="a.image_url" alt="" class="avatar" loading="lazy" />
              <span v-else class="avatar avatar-fallback">{{ a.name.slice(0, 1).toUpperCase() }}</span>
              <div class="artist-main">
                <div class="artist-top">
                  <strong class="truncate">{{ a.name }}</strong>
                  <span class="sub">{{ a.plays }}× · {{ a.minutes }}m</span>
                </div>
                <div class="meter-track">
                  <i class="meter-fill" :style="{ width: `${Math.max(6, Math.round((a.plays / maxArtistPlays) * 100))}%` }" />
                </div>
              </div>
            </div>
          </div>
          <p v-else class="quiet">No artists logged in this period.</p>
        </NxPanel>

        <!-- Sports & F1 with team badges -->
        <NxPanel title="Sports & F1" class="nx-rise" style="--i: 3">
          <div v-if="summary.sports.highlights.length" class="sports-list">
            <div v-for="ev in summary.sports.highlights" :key="ev.id" class="sport-row">
              <div class="team home">
                <span class="truncate">{{ ev.home_team }}</span>
                <img v-if="ev.home_badge_url" :src="ev.home_badge_url" alt="" class="badge" loading="lazy" />
              </div>
              <div class="score-pill" :class="{ starred: ev.starred }">
                <span v-if="ev.starred" class="star" aria-label="Favorite team">★</span>
                {{ ev.home_score }} – {{ ev.away_score }}
              </div>
              <div class="team away">
                <img v-if="ev.away_badge_url" :src="ev.away_badge_url" alt="" class="badge" loading="lazy" />
                <span class="truncate">{{ ev.away_team }}</span>
              </div>
            </div>
          </div>
          <p v-else class="quiet">No completed results recorded in this period.</p>

          <div v-if="summary.f1" class="f1-card">
            <NxIcon name="f1" :size="16" />
            <div class="row-main">
              <strong>{{ summary.f1.meeting_name }}</strong>
              <span class="sub">{{ summary.f1.sessions_count }} sessions{{ summary.f1.replay_ready ? ' · Replay ready' : '' }}</span>
            </div>
          </div>
        </NxPanel>

        <!-- Cellar & Library with real photos & book covers -->
        <NxPanel title="Cellar, Library & Code" class="nx-rise" style="--i: 4">
          <div v-if="summary.cellar.items.length || summary.library.items.length || summary.github.repos.length" class="media-list">
            <div v-for="(item, idx) in summary.cellar.items" :key="`c-${idx}`" class="media-row">
              <img v-if="item.image_url" :src="item.image_url" alt="" class="thumb" loading="lazy" />
              <span v-else class="thumb thumb-fallback"><NxIcon name="cellar" :size="16" /></span>
              <div class="row-main">
                <strong class="truncate">{{ item.name }}</strong>
                <span class="sub truncate">{{ item.note }}</span>
              </div>
              <span class="tag">{{ item.tag }}</span>
            </div>

            <div v-for="book in summary.library.items" :key="`b-${book.title}`" class="media-row">
              <img v-if="book.image_url" :src="book.image_url" alt="" class="thumb cover" loading="lazy" />
              <span v-else class="thumb cover thumb-fallback"><NxIcon name="library" :size="16" /></span>
              <div class="row-main">
                <strong class="truncate">{{ book.title }}</strong>
                <span class="sub">{{ book.rating ? `Rated ${book.rating}/5` : book.status }}</span>
              </div>
              <span class="tag">{{ book.status }}</span>
            </div>

            <div v-for="repo in summary.github.repos" :key="`r-${repo.full_name}`" class="media-row">
              <span class="thumb thumb-fallback"><NxIcon name="code" :size="16" /></span>
              <div class="row-main">
                <strong class="truncate">{{ repo.full_name }}</strong>
                <span class="sub">{{ repo.language || 'Repository' }}</span>
              </div>
              <span class="tag">Code</span>
            </div>
          </div>
          <p v-else class="quiet">Nothing logged across cellar, library or code yet.</p>
        </NxPanel>
      </div>
    </div>

    <DigestWrappedStory
      v-if="digest.active"
      :open="storyOpen"
      :digest="digest.active"
      :mode="digest.mode"
      @close="storyOpen = false"
    />
  </IndexTemplate>
</template>

<style scoped>
.hero-art {
  border-radius: var(--r-xl);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  transition: transform 0.6s var(--ease);
}

.hero-art:hover {
  transform: scale(1.03) rotate(-1deg);
}

.mode-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--tint);
}

.mode-btn {
  border: 0;
  background: transparent;
  color: var(--ink-2);
  padding: 7px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}

.mode-btn:focus-visible,
.period-pill:focus-visible {
  outline: 2px solid var(--acc);
  outline-offset: 2px;
}

.mode-btn.active {
  background: var(--acc);
  color: var(--bg);
  font-weight: 600;
}

.digest {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.periods {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.period-pill {
  border: 1px solid var(--line);
  background: var(--tint);
  color: var(--ink-2);
  border-radius: 999px;
  padding: 7px 14px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s var(--ease);
}

.period-pill:hover {
  border-color: var(--line-strong);
  color: var(--ink);
}

.period-pill.active {
  background: var(--tint-2);
  border-color: var(--acc);
  color: var(--ink);
}

.inline-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--r-md);
  background: color-mix(in srgb, var(--bad) 14%, transparent);
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.track-list,
.artist-list,
.media-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.track-row,
.artist-row,
.media-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px;
  border-radius: var(--r-md);
  background: var(--tint);
  transition: transform 0.2s var(--ease), background 0.2s;
}

.track-row:hover,
.artist-row:hover,
.media-row:hover {
  background: var(--tint-2);
  transform: translateX(3px);
}

.rank {
  font-family: var(--font-mono, monospace);
  font-size: 12px;
  color: var(--ink-3);
  width: 20px;
}

.art,
.thumb {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
}

.thumb.cover {
  width: 34px;
  height: 48px;
  border-radius: 6px;
}

.avatar {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  object-fit: cover;
  flex-shrink: 0;
}

.art-fallback,
.avatar-fallback,
.thumb-fallback {
  display: grid;
  place-items: center;
  background: var(--tint-2);
  color: var(--ink-3);
  font-weight: 700;
}

.row-main,
.artist-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.artist-top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13.5px;
}

.meter-track {
  height: 6px;
  border-radius: 999px;
  background: var(--line);
  overflow: hidden;
}

.meter-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--acc);
  transition: width 0.55s var(--ease);
}

.plays {
  font-variant-numeric: tabular-nums;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-2);
}

.day-bars {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}

.day-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.day-track {
  width: 100%;
  height: 76px;
  display: flex;
  align-items: flex-end;
}

.day-fill {
  display: block;
  width: 100%;
  border-radius: 6px 6px 2px 2px;
  background: var(--acc);
  transition: height 0.5s var(--ease);
}

.day-fill.empty {
  background: var(--line);
}

.day-label,
.sub {
  font-size: 12px;
  color: var(--ink-3);
}

.sports-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sport-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--r-md);
  background: var(--tint);
}

.team {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 500;
  min-width: 0;
}

.team.home {
  justify-content: flex-end;
  text-align: right;
}

.badge {
  width: 24px;
  height: 24px;
  object-fit: contain;
  flex-shrink: 0;
}

.score-pill {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--tint-2);
  font-family: var(--font-mono, monospace);
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
}

.score-pill.starred {
  color: var(--acc);
}

.f1-card {
  margin-top: 12px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
}

.tag {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ink-3);
  flex-shrink: 0;
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quiet {
  margin: 0;
  color: var(--ink-3);
  font-size: 14px;
}

@media (max-width: 960px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
