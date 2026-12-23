import http from '@lib/http'
import type { DigestPeriodsIndex, WeeklyDigest, WeeklyDigestIndex } from '@/types/digest/digest'

const BASE = '/api/v1/digest'

export async function getDigestIndex(): Promise<WeeklyDigestIndex> {
  const { data } = await http.get<WeeklyDigestIndex>(BASE)
  return data
}

export async function getDigestForWeek(weekStart: string): Promise<WeeklyDigest> {
  const { data } = await http.get<WeeklyDigest>(`${BASE}/${weekStart}`)
  return data
}

export async function getDigestPeriods(): Promise<DigestPeriodsIndex> {
  const { data } = await http.get<DigestPeriodsIndex>(`${BASE}/periods`)
  return data
}

export async function getDigestForPeriod(type: 'month' | 'year', key: string): Promise<WeeklyDigest> {
  const { data } = await http.get<WeeklyDigest>(`${BASE}/period/${type}/${key}`)
  return data
}
