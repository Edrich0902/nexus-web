import http from '@lib/http'
import type { CreateGoalPayload, GoalsPayload, PersonalGoal } from '@/types/goals/goals'

const BASE = '/api/v1/goals'

export async function getGoals(): Promise<GoalsPayload> {
  const { data } = await http.get<GoalsPayload>(BASE)
  return data
}

export async function createGoal(payload: CreateGoalPayload): Promise<PersonalGoal> {
  const { data } = await http.post<PersonalGoal>(BASE, payload)
  return data
}

export async function updateGoal(
  id: number,
  payload: Partial<Pick<PersonalGoal, 'title' | 'target' | 'is_active'>>,
): Promise<PersonalGoal> {
  const { data } = await http.patch<PersonalGoal>(`${BASE}/${id}`, payload)
  return data
}

export async function deleteGoal(id: number): Promise<void> {
  await http.delete(`${BASE}/${id}`)
}
