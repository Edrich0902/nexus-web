import type { MatchdayEvent, MatchdayEventStats, MatchdayLiveTable, MatchdayTableRow } from './matchday'

export interface HubEvent extends MatchdayEvent {
  sports_league_id: number | null
  result_text?: string | null
}

export interface TeamFormItem {
  event_id: number
  result: 'W' | 'D' | 'L'
  score: string
  opponent: string | null
  date: string | null
}

export interface GolfLeaderboardRow {
  rank: number
  name: string
  score: string
  country: string | null
  rounds: string[]
}

export interface TennisSetRow {
  player: string
  winner: boolean
  sets: string[]
}

export interface H2HSummary {
  played: number
  home_wins: number
  draws: number
  away_wins: number
  avg_goals: number
}

export interface TeamSplitRecord {
  played: number
  wins: number
  draws: number
  losses: number
}

export interface TeamSplits extends TeamSplitRecord {
  gf: number
  ga: number
  avg_gf: number
  avg_ga: number
  clean_sheets: number
  streak: string | null
  home: TeamSplitRecord
  away: TeamSplitRecord
}

export interface SportsNewsItem {
  headline: string
  description: string | null
  url: string | null
  image_url: string | null
  published_at: string | null
  source: string
}

export interface EventDetailPayload {
  event: HubEvent
  mode: 'match' | 'tournament'
  live: MatchdayEventStats
  h2h: HubEvent[]
  h2h_summary?: H2HSummary | null
  form: {
    home: TeamFormItem[]
    away: TeamFormItem[]
  }
  splits?: {
    home: TeamSplits | null
    away: TeamSplits | null
  }
  standings: MatchdayLiveTable | null
  leaderboard: GolfLeaderboardRow[]
  sets: TennisSetRow[]
}

export interface LeagueDetailPayload {
  league: {
    id: number
    sportsdb_id: number | null
    sport_slug: string
    name: string
    badge_url: string | null
    country: string | null
    season: string | null
    description: string | null
  }
  standings: MatchdayTableRow[]
  upcoming: HubEvent[]
  results: HubEvent[]
}

export interface TeamStandingItem {
  league_id: number
  league_name: string | null
  league_badge_url: string | null
  season: string | null
  rank: number
  played: number
  won: number
  drawn: number
  lost: number
  gd: number
  points: number
}

export interface TeamRosterPlayer {
  id: number | null
  name: string
  position: string
  jersey: string
  nationality: string
  thumb_url: string | null
}

export interface PlayerStatCategory {
  title: string
  labels: string[]
  rows: Array<{ season: string; stats: string[] }>
  totals: string[]
}

export interface PlayerVitals {
  number?: string | null
  position?: string | null
  height?: string | null
  weight?: string | null
  foot?: string | null
  value?: string | null
  national_team?: string | null
}

export interface TeamDetailPayload {
  profile: {
    kind: 'team' | 'player'
    sportsdb_team_id: number | null
    espn_id?: string | null
    name: string
    badge_url: string | null
    banner_url: string | null
    jersey_url: string | null
    sport_slug: string | null
    league_name: string | null
    league_id: number | null
    stadium: string | null
    formed_year: string | number | null
    country: string | null
    description: string | null
    website: string | null
    vitals?: PlayerVitals
  }
  standings: TeamStandingItem[]
  form: TeamFormItem[]
  season_splits?: TeamSplits | null
  news?: SportsNewsItem[]
  upcoming: HubEvent[]
  results: HubEvent[]
  roster: TeamRosterPlayer[]
  player_stats?: PlayerStatCategory[]
}

export interface SportsSearchPayload {
  leagues: Array<{ id: number; name: string; sport_slug: string; badge_url: string | null }>
  teams: Array<{ name: string; badge_url: string | null; sport_slug: string; league_name: string | null }>
  events: HubEvent[]
}
