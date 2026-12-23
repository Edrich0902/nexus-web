export type GoalMetric =
  | 'books_finished'
  | 'wines_tasted'
  | 'beers_logged'
  | 'spirits_logged'
  | 'recipes_cooked'
  | 'listening_hours'
  | 'active_repos'

export type GoalPeriod = 'month' | 'year'

export type PersonalGoal = {
  id: number
  title: string
  metric: GoalMetric
  period: GoalPeriod
  target: number
  current: number
  percent: number
  completed: boolean
  year: number
  month: number | null
  is_active: boolean
}

export type GoalsPayload = {
  goals: PersonalGoal[]
  listening_streak_days: number
}

export type CreateGoalPayload = {
  title: string
  metric: GoalMetric
  period: GoalPeriod
  target: number
  year: number
  month?: number | null
}
