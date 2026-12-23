<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import IndexTemplate from '@design/templates/IndexTemplate.vue'
import type { ViewState } from '@design/templates/types'
import { sections, type SectionKey } from '@design/tokens'
import NxStage from '@design/components/NxStage.vue'
import NxEmptyState from '@design/components/NxEmptyState.vue'
import NxIcon from '@design/components/NxIcon.vue'
import NxIconButton from '@design/components/NxIconButton.vue'
import { useGoalsStore } from '@stores/goals/goals.store'
import type { GoalMetric, GoalPeriod } from '@/types/goals/goals'

const store = useGoalsStore()
const dialogOpen = ref(false)

const form = reactive<{
  title: string
  metric: GoalMetric
  period: GoalPeriod
  target: number
}>({
  title: '',
  metric: 'books_finished',
  period: 'year',
  target: 12,
})

const metricMeta: Record<GoalMetric, { label: string; unit: string; section: SectionKey }> = {
  books_finished: { label: 'Books finished', unit: 'books', section: 'library' },
  wines_tasted: { label: 'Wines tasted', unit: 'wines', section: 'cellar' },
  beers_logged: { label: 'Beers logged', unit: 'beers', section: 'beer' },
  spirits_logged: { label: 'Spirits logged', unit: 'spirits', section: 'spirits' },
  recipes_cooked: { label: 'Recipes cooked', unit: 'meals', section: 'kitchen' },
  listening_hours: { label: 'Listening hours', unit: 'hours', section: 'listening' },
  active_repos: { label: 'Active repos', unit: 'repos', section: 'code' },
}

const metricOptions = Object.entries(metricMeta).map(([value, meta]) => ({ label: meta.label, value }))
const periodOptions = [
  { label: 'This year', value: 'year' },
  { label: 'This month', value: 'month' },
]

onMounted(() => {
  void store.loadGoals()
})

const state = computed<ViewState>(() => {
  if (store.loading && !store.goals.length) return 'loading'
  if (store.error && !store.goals.length) return 'error'
  return 'ready'
})

const completedCount = computed(() => store.goals.filter((g) => g.completed).length)

async function submit(): Promise<void> {
  if (!form.title.trim()) return
  const now = new Date()
  const ok = await store.create({
    title: form.title.trim(),
    metric: form.metric,
    period: form.period,
    target: Math.max(1, form.target),
    year: now.getFullYear(),
    month: form.period === 'month' ? now.getMonth() + 1 : null,
  })
  if (ok) {
    dialogOpen.value = false
    form.title = ''
  }
}
</script>

<template>
  <IndexTemplate :state="state">
    <template #stage>
      <NxStage
        eyebrow="Personal targets"
        :title="`${completedCount} of ${store.goals.length}`"
        accent="achieved"
        :lede="store.streakDays > 0 ? `Active ${store.streakDays}-day listening streak. Progress updates automatically from your logs.` : 'Set yearly or monthly targets tracked automatically from your Nexus data.'"
      >
        <template #actions>
          <Button rounded severity="contrast" label="New goal" @click="dialogOpen = true">
            <template #icon="{ class: iconClass }">
              <NxIcon name="plus" :size="16" :class="iconClass" />
            </template>
          </Button>
        </template>
      </NxStage>
    </template>

    <template #error>
      <NxEmptyState title="Could not load goals" :body="store.error || 'Try again.'" icon="close" tone="error">
        <Button label="Retry" rounded severity="secondary" @click="store.loadGoals()" />
      </NxEmptyState>
    </template>

    <div v-if="store.goals.length" class="goals-grid">
      <article
        v-for="(g, i) in store.goals"
        :key="g.id"
        class="goal-card nx-rise"
        :style="{ '--i': i, '--goal-acc': sections[metricMeta[g.metric].section].field.bg }"
      >
        <div class="goal-head">
          <span class="goal-tag">{{ metricMeta[g.metric].label }}</span>
          <div class="goal-actions">
            <span class="goal-pct">{{ g.percent }}%</span>
            <NxIconButton icon="trash" size="sm" label="Delete goal" @click="store.remove(g.id)" />
          </div>
        </div>
        <h3 class="goal-title">{{ g.title }}</h3>
        <div class="rail">
          <i class="rail-fill" :style="{ width: `${g.percent}%` }" />
        </div>
        <div class="goal-foot">
          <strong>{{ g.current }} / {{ g.target }} {{ metricMeta[g.metric].unit }}</strong>
          <span class="sub">{{ g.period === 'month' ? `${g.year}-${String(g.month).padStart(2, '0')}` : g.year }}</span>
        </div>
      </article>
    </div>

    <NxEmptyState
      v-else
      title="No goals yet"
      body="Create a target like reading 12 books or tasting 25 wines — Nexus updates it automatically."
    >
      <Button rounded severity="contrast" label="Create your first goal" @click="dialogOpen = true" />
    </NxEmptyState>

    <Dialog v-model:visible="dialogOpen" modal header="New goal" :style="{ width: 'min(460px, 94vw)' }">
      <form class="goal-form" @submit.prevent="submit">
        <label class="field">
          <span>Title</span>
          <InputText v-model="form.title" placeholder="Read 12 books in 2026" required />
        </label>
        <label class="field">
          <span>Metric</span>
          <Select v-model="form.metric" :options="metricOptions" option-label="label" option-value="value" />
        </label>
        <div class="field-row">
          <label class="field">
            <span>Period</span>
            <Select v-model="form.period" :options="periodOptions" option-label="label" option-value="value" />
          </label>
          <label class="field">
            <span>Target</span>
            <InputNumber v-model="form.target" :min="1" :max="100000" fluid />
          </label>
        </div>
        <div class="form-actions">
          <Button type="button" label="Cancel" severity="secondary" rounded @click="dialogOpen = false" />
          <Button type="submit" label="Save goal" rounded :loading="store.saving" />
        </div>
      </form>
    </Dialog>
  </IndexTemplate>
</template>

<style scoped>
.goals-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.goal-card {
  padding: 22px;
  border-radius: var(--r-xl);
  background: var(--tint);
  border: 1px solid var(--line);
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: transform 0.25s var(--ease), border-color 0.25s;
}

.goal-card:hover {
  transform: translateY(-2px);
  border-color: var(--goal-acc);
}

.goal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.goal-tag {
  font-size: 11.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--goal-acc);
}

.goal-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.goal-pct {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  font-size: 14px;
}

.goal-title {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
}

.rail {
  height: 10px;
  border-radius: 999px;
  background: var(--line);
  overflow: hidden;
}

.rail-fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--goal-acc);
  transition: width 0.6s var(--ease);
}

.goal-foot {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 13px;
}

.sub {
  color: var(--ink-3);
}

.goal-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--ink-2);
  min-width: 0;
}

.field :deep(.p-inputnumber),
.field :deep(.p-inputnumber-input),
.field :deep(.p-select) {
  width: 100%;
  min-width: 0;
}

.field-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 6px;
}

@media (max-width: 900px) {
  .goals-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
