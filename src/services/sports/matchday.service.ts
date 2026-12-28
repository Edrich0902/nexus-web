import http from '@lib/http'
import type { MatchdayEventStats, MatchdayOverview } from '@/types/sports/matchday'

const BASE = '/api/v1/sports/matchday'

export const fetchMatchdayOverview = async (): Promise<MatchdayOverview> => {
  const { data } = await http.get<MatchdayOverview>(BASE)
  return data
}

export const fetchMatchdayEventStats = async (id: number): Promise<MatchdayEventStats> => {
  const { data } = await http.get<MatchdayEventStats>(`${BASE}/${id}/stats`)
  return data
}
