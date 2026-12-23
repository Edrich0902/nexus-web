<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { usePaletteAmbient } from '@design/usePaletteAmbient'
import NxEmptyState from '@design/components/NxEmptyState.vue'
import NxIcon from '@design/components/NxIcon.vue'
import { useDigestStore, type DigestMode } from '@stores/digest/digest.store'
import DigestWrappedStory from './DigestWrappedStory.vue'

const digest = useDigestStore()
const storyOpen = ref(false)

onMounted(() => {
  void digest.loadIndex()
})

const heroImage = computed(() => digest.active?.summary.listening.top_track?.album_image_url ?? null)
usePaletteAmbient(() => heroImage.value)

const summary = computed(() => digest.active?.summary ?? null)
const listening = computed(() => summary.value?.listening ?? null)
const archetype = computed(() => listening.value?.archetype ?? null)
const topTracks = computed(() => listening.value?.top_tracks ?? (listening.value?.top_track ? [listening.value.top_track] : []))
const topArtists = computed(() => listening.value?.top_artists ?? (listening.value?.top_artist ? [listening.value.top_artist] : []))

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

/** Pull up to 6 real images from across modules for the magazine cover collage. */
const collageImages = computed(() => {
  const urls: string[] = []
  for (const t of topTracks.value) if (t.album_image_url) urls.push(t.album_image_url)
  for (const a of topArtists.value) if (a.image_url) urls.push(a.image_url)
  for (const c of summary.value?.cellar.items ?? []) if (c.image_url) urls.push(c.image_url)
  for (const b of summary.value?.library.items ?? []) if (b.image_url) urls.push(b.image_url)
  return [...new Set(urls)].slice(0, 6)
})

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

const editionLabel = computed(() => {
  if (!digest.active) return 'Edition'
  if (digest.mode === 'week' && digest.active.iso_week) return `Issue W${digest.active.iso_week} · ${digest.active.label}`
  if (digest.mode === 'month') return `Monthly Edition · ${digest.active.label}`
  return `Annual Wrapped · ${digest.active.label}`
})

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
  <div class="edition-page">
    <!-- Loading -->
    <div v-if="digest.loading && !digest.active" class="loading-box">
      <span class="loader-ring" />
      <span>Assembling your edition…</span>
    </div>

    <!-- Error -->
    <NxEmptyState
      v-else-if="digest.error && !digest.active"
      title="Could not load recap"
      :body="digest.error"
      icon="close"
      tone="error"
    >
      <Button label="Retry" rounded severity="secondary" @click="retry" />
    </NxEmptyState>

    <!-- Editorial Magazine Issue -->
    <template v-else-if="digest.active && summary && listening">
      <!-- Top Controls Bar -->
      <header class="edition-bar nx-rise">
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

        <div class="periods" role="tablist" aria-label="Select period">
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
      </header>

      <!-- Magazine Cover Hero -->
      <section class="cover nx-rise">
        <img v-if="heroImage" :src="heroImage" alt="" class="cover-blur" aria-hidden="true" />
        <div class="cover-scrim" aria-hidden="true" />

        <div class="cover-copy">
          <span class="issue-chip">{{ editionLabel }}</span>
          <h1 class="cover-title">{{ digest.active.headline }}</h1>
          <p v-if="archetype" class="cover-arch">
            <b>{{ archetype.name }}</b> — {{ archetype.tagline }}
          </p>
          <div class="cover-stats">
            <div><b>{{ formatDuration(listening.minutes) }}</b><span>listened</span></div>
            <div><b>{{ summary.cellar.tastings_count }}</b><span>tastings</span></div>
            <div><b>{{ summary.sports.count }}</b><span>matches</span></div>
            <div><b>{{ summary.library.count }}</b><span>books</span></div>
          </div>
          <div class="cover-actions">
            <Button rounded severity="contrast" size="large" label="Play Wrapped" @click="storyOpen = true">
              <template #icon="{ class: iconClass }">
                <NxIcon name="play" :size="18" :class="iconClass" />
              </template>
            </Button>
          </div>
        </div>

        <!-- Floating Polaroid Collage -->
        <div v-if="collageImages.length" class="collage" aria-hidden="true">
          <img
            v-for="(url, i) in collageImages.slice(0, 4)"
            :key="url"
            :src="url"
            alt=""
            class="polaroid"
            :class="`p-${i}`"
            loading="lazy"
          />
        </div>
      </section>

      <div v-if="digest.error" class="inline-error" role="alert">
        <span>{{ digest.error }}</span>
        <Button label="Retry" rounded severity="secondary" size="small" @click="retry" />
      </div>

      <!-- Editorial Scrapbook Bento (distinct from /spotify/stats analytics) -->
      <section class="scrapbook">
        <!-- Chapter 1: #1 Anthem Card (Full-Bleed Image) -->
        <article v-if="listening.top_track" class="card anthem nx-rise" style="--i: 1">
          <img v-if="listening.top_track.album_image_url" :src="listening.top_track.album_image_url" alt="" class="card-bg" />
          <div class="card-shade" />
          <div class="card-body">
            <span class="chapter">#1 Anthem · {{ listening.top_track.plays }} plays</span>
            <h2>{{ listening.top_track.name }}</h2>
            <p>{{ listening.top_track.artist }}</p>
          </div>
        </article>

        <!-- Chapter 2: #1 Artist Portrait Card -->
        <article v-if="listening.top_artist" class="card artist-spot nx-rise" style="--i: 2">
          <img v-if="listening.top_artist.image_url" :src="listening.top_artist.image_url" alt="" class="card-bg" />
          <div class="card-shade warm" />
          <div class="card-body">
            <span class="chapter">#1 Artist · {{ listening.loyalty_percent ?? 0 }}% of plays</span>
            <h2>{{ listening.top_artist.name }}</h2>
            <p>{{ listening.top_artist.plays.toLocaleString() }} plays · {{ listening.top_artist.minutes.toLocaleString() }} minutes</p>
          </div>
        </article>

        <!-- Chapter 3: Capsule Stamp Card (Distinct Archetype + Genre + Repeat) -->
        <article class="card stamp nx-rise" style="--i: 3">
          <span class="chapter">Soundprint</span>
          <div class="stamp-big">{{ listening.repeat_rate ?? 0 }}%</div>
          <p class="stamp-sub">repeat rate across <b>{{ (listening.unique_tracks ?? 0).toLocaleString() }}</b> unique tracks</p>
          <div class="stamp-pills">
            <span v-if="listening.top_genre">{{ listening.top_genre }}</span>
            <span v-if="listening.peak_hour != null">Peak {{ String(listening.peak_hour).padStart(2, '0') }}:00</span>
            <span v-if="listening.vibe?.tempo">{{ listening.vibe.tempo }} BPM</span>
            <span>{{ listening.night_share ?? 0 }}% after dark</span>
          </div>
        </article>

        <!-- Chapter 4: Matchday Scrapbook -->
        <article class="card matchday nx-rise" style="--i: 4">
          <span class="chapter">Matchday highlights</span>
          <div v-if="summary.sports.highlights.length" class="md-list">
            <div v-for="ev in summary.sports.highlights.slice(0, 4)" :key="ev.id" class="md-row">
              <div class="md-team right">
                <span class="truncate">{{ ev.home_team }}</span>
                <img v-if="ev.home_badge_url" :src="ev.home_badge_url" alt="" class="md-badge" />
              </div>
              <span class="md-score" :class="{ starred: ev.starred }">{{ ev.home_score }}–{{ ev.away_score }}</span>
              <div class="md-team">
                <img v-if="ev.away_badge_url" :src="ev.away_badge_url" alt="" class="md-badge" />
                <span class="truncate">{{ ev.away_team }}</span>
              </div>
            </div>
          </div>
          <p v-else class="quiet">No completed matches in this edition.</p>
          <div v-if="summary.f1" class="f1-strip">
            <NxIcon name="f1" :size="15" />
            <span>{{ summary.f1.meeting_name }} · {{ summary.f1.sessions_count }} sessions</span>
          </div>
        </article>

        <!-- Chapter 5: Shelf & Pour Photo Wall -->
        <article class="card shelf nx-rise" style="--i: 5">
          <span class="chapter">Shelf &amp; pour</span>
          <div v-if="summary.cellar.items.length || summary.library.items.length" class="shelf-grid">
            <div v-for="(item, i) in summary.cellar.items.slice(0, 4)" :key="`c-${i}`" class="shelf-tile">
              <img v-if="item.image_url" :src="item.image_url" alt="" class="shelf-img" loading="lazy" />
              <span v-else class="shelf-img fallback"><NxIcon name="cellar" :size="20" /></span>
              <div class="shelf-meta">
                <span>{{ item.tag }}</span>
                <strong class="truncate">{{ item.name }}</strong>
              </div>
            </div>
            <div v-for="(b, i) in summary.library.items.slice(0, 4)" :key="`b-${i}`" class="shelf-tile">
              <img v-if="b.image_url" :src="b.image_url" alt="" class="shelf-img" loading="lazy" />
              <span v-else class="shelf-img fallback"><NxIcon name="library" :size="20" /></span>
              <div class="shelf-meta">
                <span>{{ b.status }}</span>
                <strong class="truncate">{{ b.title }}</strong>
              </div>
            </div>
          </div>
          <p v-else class="quiet">No bottles or books logged in this edition.</p>
        </article>
      </section>

      <DigestWrappedStory
        :open="storyOpen"
        :digest="digest.active"
        :mode="digest.mode"
        @close="storyOpen = false"
      />
    </template>
  </div>
</template>

<style scoped>
.edition-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding-bottom: 48px;
}

.loading-box {
  min-height: 40vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--ink-3);
}

.loader-ring {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid var(--line);
  border-top-color: var(--acc);
  animation: spin 0.8s linear infinite;
}

.edition-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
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
  padding: 7px 16px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.2s, color 0.2s;
}

.mode-btn.active {
  background: var(--acc);
  color: var(--bg);
  font-weight: 700;
}

.periods {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.period-pill {
  border: 1px solid var(--line);
  background: var(--tint);
  color: var(--ink-2);
  border-radius: 999px;
  padding: 6px 13px;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s;
}

.period-pill.active {
  border-color: var(--acc);
  color: var(--ink);
  background: var(--tint-2);
}

.mode-btn:focus-visible,
.period-pill:focus-visible {
  outline: 2px solid var(--acc);
  outline-offset: 2px;
}

/* Magazine Cover Hero */
.cover {
  position: relative;
  border-radius: 32px;
  overflow: hidden;
  padding: clamp(28px, 5vw, 56px);
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(240px, 0.9fr);
  gap: 32px;
  align-items: center;
  border: 1px solid var(--line);
  background: #0c1714;
  min-height: 390px;
}

.cover-blur {
  position: absolute;
  inset: -40px;
  width: calc(100% + 80px);
  height: calc(100% + 80px);
  object-fit: cover;
  filter: blur(55px) saturate(1.4);
  opacity: 0.42;
  pointer-events: none;
}

.cover-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(120deg, rgba(6, 12, 10, 0.88) 18%, rgba(6, 12, 10, 0.52) 65%, rgba(6, 12, 10, 0.78));
  pointer-events: none;
}

.cover-copy {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.issue-chip {
  align-self: flex-start;
  padding: 5px 12px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(8px);
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--acc);
}

.cover-title {
  margin: 0;
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: clamp(44px, 6.4vw, 76px);
  font-weight: 400;
  line-height: 0.96;
  color: #f4f7f5;
}

.cover-arch {
  margin: 0;
  font-size: 15.5px;
  color: rgba(244, 247, 245, 0.78);
  max-width: 48ch;
}

.cover-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  padding-top: 4px;
}

.cover-stats div {
  display: flex;
  flex-direction: column;
}

.cover-stats b {
  font-size: 28px;
  font-weight: 800;
  color: #f4f7f5;
  font-variant-numeric: tabular-nums;
}

.cover-stats span {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: rgba(244, 247, 245, 0.65);
}

.cover-actions {
  margin-top: 6px;
}

/* Polaroid Collage */
.collage {
  position: relative;
  z-index: 2;
  height: 300px;
}

.polaroid {
  position: absolute;
  object-fit: cover;
  border-radius: 18px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
  border: 2px solid rgba(255, 255, 255, 0.16);
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.polaroid.p-0 {
  width: 190px;
  height: 190px;
  top: 12px;
  left: 16%;
  transform: rotate(-6deg);
  z-index: 4;
}

.polaroid.p-1 {
  width: 156px;
  height: 156px;
  top: 86px;
  right: 4%;
  transform: rotate(7deg);
  z-index: 3;
}

.polaroid.p-2 {
  width: 128px;
  height: 128px;
  bottom: 0;
  left: 2%;
  transform: rotate(4deg);
  z-index: 2;
}

.polaroid.p-3 {
  width: 116px;
  height: 116px;
  top: 0;
  right: 12%;
  transform: rotate(-8deg);
  z-index: 1;
}

.cover:hover .polaroid.p-0 { transform: rotate(-2deg) scale(1.04); }
.cover:hover .polaroid.p-1 { transform: rotate(3deg) translateX(6px); }
.cover:hover .polaroid.p-2 { transform: rotate(-1deg) translateY(-6px); }
.cover:hover .polaroid.p-3 { transform: rotate(-12deg) translateY(-6px); }

/* Scrapbook Bento */
.scrapbook {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 16px;
  align-items: stretch;
}

.card {
  position: relative;
  border-radius: 26px;
  overflow: hidden;
  border: 1px solid var(--line);
  background: var(--tint);
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s;
}

.card:hover {
  transform: translateY(-3px);
  border-color: var(--line-strong);
}

.anthem {
  grid-column: span 6;
  min-height: 290px;
  justify-content: flex-end;
}

.artist-spot {
  grid-column: span 6;
  min-height: 290px;
  justify-content: flex-end;
}

.stamp {
  grid-column: span 5;
  background: linear-gradient(155deg, color-mix(in srgb, var(--acc) 20%, var(--tint)), var(--tint));
  justify-content: space-between;
}

.matchday {
  grid-column: span 7;
  justify-content: space-between;
}

.shelf {
  grid-column: span 12;
}

.card-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}

.card:hover .card-bg {
  transform: scale(1.06);
}

.card-shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(4, 10, 8, 0.92) 8%, rgba(4, 10, 8, 0.22) 65%, transparent);
}

.card-shade.warm {
  background: linear-gradient(to top, rgba(16, 10, 6, 0.92) 8%, rgba(16, 10, 6, 0.25) 65%, transparent);
}

.card-body {
  position: relative;
  z-index: 2;
  color: #f4f7f5;
}

.card-body h2 {
  margin: 6px 0 4px;
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: clamp(28px, 3vw, 40px);
  font-weight: 400;
  line-height: 1.02;
}

.card-body p {
  margin: 0;
  font-size: 14px;
  color: rgba(244, 247, 245, 0.78);
}

.chapter {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--acc);
}

.stamp-big {
  font-size: 64px;
  font-weight: 800;
  line-height: 0.95;
  letter-spacing: -0.04em;
  color: var(--acc);
  font-variant-numeric: tabular-nums;
}

.stamp-sub {
  margin: 0;
  font-size: 14px;
  color: var(--ink-2);
}

.stamp-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stamp-pills span {
  font-size: 11.5px;
  font-weight: 600;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--tint-2);
  color: var(--ink);
}

.md-list {
  display: flex;
  flex-direction: column;
}

.md-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-top: 1px solid var(--line);
  font-size: 13.5px;
}

.md-row:first-child {
  border-top: 0;
}

.md-team {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-weight: 500;
}

.md-team.right {
  justify-content: flex-end;
  text-align: right;
}

.md-badge {
  width: 24px;
  height: 24px;
  object-fit: contain;
  flex-shrink: 0;
}

.md-score {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  font-weight: 700;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--tint-2);
  white-space: nowrap;
}

.md-score.starred {
  color: var(--acc);
}

.f1-strip {
  margin-top: 6px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--ink-2);
}

.shelf-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

.shelf-tile {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--line);
  min-width: 0;
}

.shelf-img {
  width: 64px;
  height: 80px;
  border-radius: 10px;
  object-fit: contain;
  background: rgba(255, 255, 255, 0.06);
  padding: 4px;
  flex-shrink: 0;
}

.shelf-img.fallback {
  display: grid;
  place-items: center;
  background: var(--tint-2);
  color: var(--ink-3);
}

.shelf-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  font-size: 14px;
}

.shelf-meta span {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--acc);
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

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quiet {
  margin: 0;
  color: var(--ink-3);
  font-size: 13.5px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 1024px) {
  .cover {
    grid-template-columns: minmax(0, 1fr);
  }
  .collage {
    display: none;
  }
  .stamp,
  .matchday {
    grid-column: span 12;
  }
}

@media (max-width: 720px) {
  .anthem,
  .artist-spot,
  .stamp,
  .matchday,
  .shelf {
    grid-column: span 12;
  }
}
</style>
