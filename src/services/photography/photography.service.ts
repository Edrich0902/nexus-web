import http from '@lib/http'

export interface PhotoEditParams {
  exposure: number // -50..50
  contrast: number // -50..50
  highlights: number // -50..50
  shadows: number // -50..50
  saturation: number // -50..50
  temperature: number // -50..50
  vignette: number // 0..50
  aspect?: 'original' | '4:5' | '1:1' | '16:9' | '3:2'
}

export const DEFAULT_EDIT_PARAMS: PhotoEditParams = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  saturation: 0,
  temperature: 0,
  vignette: 0,
  aspect: 'original',
}

export interface RecommendedSettings {
  aperture?: string
  shutter_speed?: string
  iso?: string
  focal_length?: string
  mode?: string
  white_balance?: string
  metering?: string
  why?: string
}

export interface SkillScores {
  composition?: number
  lighting?: number
  color?: number
  exposure?: number
  focus?: number
}

export interface ReshootDrill {
  title: string
  instructions: string
  target_setting: string
  goal: string
}

export interface PhotoAiFeedback {
  score: number
  summary: string
  strengths: string[]
  improvements: string[]
  composition: string
  lighting: string
  color: string
  settings_advice: string
  recommended_settings?: RecommendedSettings
  skill_scores?: SkillScores
  reshoot_drill?: ReshootDrill
  suggested_edits: Partial<PhotoEditParams>
  model_id?: string
}

export interface PhotoSummary {
  id: number
  title: string | null
  thumb_url: string | null
  url: string
  score?: number | null
  date?: string | null
  ai_feedback?: PhotoAiFeedback | null
  created_at?: string
}

export interface PhotoChallenge {
  id: number
  title: string
  prompt: string
  focus_area: string
  target_settings: { aperture?: string; shutter_speed?: string; iso?: string } | null
  status: 'active' | 'completed' | 'skipped' | 'expired'
  photo_id: number | null
  feedback: string | null
  goal_met: boolean | null
  starts_at: string
  ends_at: string
  completed_at: string | null
  photo?: PhotoSummary | null
}

export interface PhotoAchievement {
  key: string
  category: string
  title: string
  description: string
  target: number
  progress: number
  unlocked: boolean
  unlocked_at?: string | null
  tier: 'bronze' | 'silver' | 'gold' | 'platinum'
  icon?: string
}

export interface GearInsightRow {
  label: string
  count: number
  avg_score: number
}

export interface PhotoCollection {
  id: number
  name: string
  description: string | null
  photos_count?: number
}

export interface PhotoRecord {
  id: number
  user_id: number
  parent_photo_id?: number | null
  cloudinary_public_id: string
  url: string
  thumb_url: string | null
  width: number | null
  height: number | null
  title: string | null
  caption: string | null
  taken_at: string | null
  camera_make: string | null
  camera_model: string | null
  lens: string | null
  focal_length: string | null
  aperture: string | null
  shutter_speed: string | null
  iso: number | null
  edit_params: Partial<PhotoEditParams> | null
  ai_feedback: PhotoAiFeedback | null
  ai_analyzed_at: string | null
  is_featured: boolean
  created_at: string
  collections?: PhotoCollection[]
  parent_photo?: PhotoSummary | null
  retries?: PhotoSummary[]
}

export interface PhotoPreset {
  id: number
  name: string
  params: Partial<PhotoEditParams>
}

export interface PhotoStats {
  total: number
  featured: number
  analyzed: number
  avg_score: number | null
  score_history: Array<{ id: number; title: string; score: number; date: string | null }>
  top_improvements: Array<{ tip: string; count: number }>
  skill_breakdown?: Array<{ key: string; label: string; avg: number | null; count: number }>
  gear_insights?: {
    by_lens: GearInsightRow[]
    by_focal_length: GearInsightRow[]
    by_aperture: GearInsightRow[]
    by_iso: GearInsightRow[]
  }
  growth_compare?: {
    earliest: PhotoSummary | null
    best: PhotoSummary | null
    latest: PhotoSummary | null
    delta: number | null
  }
  active_challenge?: PhotoChallenge | null
  completed_challenges_count?: number
  retry_pairs_count?: number
  achievements?: PhotoAchievement[]
  unlocked_count?: number
  total_count?: number
  spotlight: Array<{
    id: number
    title: string | null
    thumb_url: string | null
    url: string
    aperture: string | null
    shutter_speed: string | null
    iso: number | null
    focal_length: string | null
    ai_feedback: PhotoAiFeedback | null
    is_featured: boolean
  }>
}

export interface PhotoListResponse {
  data: PhotoRecord[]
  meta: {
    current_page: number
    last_page: number
    total: number
    cameras: string[]
    lenses?: string[]
    apertures?: string[]
  }
}

export async function fetchPhotos(params: {
  page?: number
  collection_id?: number
  camera?: string
  lens?: string
  aperture?: string
  min_score?: number
  featured?: boolean
  sort?: 'newest' | 'oldest' | 'taken'
} = {}): Promise<PhotoListResponse> {
  const { data } = await http.get<PhotoListResponse>('/api/v1/photos', { params })
  return data
}

export async function fetchPhoto(id: number): Promise<PhotoRecord> {
  const { data } = await http.get<{ data: PhotoRecord }>(`/api/v1/photos/${id}`)
  return data.data
}

export async function uploadPhoto(formData: FormData): Promise<PhotoRecord> {
  const { data } = await http.post<{ data: PhotoRecord }>('/api/v1/photos', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data.data
}

export async function updatePhoto(
  id: number,
  payload: Partial<{
    title: string | null
    caption: string | null
    is_featured: boolean
    edit_params: PhotoEditParams | null
    collection_ids: number[]
  }>,
): Promise<PhotoRecord> {
  const { data } = await http.patch<{ data: PhotoRecord }>(`/api/v1/photos/${id}`, payload)
  return data.data
}

export async function deletePhoto(id: number): Promise<void> {
  await http.delete(`/api/v1/photos/${id}`)
}

export async function analyzePhoto(id: number, notes?: string): Promise<PhotoRecord> {
  const { data } = await http.post<{ data: PhotoRecord }>(`/api/v1/photos/${id}/analyze`, { notes })
  return data.data
}

export async function fetchPhotoCollections(): Promise<PhotoCollection[]> {
  const { data } = await http.get<{ data: PhotoCollection[] }>('/api/v1/photos/collections')
  return data.data
}

export async function createPhotoCollection(name: string, description?: string): Promise<PhotoCollection> {
  const { data } = await http.post<{ data: PhotoCollection }>('/api/v1/photos/collections', { name, description })
  return data.data
}

export async function deletePhotoCollection(id: number): Promise<void> {
  await http.delete(`/api/v1/photos/collections/${id}`)
}

export async function fetchPhotoPresets(): Promise<PhotoPreset[]> {
  const { data } = await http.get<{ data: PhotoPreset[] }>('/api/v1/photos/presets')
  return data.data
}

export async function createPhotoPreset(name: string, params: PhotoEditParams): Promise<PhotoPreset> {
  const { data } = await http.post<{ data: PhotoPreset }>('/api/v1/photos/presets', { name, params })
  return data.data
}

export async function deletePhotoPreset(id: number): Promise<void> {
  await http.delete(`/api/v1/photos/presets/${id}`)
}

export async function fetchPhotoStats(): Promise<PhotoStats> {
  const { data } = await http.get<{ data: PhotoStats }>('/api/v1/photos/stats')
  return data.data
}

export async function generatePhotoChallenge(): Promise<PhotoChallenge> {
  const { data } = await http.post<{ data: PhotoChallenge }>('/api/v1/photos/challenges/generate')
  return data.data
}

export async function skipPhotoChallenge(id: number): Promise<PhotoChallenge> {
  const { data } = await http.post<{ data: PhotoChallenge }>(`/api/v1/photos/challenges/${id}/skip`)
  return data.data
}

export async function submitPhotoChallenge(challengeId: number, photoId: number): Promise<PhotoChallenge> {
  const { data } = await http.post<{ data: PhotoChallenge }>(`/api/v1/photos/challenges/${challengeId}/submit`, {
    photo_id: photoId,
  })
  return data.data
}

export async function fetchChallengeHistory(): Promise<PhotoChallenge[]> {
  const { data } = await http.get<{ data: PhotoChallenge[] }>('/api/v1/photos/challenges/history')
  return data.data
}

/** CSS filter string matching the canvas export formula for live preview. */
export function buildCssFilter(e: PhotoEditParams): string {
  const brightness = 1 + e.exposure / 100 + (e.highlights * 0.25 + e.shadows * 0.25) / 100
  const contrast = 1 + e.contrast / 100 + (e.highlights * -0.15 + e.shadows * -0.1) / 100
  const saturate = Math.max(0, 1 + e.saturation / 100)
  const sepia = e.temperature > 0 ? Math.min(0.45, e.temperature / 140) : 0
  const hueRotate = e.temperature < 0 ? e.temperature * 0.35 : 0
  return `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)}) sepia(${sepia.toFixed(3)}) hue-rotate(${hueRotate.toFixed(1)}deg)`
}
