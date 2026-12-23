import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import { extractApiErrorMessage } from '@lib/api-error'
import * as goalsService from '@services/goals.service'
import type { CreateGoalPayload, PersonalGoal } from '@/types/goals/goals'

export const useGoalsStore = defineStore('goals', () => {
  const toast = useToast()
  const goals = ref<PersonalGoal[]>([])
  const streakDays = ref(0)
  const loading = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)

  let loadSeq = 0

  async function loadGoals(): Promise<void> {
    const seq = ++loadSeq
    loading.value = true
    error.value = null
    try {
      const payload = await goalsService.getGoals()
      if (seq !== loadSeq) return
      goals.value = payload.goals
      streakDays.value = payload.listening_streak_days
    } catch (err) {
      if (seq !== loadSeq) return
      error.value = extractApiErrorMessage(err, 'Could not load goals.')
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function create(payload: CreateGoalPayload): Promise<boolean> {
    saving.value = true
    try {
      const created = await goalsService.createGoal(payload)
      goals.value = [created, ...goals.value]
      toast.add({ severity: 'success', summary: 'Goals', detail: 'Goal added.', life: 2500 })
      return true
    } catch (err) {
      toast.add({
        severity: 'error',
        summary: 'Goals',
        detail: extractApiErrorMessage(err, 'Could not create goal.'),
        life: 4000,
      })
      return false
    } finally {
      saving.value = false
    }
  }

  async function remove(id: number): Promise<boolean> {
    saving.value = true
    try {
      await goalsService.deleteGoal(id)
      goals.value = goals.value.filter((g) => g.id !== id)
      toast.add({ severity: 'success', summary: 'Goals', detail: 'Goal removed.', life: 2500 })
      return true
    } catch (err) {
      toast.add({
        severity: 'error',
        summary: 'Goals',
        detail: extractApiErrorMessage(err, 'Could not remove goal.'),
        life: 4000,
      })
      return false
    } finally {
      saving.value = false
    }
  }

  return {
    goals,
    streakDays,
    loading,
    saving,
    error,
    loadGoals,
    create,
    remove,
  }
})
