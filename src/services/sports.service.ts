import http from '@lib/http'
import type {
  SportsHomeSnapshot,
  SportsOverview,
  SportsStatus,
  SportsSyncResponse,
} from '@/types/sports/sports'

const BASE = '/api/v1/sports'

export async function getStatus(): Promise<SportsStatus> {
  const { data } = await http.get<SportsStatus>(`${BASE}/status`)
  return data
}

export async function sync(type = 'all'): Promise<SportsSyncResponse> {
  const { data } = await http.post<SportsSyncResponse>(`${BASE}/sync`, { type })
  return data
}

export async function getHome(): Promise<SportsHomeSnapshot> {
  const { data } = await http.get<SportsHomeSnapshot>(`${BASE}/home`)
  return data
}

export interface SportsFavorite {
  id: number
  kind: 'team' | 'league'
  sport_slug: string
  name: string
  badge_url: string | null
}

export async function getFavorites(sport?: string): Promise<SportsFavorite[]> {
  const { data } = await http.get<{ data: SportsFavorite[] }>(`${BASE}/favorites`, {
    params: sport ? { sport } : undefined,
  })
  return data.data ?? []
}

export async function addFavorite(payload: Omit<SportsFavorite, 'id'>): Promise<SportsFavorite> {
  const { data } = await http.post<{ data: SportsFavorite }>(`${BASE}/favorites`, payload)
  return data.data
}

export async function removeFavorite(id: number): Promise<void> {
  await http.delete(`${BASE}/favorites/${id}`)
}

export async function getSportOverview(sport: string): Promise<SportsOverview> {
  const { data } = await http.get<SportsOverview>(`${BASE}/${sport}`)
  return data
}
