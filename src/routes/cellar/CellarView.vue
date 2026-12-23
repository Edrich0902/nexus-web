<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import IndexTemplate from '@design/templates/IndexTemplate.vue'
import type { ViewState } from '@design/templates/types'
import NxStage from '@design/components/NxStage.vue'
import NxSearchField from '@design/components/NxSearchField.vue'
import NxEmptyState from '@design/components/NxEmptyState.vue'
import NxIcon from '@design/components/NxIcon.vue'
import NexusQuotaBadge from '@components/nexus-quota-badge/NexusQuotaBadge.vue'
import NexusRatingInput from '@components/nexus-rating-input/NexusRatingInput.vue'
import { useCellarStore } from '@stores/food-drink/cellar.store'
import { useAnalysisStore } from '@stores/analysis/analysis.store'
import CollectionFields from '@routes/collections/CollectionFields.vue'
import { drinkFields } from '@routes/collections/collectionFields'
import CollectionPrints from '@routes/collections/CollectionPrints.vue'
import { winePrint } from '@routes/collections/prints'

const cellar = useCellarStore()
const analysis = useAnalysisStore()
const router = useRouter()

const query = ref('')
const searched = ref('')
const windowFilter = ref('')
const sortBy = ref('')

type WindowStatus = 'hold' | 'approaching' | 'peak' | 'soon' | 'past' | 'unknown'

function getDrinkingWindow(w: (typeof cellar.wines)[number]) {
  const dw = w.ai_analysis?.narrative?.drinking_window
  if (!dw) return null
  const { start_year: start, peak_year: peak, end_year: end } = dw
  if (start == null && peak == null && end == null) return null
  const s = start ?? (peak != null ? peak - 2 : end! - 4)
  const e = end ?? (peak != null ? peak + 3 : s + 5)
  const p = peak ?? Math.round((s + e) / 2)
  const now = new Date().getFullYear()
  const status: WindowStatus =
    now < s
      ? 'hold'
      : now > e
        ? 'past'
        : Math.abs(now - p) <= 1
          ? 'peak'
          : now < p
            ? 'approaching'
            : 'soon'
  return { s, p, e, status }
}

const filteredWines = computed(() => {
  let list = [...cellar.wines]
  if (windowFilter.value) {
    list = list.filter((w) => {
      const info = getDrinkingWindow(w)
      return (info?.status ?? 'unknown') === windowFilter.value
    })
  }
  if (sortBy.value === 'peak_asc') {
    list.sort((a, b) => (getDrinkingWindow(a)?.p ?? 9999) - (getDrinkingWindow(b)?.p ?? 9999))
  } else if (sortBy.value === 'end_asc') {
    list.sort((a, b) => (getDrinkingWindow(a)?.e ?? 9999) - (getDrinkingWindow(b)?.e ?? 9999))
  }
  return list
})

onMounted(() => {
  void cellar.loadWines({ per_page: 200 })
  void analysis.loadQuota()
})

async function search(q: string): Promise<void> {
  searched.value = q
  await cellar.loadWines({ q: q || undefined, per_page: 200 })
}

const state = computed<ViewState>(() => {
  if (cellar.winesLoading && !cellar.wines.length) return 'loading'
  return cellar.wines.length ? 'ready' : 'empty'
})

const fields = computed(() =>
  drinkFields({
    items: cellar.wines,
    total: cellar.winesTotal,
    countLabel: 'Bottles',
    noun: 'wine',
    to: (w) => ({ name: 'cellar-wine', params: { wineId: w.id } }),
  }),
)

const showCreate = ref(false)
const form = reactive({
  name: '',
  producer_name: '',
  vintage: null as number | null,
  wine_type: '',
  region_name: '',
  country: '',
  rating: null as number | null,
  notes: '',
})

function openCreate(): void {
  Object.assign(form, {
    name: '',
    producer_name: '',
    vintage: null,
    wine_type: '',
    region_name: '',
    country: '',
    rating: null,
    notes: '',
  })
  showCreate.value = true
}

async function submitCreate(): Promise<void> {
  if (!form.name.trim()) return
  const created = await cellar.createWine({
    name: form.name.trim(),
    producer_name: form.producer_name || null,
    vintage: form.vintage,
    wine_type: form.wine_type || null,
    region_name: form.region_name || null,
    country: form.country || null,
    rating: form.rating,
    notes: form.notes || null,
  })
  if (created) {
    showCreate.value = false
    await router.push({ name: 'cellar-wine', params: { wineId: created.id } })
  }
}

const prints = computed(() => filteredWines.value.map(winePrint))
</script>

<template>
  <IndexTemplate :state="searched && state === 'empty' ? 'ready' : state">
    <template #stage>
      <NxStage
        size="compact"
        eyebrow="Cellar"
        title="Wine"
        accent="journal"
        lede="Every bottle you open — label photos, tastings and AI notes on structure and pairings."
      >
        <template #actions>
          <Button rounded severity="contrast" label="Add wine" @click="openCreate">
            <template #icon="{ class: iconClass }">
              <NxIcon name="plus" :size="16" :class="iconClass" />
            </template>
          </Button>
        </template>
      </NxStage>
    </template>

    <template v-if="cellar.wines.length || state === 'loading'" #fields>
      <CollectionFields section="cellar" :fields="fields" />
    </template>

    <template #toolbar>
      <NxSearchField
        v-model="query"
        placeholder="Search wines, producers, regions…"
        :debounce="350"
        @search="search"
      />
      <select v-model="windowFilter" class="filter-select" aria-label="Filter by drinking window">
        <option value="">All windows</option>
        <option value="peak">At peak</option>
        <option value="soon">Drink soon</option>
        <option value="approaching">Approaching peak</option>
        <option value="hold">Hold</option>
        <option value="past">Past peak</option>
        <option value="unknown">No window</option>
      </select>
      <select v-model="sortBy" class="filter-select" aria-label="Sort wines">
        <option value="">Default order</option>
        <option value="peak_asc">Peak year ↑</option>
        <option value="end_asc">End year ↑</option>
      </select>
      <button
        v-if="windowFilter || sortBy"
        type="button"
        class="filter-clear"
        @click="windowFilter = ''; sortBy = ''"
      >
        Clear
      </button>
      <span class="grow" />
      <NexusQuotaBadge :quota="analysis.quota" />
    </template>

    <template #empty>
      <NxEmptyState
        title="Your cellar is empty"
        body="Add the bottle you are drinking tonight. A label photo lets AI write the tasting notes for you."
        icon="wine"
      >
        <Button rounded label="Add your first wine" @click="openCreate" />
      </NxEmptyState>
    </template>

    <NxEmptyState
      v-if="!filteredWines.length"
      :title="windowFilter ? 'No wines match that window' : `Nothing matches “${searched}”`"
      body="Try a different window, producer, region or part of the name."
      icon="search"
    />
    <CollectionPrints v-else :prints="prints" :class="{ dim: cellar.winesLoading }" />
  </IndexTemplate>

  <Dialog v-model:visible="showCreate" modal header="Add a wine" style="width: min(500px, 94vw)">
    <form class="nx-form" @submit.prevent="submitCreate">
      <label class="f">
        <span>Name</span>
        <InputText v-model="form.name" autofocus placeholder="Winemakers Selection Cape Blend" />
      </label>
      <label class="f">
        <span>Producer</span>
        <InputText v-model="form.producer_name" />
      </label>
      <div class="row">
        <label class="f">
          <span>Vintage</span>
          <InputNumber v-model="form.vintage" :use-grouping="false" :min="1800" :max="2100" />
        </label>
        <label class="f">
          <span>Style</span>
          <InputText v-model="form.wine_type" placeholder="Red, white, rosé…" />
        </label>
      </div>
      <div class="row">
        <label class="f">
          <span>Region</span>
          <InputText v-model="form.region_name" />
        </label>
        <label class="f">
          <span>Country</span>
          <InputText v-model="form.country" />
        </label>
      </div>
      <div class="f">
        <span>Rating</span>
        <NexusRatingInput v-model="form.rating" />
      </div>
      <label class="f">
        <span>Notes</span>
        <Textarea v-model="form.notes" rows="3" auto-resize />
      </label>
    </form>
    <template #footer>
      <Button label="Cancel" text severity="secondary" @click="showCreate = false" />
      <Button
        label="Save wine"
        rounded
        :loading="cellar.saving"
        :disabled="!form.name.trim()"
        @click="submitCreate"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.grow {
  flex: 1;
}

.filter-select {
  appearance: none;
  -webkit-appearance: none;
  height: 36px;
  padding: 0 34px 0 14px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background-color: var(--tint);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%239aa6a0' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  background-size: 12px 12px;
  color: var(--ink);
  font-size: 13px;
  cursor: pointer;
}

.filter-select:focus-visible {
  outline: 2px solid var(--acc);
  outline-offset: 2px;
}

.filter-clear {
  height: 36px;
  padding: 0 10px;
  border: 0;
  background: transparent;
  color: var(--acc);
  font-size: 12.5px;
  cursor: pointer;
}

.dim {
  opacity: 0.55;
  transition: opacity 0.2s;
}
</style>
