export type DigestWeekRef = {
  week_start: string
  week_end: string
  label: string
}

export type DigestListeningDay = {
  date: string
  label: string
  day_name: string
  minutes: number
  plays: number
}

export type DigestSportHighlight = {
  id: number
  sport_slug: string
  league_name: string
  home_team: string
  away_team: string
  home_score: number
  away_score: number
  event_date: string
  starred: boolean
}

export type DigestF1 = {
  meeting_name: string
  circuit_short_name: string
  country_name: string
  sessions_count: number
  replay_ready: boolean
}

export type DigestCellarItem = {
  tag: string
  name: string
  note: string
}

export type DigestLibraryItem = {
  title: string
  status: string
  rating: number | null
}

export type DigestRepoItem = {
  full_name: string
  language: string | null
}

export type WeeklyDigestSummary = {
  listening: {
    minutes: number
    plays: number
    prior_minutes: number
    delta_percent: number | null
    peak_day: { day_name: string; minutes: number } | null
    days: DigestListeningDay[]
    top_track: { name: string; artist: string; plays: number } | null
    top_artist: { name: string; plays: number; minutes: number } | null
  }
  sports: {
    count: number
    starred_count: number
    highlights: DigestSportHighlight[]
  }
  f1: DigestF1 | null
  cellar: {
    tastings_count: number
    meals_count: number
    items: DigestCellarItem[]
  }
  library: {
    count: number
    items: DigestLibraryItem[]
  }
  github: {
    active_repos: number
    repos: DigestRepoItem[]
  }
}

export type WeeklyDigest = {
  week_start: string
  week_end: string
  iso_week: number
  label: string
  headline: string
  summary: WeeklyDigestSummary
  generated_at: string | null
}

export type WeeklyDigestIndex = {
  active: WeeklyDigest
  weeks: DigestWeekRef[]
}
