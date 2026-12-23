import { defineStore } from 'pinia'
import { ref } from 'vue'
import { extractApiErrorMessage } from '@lib/api-error'
import * as digestService from '@services/digest.service'
import type { DigestWeekRef, WeeklyDigest } from '@/types/digest/digest'

export const useDigestStore = defineStore('digest', () => {
  const active = ref<WeeklyDigest | null>(null)
  const weeks = ref<DigestWeekRef[]>([])
  const selectedWeek = ref<string | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let loadSeq = 0

  async function loadIndex(): Promise<void> {
    const seq = ++loadSeq
    loading.value = true
    error.value = null
    try {
      const result = await digestService.getDigestIndex()
      if (seq !== loadSeq) return
      active.value = result.active
      weeks.value = result.weeks
      selectedWeek.value = result.active.week_start
    } catch (err) {
      if (seq !== loadSeq) return
      error.value = extractApiErrorMessage(err, 'Could not load weekly recap.')
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function loadWeek(weekStart: string): Promise<void> {
    const seq = ++loadSeq
    selectedWeek.value = weekStart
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

  return {
    active,
    weeks,
    selectedWeek,
    loading,
    error,
    loadIndex,
    loadWeek,
  }
})
