export type DigestWeekRef = {
  week_start: string
  week_end: string
  label: string
}

export type DigestPeriodRef = {
  key: string
  label: string
}

export type DigestListeningDay = {
  date: string
  label: string
  day_name: string
  minutes: number
  plays: number
}

export type DigestTopTrack = {
  name: string
  artist: string
  album_image_url?: string | null
  plays: number
}

export type DigestTopArtist = {
  spotify_id?: string | null
  name: string
  image_url?: string | null
  plays: number
  minutes: number
}

export type DigestSportHighlight = {
  id: number
  sport_slug: string
  league_name: string
  home_team: string
  away_team: string
  home_badge_url?: string | null
  away_badge_url?: string | null
  league_badge_url?: string | null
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
  image_url?: string | null
}

export type DigestLibraryItem = {
  title: string
  status: string
  rating: number | null
  image_url?: string | null
}

export type DigestRepoItem = {
  full_name: string
  language: string | null
}

export type DigestAudioVibe = {
  energy: number
  valence: number
  danceability: number
  acousticness: number
  tempo: number | null
}

export type DigestArchetype = {
  name: string
  tagline: string
}

export type DigestInsights = {
  listening: {
    nonstop_days: number
    longest_streak_days: number
    binge_day: { date: string; plays: number } | null
    most_replayed_in_day: { track: string; date: string; plays: number } | null
  }
  sports: {
    total_points: number
    highest_scoring: { match: string; score: string; total: number; league: string } | null
    closest_match: { match: string; score: string; margin: number; league: string } | null
  }
  f1: {
    sessions_synced: number
    laps_synced: number
  }
  github: {
    contributions: number
    busiest_day: { date: string; count: number } | null
    merged_pr_count: number
    open_pr_count: number
    longest_streak: number
    top_languages: { language: string; count: number }[]
  }
  life: {
    activity_events: number
    total_cellar: number
    total_books: number
  }
}

export type WeeklyDigestSummary = {
  listening: {
    minutes: number
    plays: number
    prior_minutes: number
    delta_percent: number | null
    peak_day: { day_name: string; minutes: number } | null
    peak_hour?: number | null
    hours?: number[]
    unique_tracks?: number
    unique_artists?: number
    repeat_rate?: number
    night_share?: number
    loyalty_percent?: number
    top_genre?: string | null
    vibe?: DigestAudioVibe | null
    archetype?: DigestArchetype | null
    days: DigestListeningDay[]
    top_track: DigestTopTrack | null
    top_artist: DigestTopArtist | null
    top_tracks?: DigestTopTrack[]
    top_artists?: DigestTopArtist[]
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
  insights?: DigestInsights
}

export type WeeklyDigest = {
  week_start?: string
  week_end?: string
  iso_week?: number
  period_type?: 'month' | 'year'
  period_key?: string
  label: string
  headline: string
  summary: WeeklyDigestSummary
  generated_at: string | null
}

export type WeeklyDigestIndex = {
  active: WeeklyDigest
  weeks: DigestWeekRef[]
}

export type DigestPeriodsIndex = {
  months: DigestPeriodRef[]
  years: DigestPeriodRef[]
}
