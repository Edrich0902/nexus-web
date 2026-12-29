import http from '@lib/http'
import type {
  EventDetailPayload,
  LeagueDetailPayload,
  SportsSearchPayload,
  TeamDetailPayload,
} from '@/types/sports/hubs'

export async function fetchEventDetail(id: number): Promise<EventDetailPayload> {
  const { data } = await http.get<{ data: EventDetailPayload }>(`/api/v1/sports/events/${id}/detail`)
  return data.data
}

export async function fetchLeagueDetail(id: number): Promise<LeagueDetailPayload> {
  const { data } = await http.get<{ data: LeagueDetailPayload }>(`/api/v1/sports/leagues/${id}`)
  return data.data
}

export async function fetchTeamDetail(slug: string, sport?: string): Promise<TeamDetailPayload> {
  const { data } = await http.get<{ data: TeamDetailPayload }>(
    `/api/v1/sports/teams/${encodeURIComponent(slug)}`,
    sport ? { params: { sport } } : undefined,
  )
  return data.data
}

export async function searchSports(q: string): Promise<SportsSearchPayload> {
  const { data } = await http.get<{ data: SportsSearchPayload }>('/api/v1/sports/search', { params: { q } })
  return data.data
}
