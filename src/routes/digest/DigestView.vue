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
const insights = computed(() => summary.value?.insights ?? null)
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

const collageImages = computed(() => {
  const urls: string[] = []
  for (const t of topTracks.value) if (t.album_image_url) urls.push(t.album_image_url)
  for (const a of topArtists.value) if (a.image_url) urls.push(a.image_url)
  return [...new Set(urls)].slice(0, 4)
})

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

function fmtShortDate(iso: string | undefined): string {
  if (!iso) return ''
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-ZA', { month: 'short', day: 'numeric' })
}

const editionLabel = computed(() => {
  if (!digest.active) return 'Edition'
  if (digest.mode === 'week' && digest.active.iso_week) return `Issue W${digest.active.iso_week} · ${digest.active.label}`
  if (digest.mode === 'month') return `${digest.active.label} Edition`
  return `${digest.active.label} Wrapped`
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
  <div class="wrapped-hub">
    <div v-if="digest.loading && !digest.active" class="loading-box">
      <span class="loader-ring" />
      <span>Unwrapping your data…</span>
    </div>

    <NxEmptyState
      v-else-if="digest.error && !digest.active"
      title="Could not load recap"
      :body="digest.error"
      icon="close"
      tone="error"
    >
      <Button label="Retry" rounded severity="secondary" @click="retry" />
    </NxEmptyState>

    <template v-else-if="digest.active && summary && listening">
      <!-- Period Navigation -->
      <header class="top-bar nx-rise">
        <div class="mode-switch" role="tablist">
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
        <div class="periods" role="tablist">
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

      <!-- Saturated Hero Poster -->
      <section class="poster-hero nx-rise">
        <img v-if="heroImage" :src="heroImage" alt="" class="hero-blur" aria-hidden="true" />
        <div class="hero-dots" aria-hidden="true" />
        <div class="hero-copy">
          <span class="chip">{{ editionLabel }}</span>
          <h1 class="hero-title">{{ digest.active.headline }}</h1>
          <p v-if="listening.archetype" class="hero-sub">
            You were <b>{{ listening.archetype.name }}</b> — {{ listening.archetype.tagline }}
          </p>
          <div class="hero-cta">
            <Button rounded severity="contrast" size="large" label="Play Wrapped" @click="storyOpen = true">
              <template #icon="{ class: iconClass }">
                <NxIcon name="play" :size="18" :class="iconClass" />
              </template>
            </Button>
          </div>
        </div>
        <div v-if="collageImages.length" class="collage" aria-hidden="true">
          <img v-for="(url, i) in collageImages" :key="url" :src="url" alt="" class="pol" :class="`p-${i}`" />
          <span v-if="listening.top_track" class="hero-sticker">#1 {{ listening.top_track.name }}</span>
        </div>
      </section>

      <!-- Multi-Theme Wrapped Bento Grid -->
      <section class="bento">
        <!-- 1. ACID LIME — The Binge Record -->
        <article class="tile tile-acid span-6 nx-rise" style="--i: 1">
          <span class="wm">{{ insights?.listening.nonstop_days ?? 0 }}D</span>
          <span class="eyebrow">The binge record</span>
          <div class="big">{{ formatDuration(listening.minutes) }}</div>
          <p class="tile-copy">
            That’s <b>{{ insights?.listening.nonstop_days ?? 0 }} straight days</b> of non-stop music across
            <b>{{ listening.plays.toLocaleString() }}</b> plays.
          </p>
          <div class="mini-stats">
            <div>
              <strong>{{ insights?.listening.longest_streak_days ?? 0 }}d</strong>
              <span>longest streak</span>
            </div>
            <div v-if="insights?.listening.binge_day">
              <strong>{{ insights.listening.binge_day.plays }}×</strong>
              <span>peak day ({{ fmtShortDate(insights.listening.binge_day.date) }})</span>
            </div>
            <div v-if="insights?.listening.most_replayed_in_day">
              <strong>{{ insights.listening.most_replayed_in_day.plays }}×</strong>
              <span>{{ insights.listening.most_replayed_in_day.track }}</span>
            </div>
          </div>
        </article>

        <!-- 2. TERMINAL BLUEPRINT — Code & Ship -->
        <article class="tile tile-terminal span-6 nx-rise" style="--i: 2">
          <div class="term-dots"><i /><i /><i /><span>nexus://github/recap</span></div>
          <span class="eyebrow">Code &amp; ship</span>
          <div class="big">{{ insights?.github.contributions ?? 0 }} pushes</div>
          <p class="tile-copy">
            <b>{{ insights?.github.merged_pr_count ?? 0 }} PRs merged</b> · {{ insights?.github.open_pr_count ?? 0 }} open ·
            longest streak <b>{{ insights?.github.longest_streak ?? 0 }} days</b>.
          </p>
          <div v-if="insights?.github.busiest_day" class="callout">
            $ busiest_day: <b>{{ fmtShortDate(insights.github.busiest_day.date) }}</b> ({{ insights.github.busiest_day.count }} commits)
          </div>
          <div v-if="insights?.github.top_languages.length" class="lang-pills">
            <span v-for="l in insights.github.top_languages" :key="l.language">{{ l.language }} · {{ l.count }}</span>
          </div>
        </article>

        <!-- 3. PIT WALL CRIMSON — F1 Telemetry -->
        <article class="tile tile-red span-4 nx-rise" style="--i: 3">
          <div class="pit-flag" aria-hidden="true" />
          <span class="eyebrow">Race control · Telemetry</span>
          <div class="big italic">{{ (insights?.f1.laps_synced ?? 0).toLocaleString() }}</div>
          <p class="tile-copy">
            F1 laps crunched across <b>{{ insights?.f1.sessions_synced ?? 0 }}</b> synced sessions.
          </p>
          <span v-if="summary.f1" class="gp-tag">{{ summary.f1.meeting_name }}</span>
        </article>

        <!-- 4. STADIUM EMERALD — Matchday Shootout Ticket -->
        <article class="tile tile-stadium span-8 nx-rise" style="--i: 4">
          <div class="stadium-split">
            <div class="stadium-left">
              <span class="eyebrow">Matchday chaos · {{ summary.sports.count }} matches</span>
              <div class="big">{{ (insights?.sports.total_points ?? 0).toLocaleString() }}</div>
              <p class="tile-copy">points &amp; goals tracked across every fixture.</p>
            </div>
            <div v-if="insights?.sports.highest_scoring" class="match-ticket">
              <span class="ticket-kicker">Biggest shootout</span>
              <b class="ticket-score">{{ insights.sports.highest_scoring.score }}</b>
              <strong>{{ insights.sports.highest_scoring.match }}</strong>
              <span class="ticket-meta">{{ insights.sports.highest_scoring.league || 'Tracked Fixture' }} · {{ insights.sports.highest_scoring.total }} pts</span>
            </div>
          </div>
        </article>

        <!-- 5. PLUM — #1 Anthem & Top Tracks -->
        <article class="tile tile-plum span-7 nx-rise" style="--i: 5">
          <span class="eyebrow">Heavy rotation · {{ listening.repeat_rate ?? 0 }}% repeat rate</span>
          <div v-if="topTracks.length" class="anthem-stack">
            <div v-for="(t, i) in topTracks.slice(0, 5)" :key="`${t.name}-${i}`" class="t-row" :class="{ lead: i === 0 }">
              <span class="t-rank">{{ String(i + 1).padStart(2, '0') }}</span>
              <img v-if="t.album_image_url" :src="t.album_image_url" alt="" class="t-art" loading="lazy" />
              <div class="t-main">
                <strong>{{ t.name }}</strong>
                <span>{{ t.artist }}</span>
              </div>
              <b class="t-plays">{{ t.plays }}×</b>
            </div>
          </div>
          <p v-else class="tile-copy">No tracks played in this period.</p>
        </article>

        <!-- 6. SUNSET — #1 Artist & Obsessions -->
        <article class="tile tile-sunset span-5 nx-rise" style="--i: 6">
          <span class="eyebrow">Artist obsession</span>
          <template v-if="listening.top_artist">
            <div class="obs-head">
              <img v-if="listening.top_artist.image_url" :src="listening.top_artist.image_url" alt="" class="obs-avatar" />
              <div>
                <div class="obs-name">{{ listening.top_artist.name }}</div>
                <p class="tile-copy">{{ listening.loyalty_percent ?? 0 }}% of all plays · {{ listening.top_artist.plays.toLocaleString() }}×</p>
              </div>
            </div>
            <div class="lang-pills">
              <span v-if="listening.top_genre">{{ listening.top_genre }}</span>
              <span v-if="listening.peak_hour != null">Peak {{ String(listening.peak_hour).padStart(2, '0') }}:00</span>
              <span v-if="listening.vibe?.tempo">{{ listening.vibe.tempo }} BPM</span>
            </div>
          </template>
          <p v-else class="tile-copy">No artist plays logged yet.</p>
        </article>

        <!-- 7. WARM PAPER EDITORIAL — Beyond The Speakers -->
        <article class="tile tile-paper span-12 nx-rise" style="--i: 7">
          <div class="dark-head">
            <span class="eyebrow">Life logged · {{ insights?.life.activity_events ?? 0 }} events in Nexus</span>
            <span class="dark-meta">
              {{ insights?.life.total_cellar ?? 0 }} wines in cellar · {{ insights?.life.total_books ?? 0 }} books in library
            </span>
          </div>
          <div v-if="summary.cellar.items.length || summary.library.items.length" class="life-strip">
            <div v-for="(item, i) in summary.cellar.items" :key="`c-${i}`" class="life-card">
              <img v-if="item.image_url" :src="item.image_url" alt="" class="life-img" />
              <div class="life-txt">
                <span>{{ item.tag }}</span>
                <strong>{{ item.name }}</strong>
              </div>
            </div>
            <div v-for="(b, i) in summary.library.items" :key="`b-${i}`" class="life-card">
              <img v-if="b.image_url" :src="b.image_url" alt="" class="life-img" />
              <div class="life-txt">
                <span>{{ b.status }}</span>
                <strong>{{ b.title }}</strong>
              </div>
            </div>
          </div>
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
.wrapped-hub {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding-bottom: 56px;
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

.top-bar {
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
}

.mode-btn.active {
  background: var(--acc);
  color: #08130f;
  font-weight: 800;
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
  cursor: pointer;
}

.period-pill.active {
  border-color: var(--acc);
  background: var(--tint-2);
  color: var(--ink);
  font-weight: 600;
}

/* Saturated Hero Poster */
.poster-hero {
  position: relative;
  border-radius: 32px;
  overflow: hidden;
  padding: clamp(28px, 5vw, 54px);
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(240px, 0.85fr);
  gap: 28px;
  align-items: center;
  background: linear-gradient(135deg, #06281c, #180c2f 55%, #30120b);
  min-height: 360px;
}

.hero-blur {
  position: absolute;
  inset: -40px;
  width: calc(100% + 80px);
  height: calc(100% + 80px);
  object-fit: cover;
  filter: blur(60px) saturate(1.8);
  opacity: 0.42;
}

.hero-dots {
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgba(184, 255, 61, 0.2) 1px, transparent 1px);
  background-size: 22px 22px;
  opacity: 0.45;
  pointer-events: none;
}

.hero-sticker {
  position: absolute;
  bottom: 10px;
  left: 6%;
  z-index: 5;
  max-width: 220px;
  padding: 7px 13px;
  border-radius: 8px;
  background: #b8ff3d;
  color: #091206;
  font-size: 12px;
  font-weight: 900;
  transform: rotate(-4deg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
}

.hero-copy {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.chip {
  align-self: flex-start;
  padding: 5px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  backdrop-filter: blur(8px);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #fff;
}

.hero-title {
  margin: 0;
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: clamp(46px, 6.8vw, 82px);
  font-weight: 400;
  line-height: 0.94;
  color: #fff;
}

.hero-sub {
  margin: 0;
  font-size: 16px;
  color: rgba(255, 255, 255, 0.84);
}

.collage {
  position: relative;
  z-index: 2;
  height: 270px;
}

.pol {
  position: absolute;
  object-fit: cover;
  border-radius: 18px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
  border: 2px solid rgba(255, 255, 255, 0.22);
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.pol.p-0 { width: 180px; height: 180px; top: 8px; left: 16%; transform: rotate(-6deg); z-index: 4; }
.pol.p-1 { width: 144px; height: 144px; top: 82px; right: 4%; transform: rotate(7deg); z-index: 3; }
.pol.p-2 { width: 118px; height: 118px; bottom: 0; left: 4%; transform: rotate(4deg); z-index: 2; }
.pol.p-3 { width: 108px; height: 108px; top: 0; right: 14%; transform: rotate(-9deg); z-index: 1; }
.poster-hero:hover .pol.p-0 { transform: rotate(-2deg) scale(1.05); }
.poster-hero:hover .pol.p-1 { transform: rotate(3deg) translateX(6px); }

/* Saturated Poster Bento */
.bento {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 16px;
}

.tile {
  position: relative;
  overflow: hidden;
  border-radius: 28px;
  padding: 26px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: #fff;
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.tile:hover {
  transform: translateY(-4px) scale(1.005);
}

.span-4 { grid-column: span 4; }
.span-5 { grid-column: span 5; }
.span-6 { grid-column: span 6; }
.span-7 { grid-column: span 7; }
.span-8 { grid-column: span 8; }
.span-12 { grid-column: span 12; }

.tile-acid {
  background: linear-gradient(145deg, #c6ff4f 0%, #6ef79a 58%, #2ae8a4 100%);
  color: #0b140d;
}
.tile-acid .eyebrow { color: rgba(11, 20, 13, 0.72); }
.tile-acid .tile-copy { color: rgba(11, 20, 13, 0.84); }
.tile-acid .wm { color: rgba(11, 20, 13, 0.08); }
.tile-acid .mini-stats div { background: rgba(11, 20, 13, 0.1); }
.tile-acid .mini-stats span { color: rgba(11, 20, 13, 0.7); }

.tile-terminal {
  background: linear-gradient(155deg, #060913 0%, #0d1b3d 65%, #071429 100%);
  border: 1px solid rgba(96, 165, 250, 0.35);
  background-image:
    linear-gradient(rgba(148, 197, 255, 0.08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(148, 197, 255, 0.08) 1px, transparent 1px),
    linear-gradient(155deg, #060913 0%, #0d1b3d 65%, #071429 100%);
  background-size: 28px 28px, 28px 28px, 100% 100%;
}
.term-dots { display: flex; align-items: center; gap: 6px; font-family: 'JetBrains Mono', monospace; font-size: 11px; color: rgba(230, 241, 255, 0.65); }
.term-dots i { width: 9px; height: 9px; border-radius: 50%; background: #ff5f56; }
.term-dots i:nth-child(2) { background: #ffbd2e; }
.term-dots i:nth-child(3) { background: #27c93f; }
.term-dots span { margin-left: 6px; }

.tile-red {
  background: repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.04) 0 12px, transparent 12px 24px), linear-gradient(145deg, #450a0a, #b91c1c);
}
.pit-flag { width: 100%; height: 10px; border-radius: 4px; background-image: linear-gradient(45deg, #fff 25%, transparent 25%), linear-gradient(-45deg, #fff 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #fff 75%), linear-gradient(-45deg, transparent 75%, #fff 75%); background-size: 12px 12px; background-position: 0 0, 0 6px, 6px -6px, -6px 0; opacity: 0.78; }
.big.italic { font-style: italic; }
.gp-tag { align-self: flex-start; margin-top: auto; padding: 5px 12px; border-radius: 999px; background: rgba(0, 0, 0, 0.35); font-size: 11.5px; font-weight: 800; letter-spacing: 0.04em; }

.tile-stadium {
  background: radial-gradient(circle at 80% 10%, rgba(52, 211, 153, 0.25), transparent 55%), linear-gradient(155deg, #04151f, #083024);
  border: 1px solid rgba(52, 211, 153, 0.26);
}
.stadium-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(240px, 0.95fr); gap: 20px; align-items: center; height: 100%; }
.stadium-left { display: flex; flex-direction: column; gap: 10px; }
.match-ticket {
  position: relative;
  padding: 20px 18px;
  border-radius: 16px;
  background: #f4f7f2;
  color: #091a14;
  border-top: 7px solid #10b981;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 4px;
  transform: rotate(1.8deg);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.38);
}
.match-ticket::before, .match-ticket::after {
  content: '';
  position: absolute;
  top: 52%;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #06211d;
}
.match-ticket::before { left: -9px; }
.match-ticket::after { right: -9px; }
.ticket-kicker { font-size: 10px; font-weight: 900; letter-spacing: 0.14em; text-transform: uppercase; color: #047857; }
.ticket-score { font-family: 'JetBrains Mono', monospace; font-size: 38px; font-weight: 900; line-height: 1; }
.match-ticket strong { font-family: 'Instrument Serif', Georgia, serif; font-size: 22px; line-height: 1.05; }
.ticket-meta { font-size: 11px; font-weight: 700; opacity: 0.68; }

.tile-plum { background: linear-gradient(135deg, #2e074f, #7e22ce); }
.tile-sunset { background: linear-gradient(135deg, #be123c, #f97316); }

.tile-paper {
  background: linear-gradient(150deg, #f6f0e2 0%, #efe4cf 100%);
  color: #161411;
}
.tile-paper .eyebrow { color: #c2410c; }
.tile-paper .dark-meta { color: rgba(22, 20, 17, 0.65); }
.tile-paper .life-card {
  background: #fffdf8;
  border: 1px solid rgba(22, 20, 17, 0.12);
  color: #161411;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08);
}
.tile-paper .life-img { background: #efe9df; }
.tile-paper .life-txt span { color: #c2410c; }

.wm {
  position: absolute;
  right: 18px;
  top: -12px;
  font-size: 112px;
  font-weight: 900;
  letter-spacing: -0.06em;
  color: rgba(255, 255, 255, 0.09);
  pointer-events: none;
  line-height: 1;
}

.eyebrow {
  position: relative;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.78);
}

.big {
  position: relative;
  font-size: clamp(36px, 4.5vw, 54px);
  font-weight: 900;
  letter-spacing: -0.03em;
  line-height: 0.98;
  font-variant-numeric: tabular-nums;
}

.tile-copy {
  position: relative;
  margin: 0;
  font-size: 14.5px;
  color: rgba(255, 255, 255, 0.88);
  max-width: 52ch;
}

.mini-stats {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: auto;
  padding-top: 12px;
}

.mini-stats div {
  background: rgba(0, 0, 0, 0.24);
  border-radius: 14px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.mini-stats strong {
  font-size: 22px;
  font-weight: 800;
}

.mini-stats span {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.78);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.callout {
  position: relative;
  padding: 10px 14px;
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.26);
  font-size: 13px;
}

.lang-pills {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: auto;
}

.lang-pills span {
  padding: 5px 11px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  font-size: 12px;
  font-weight: 600;
}

.chaos-grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: auto;
}

.chaos-box {
  background: rgba(0, 0, 0, 0.26);
  border-radius: 16px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.chaos-box span {
  font-size: 10.5px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: rgba(255, 255, 255, 0.74);
}

.chaos-box strong { font-size: 14px; }
.chaos-box b { font-family: 'JetBrains Mono', monospace; font-size: 20px; }

.anthem-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.t-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px;
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.22);
}

.t-row.lead {
  background: rgba(255, 255, 255, 0.16);
}

.t-rank {
  font-family: 'JetBrains Mono', monospace;
  font-weight: 800;
  width: 18px;
}

.t-art {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
}

.t-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.t-main strong,
.t-main span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.t-main span { font-size: 12px; color: rgba(255, 255, 255, 0.75); }
.t-plays { font-variant-numeric: tabular-nums; }

.obs-head {
  display: flex;
  align-items: center;
  gap: 16px;
}

.obs-avatar {
  width: 88px;
  height: 88px;
  border-radius: 50%;
  object-fit: cover;
  border: 3px solid rgba(255, 255, 255, 0.55);
  flex-shrink: 0;
}

.obs-name {
  font-family: 'Instrument Serif', Georgia, serif;
  font-size: 38px;
  line-height: 1;
}

.dark-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
}

.dark-meta {
  font-size: 12.5px;
  color: rgba(255, 255, 255, 0.68);
}

.life-strip {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}

.life-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--line);
}

.life-img {
  width: 56px;
  height: 70px;
  border-radius: 10px;
  object-fit: contain;
  background: rgba(255, 255, 255, 0.06);
  padding: 4px;
  flex-shrink: 0;
}

.life-txt {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.life-txt span {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--acc);
}

.life-txt strong {
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@keyframes spin { to { transform: rotate(360deg); } }

@media (max-width: 1024px) {
  .poster-hero, .stadium-split { grid-template-columns: minmax(0, 1fr); }
  .collage { display: none; }
  .span-4, .span-5, .span-6, .span-7, .span-8 { grid-column: span 12; }
  .mini-stats, .chaos-grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
