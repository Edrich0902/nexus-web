export interface MatchdayEvent {
  id: number
  sportsdb_id: number
  sports_league_id?: number | null
  sport_slug: string
  name: string
  league_name: string | null
  event_date: string | null
  starts_at: string | null
  status: string | null
  is_live: boolean
  live_clock: string | null
  home_team: string | null
  away_team: string | null
  home_badge_url: string | null
  away_badge_url: string | null
  league_badge_url: string | null
  home_score: number | null
  away_score: number | null
  venue: string | null
  country: string | null
}

export interface MatchdayOverview {
  live: MatchdayEvent[]
  upcoming: MatchdayEvent[]
}

export interface MatchdayStat {
  label: string
  home: number | null
  away: number | null
  display_home: string
  display_away: string
}

export interface MatchdayTimelineEvent {
  time: string
  side: 'home' | 'away' | 'neutral'
  kind: string
  text: string
}

export interface MatchdayPlayer {
  name: string
  jersey: string
  position: string
  starter: boolean
}

export interface MatchdayLineups {
  home: MatchdayPlayer[]
  away: MatchdayPlayer[]
}

export interface MatchdayTableRow {
  rank: number
  old_rank: number
  rank_delta: number
  team: string
  badge_url: string | null
  played: number
  won: number
  drawn: number
  lost: number
  gd: number
  points: number
  is_live: boolean
  is_focused: boolean
  live_score: string | null
  live_clock: string | null
}

export interface MatchdayLiveTable {
  season: string | null
  league_name: string | null
  rows: MatchdayTableRow[]
}

export interface MatchdayEventStats {
  available: boolean
  clock: string | null
  note: string | null
  venue: string | null
  referee: string | null
  attendance: number | null
  stats: MatchdayStat[]
  timeline: MatchdayTimelineEvent[]
  lineups?: MatchdayLineups
  table?: MatchdayLiveTable | null
}
