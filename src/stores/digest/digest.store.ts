import { defineStore } from 'pinia'
import { ref } from 'vue'
import { extractApiErrorMessage } from '@lib/api-error'
import * as digestService from '@services/digest.service'
import type { DigestPeriodRef, DigestWeekRef, WeeklyDigest } from '@/types/digest/digest'

export type DigestMode = 'week' | 'month' | 'year'

export const useDigestStore = defineStore('digest', () => {
  const mode = ref<DigestMode>('week')
  const active = ref<WeeklyDigest | null>(null)
  const weeks = ref<DigestWeekRef[]>([])
  const months = ref<DigestPeriodRef[]>([])
  const years = ref<DigestPeriodRef[]>([])
  const selectedKey = ref<string | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let loadSeq = 0

  async function loadIndex(): Promise<void> {
    const seq = ++loadSeq
    loading.value = true
    error.value = null
    try {
      const [indexRes, periodsRes] = await Promise.all([
        digestService.getDigestIndex(),
        digestService.getDigestPeriods(),
      ])
      if (seq !== loadSeq) return
      mode.value = 'week'
      active.value = indexRes.active
      weeks.value = indexRes.weeks
      months.value = periodsRes.months
      years.value = periodsRes.years
      selectedKey.value = indexRes.active.week_start ?? null
    } catch (err) {
      if (seq !== loadSeq) return
      error.value = extractApiErrorMessage(err, 'Could not load recap.')
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function loadWeek(weekStart: string): Promise<void> {
    const seq = ++loadSeq
    mode.value = 'week'
    selectedKey.value = weekStart
    loading.value = true
    error.value = null
    try {
      const result = await digestService.getDigestForWeek(weekStart)
      if (seq !== loadSeq) return
      active.value = result
    } catch (err) {
      if (seq !== loadSeq) return
      error.value = extractApiErrorMessage(err, 'Could not load that week.')
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function loadPeriod(type: 'month' | 'year', key: string): Promise<void> {
    const seq = ++loadSeq
    mode.value = type
    selectedKey.value = key
    loading.value = true
    error.value = null
    try {
      const result = await digestService.getDigestForPeriod(type, key)
      if (seq !== loadSeq) return
      active.value = result
    } catch (err) {
      if (seq !== loadSeq) return
      error.value = extractApiErrorMessage(err, `Could not load that ${type}.`)
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function switchMode(nextMode: DigestMode): Promise<void> {
    if (nextMode === 'week') {
      const first = weeks.value[0]?.week_start
      if (first) await loadWeek(first)
      else await loadIndex()
      return
    }
    const list = nextMode === 'month' ? months.value : years.value
    const first = list[0]?.key
    if (first) await loadPeriod(nextMode, first)
  }

  return {
    mode,
    active,
    weeks,
    months,
    years,
    selectedKey,
    loading,
    error,
    loadIndex,
    loadWeek,
    loadPeriod,
    switchMode,
  }
})
