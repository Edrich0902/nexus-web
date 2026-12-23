<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import http from '@lib/http'
import NxPanel from '@design/components/NxPanel.vue'

type MoodPoint = {
  bucket: string
  label: string
  plays: number
  energy: number | null
  valence: number | null
  danceability: number | null
  acousticness: number | null
  tempo: number | null
}

type MoodMilestone = {
  bucket: string
  kind: 'book' | 'wine'
  label: string
  date: string
}

type MetricKey = 'energy' | 'valence' | 'danceability' | 'acousticness' | 'tempo'

const props = defineProps<{ range?: string }>()

const metrics: { key: MetricKey; label: string; unit: string }[] = [
  { key: 'energy', label: 'Energy', unit: '' },
  { key: 'valence', label: 'Valence', unit: '' },
  { key: 'danceability', label: 'Danceability', unit: '' },
  { key: 'acousticness', label: 'Acousticness', unit: '' },
  { key: 'tempo', label: 'Tempo', unit: ' BPM' },
]

const selected = ref<MetricKey>('energy')
const points = ref<MoodPoint[]>([])
const milestones = ref<MoodMilestone[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const r = props.range === 'all' ? 'all' : '1y'
    const { data } = await http.get<{ points: MoodPoint[]; milestones: MoodMilestone[] }>(
      '/api/v1/spotify/stats/mood-timeline',
      { params: { range: r } },
    )
    points.value = data.points
    milestones.value = data.milestones
  } catch {
    error.value = 'Could not load mood timeline.'
  } finally {
    loading.value = false
  }
}

onMounted(() => void load())
watch(() => props.range, () => void load())

const activeMeta = computed(() => metrics.find((m) => m.key === selected.value) ?? metrics[0])

const values = computed(() =>
  points.value.map((p) => p[selected.value]).filter((v): v is number => v != null),
)

const avgText = computed(() => {
  if (!values.value.length) return '—'
  const avg = values.value.reduce((a, b) => a + b, 0) / values.value.length
  return selected.value === 'tempo' ? `${Math.round(avg)} BPM` : avg.toFixed(2)
})

const svgPath = computed(() => {
  const vals = points.value.map((p) => p[selected.value])
  const valid = vals.filter((v): v is number => v != null)
  if (valid.length < 2) return null
  const min = Math.min(...valid)
  const max = Math.max(...valid)
  const span = Math.max(0.05, max - min)
  const w = 720
  const h = 160
  const px = 28
  const py = 16
  const step = (w - px * 2) / Math.max(1, points.value.length - 1)
  const coords = points.value
    .map((p, i) => {
      const v = p[selected.value]
      if (v == null) return null
      const x = px + i * step
      const y = py + (h - py * 2) * (1 - (v - min) / span)
      return { x, y, label: p.label, v, bucket: p.bucket }
    })
    .filter((c): c is NonNullable<typeof c> => c !== null)

  const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
  const area = `${line} L${coords[coords.length - 1].x.toFixed(1)},${h - py} L${coords[0].x.toFixed(1)},${h - py} Z`
  return { line, area, coords, w, h }
})
</script>

<template>
  <NxPanel title="Mood timeline" class="nx-rise">
    <template #action>
      <div class="metric-pills" role="tablist" aria-label="Audio feature metric">
        <button
          v-for="m in metrics"
          :key="m.key"
          type="button"
          role="tab"
          :aria-selected="selected === m.key"
          class="metric-pill"
          :class="{ active: selected === m.key }"
          @click="selected = m.key"
        >
          {{ m.label }}
        </button>
      </div>
    </template>

    <div v-if="loading && !points.length" class="quiet">Loading audio-feature timeline…</div>
    <div v-else-if="error" class="err-row">
      <span class="quiet">{{ error }}</span>
      <Button label="Retry" size="small" rounded severity="secondary" @click="load" />
    </div>
    <div v-else-if="!svgPath" class="quiet">Not enough analyzed tracks yet for a timeline.</div>
    <div v-else class="mood">
      <div class="mood-head">
        <div>
          <span class="sub">Average {{ activeMeta.label }}</span>
          <div class="mood-avg">{{ avgText }}</div>
        </div>
        <span class="sub">{{ points.length }} buckets</span>
      </div>

      <svg :viewBox="`0 0 ${svgPath.w} ${svgPath.h + 20}`" class="chart" role="img" :aria-label="`${activeMeta.label} over time`">
        <path :d="svgPath.area" fill="var(--acc)" fill-opacity="0.14" />
        <path :d="svgPath.line" fill="none" stroke="var(--acc)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        <circle
          v-for="c in svgPath.coords"
          :key="c.bucket"
          :cx="c.x"
          :cy="c.y"
          r="3.5"
          fill="var(--acc)"
        >
          <title>{{ c.label }}: {{ c.v }}{{ activeMeta.unit }}</title>
        </circle>
      </svg>

      <div v-if="milestones.length" class="milestones">
        <span v-for="ms in milestones.slice(0, 6)" :key="`${ms.kind}-${ms.date}-${ms.label}`" class="ms-chip">
          {{ ms.kind === 'book' ? '●' : '◆' }} {{ ms.label }}
        </span>
      </div>
    </div>
  </NxPanel>
</template>

<style scoped>
.metric-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.metric-pill {
  border: 1px solid var(--line);
  background: transparent;
  color: var(--ink-3);
  border-radius: 999px;
  padding: 5px 11px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.metric-pill:focus-visible {
  outline: 2px solid var(--acc);
  outline-offset: 2px;
}

.metric-pill.active {
  background: var(--acc);
  border-color: var(--acc);
  color: var(--bg);
  font-weight: 600;
}

.mood {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.mood-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
}

.mood-avg {
  font-size: 26px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.chart {
  width: 100%;
  height: auto;
  display: block;
}

.milestones {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--line);
}

.ms-chip {
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--tint);
  color: var(--ink-2);
}

.err-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.sub,
.quiet {
  color: var(--ink-3);
  font-size: 13px;
  margin: 0;
}
</style>
