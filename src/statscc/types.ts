/**
 * Types for the parts of the stats.cc Siege API this bot uses.
 * Field names mirror the API exactly; all slugs (ranks, maps, modes, ...)
 * are resolved through GET /v2/config.
 */

export type PlatformSlug = "pc" | "playstation" | "xbox";

export interface LocalizedString {
  [locale: string]: string;
}

export interface BanEntity {
  created_at: string;
  expired_at?: string | null;
  reason: string;
}

export interface ExternalBanEntity {
  created_at: string;
  provider: string;
  reason: string;
  source?: string | null;
}

export interface EntitlementEntity {
  entitlement: string;
  granted_at?: string | null;
  stage?: string | null;
}

export interface ProfileSummaryEntity {
  abandons: number;
  deaths: number;
  draws: number;
  kills: number;
  losses: number;
  matches: number;
  rank_points_delta: number;
  streak: number;
  wins: number;
}

export interface KillFeedEntity {
  killer_profile_id: string;
  victim_profile_id: string;
}

export interface MatchRoundPlayerSummaryEntity {
  profile_id: string;
  operator?: string | null;
  outcome: string;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  opening_kills: number;
  opening_deaths: number;
  clutch: number;
  trades: number;
  team_kills: number;
  team_deaths: number;
  suicides: number;
}

export interface MatchRoundEntity {
  index: number;
  end_reason: string;
  winner_team?: number | null;
  scores: number[];
  kill_feed: KillFeedEntity[];
  player_summaries: MatchRoundPlayerSummaryEntity[];
}

export interface MatchDetailsEntity extends BaseMatchEntity {
  parties: string[][];
  player_summaries: MatchPlayerSummaryEntity[];
  profiles: BaseProfileEntity[];
  rounds: MatchRoundEntity[];
}

export interface BaseProfileEntity {
  id: string;
  user_id: string;
  username: string;
  platform: string;
  level: number;
  hs: number;
  hidden?: boolean | null;
  is_cheating_banned?: boolean | null;
  is_cheating_flagged?: boolean | null;
}

export interface UsernameHistoryEntryEntity {
  created_at: string;
  username: string;
}

export interface RankedSeasonRecordEntity {
  season: string;
  rank: string;
  rank_points: number;
  max_rank: string;
  max_rank_points: number;
  rank_position?: number | null;
  max_rank_position?: number | null;
}

export interface RankedSeasonSessionEntity {
  created_at: string;
  rank: string;
  rank_points?: number | null;
  rank_points_delta?: number | null;
  top_rank_position?: number | null;
  top_rank_position_delta?: number | null;
  wins: number;
  losses: number;
  abandons: number;
}

export interface SeasonModeRecordEntity {
  season: string;
  mode: string;
  matches: number;
  wins: number;
  losses: number;
  abandons: number;
  draws: number;
  wr: number;
  kills: number;
  deaths: number;
  assists: number | null;
  headshots: number | null;
  kd: number;
  kda: number | null;
  kpm: number;
  hs: number | null;
}

export interface FullProfileEntity extends BaseProfileEntity {
  fetched_at: string;
  last_played_at?: string | null;
  updated_at?: string | null;
  views: number;
  username_history: UsernameHistoryEntryEntity[];
  avatar_url?: string | null;
  banner_url?: string | null;
  bans: BanEntity[];
  external_bans: ExternalBanEntity[];
  entitlements: EntitlementEntity[];
  ranked_season_records: Record<string, RankedSeasonRecordEntity>;
  ranked_solo_season_records: Record<string, RankedSeasonRecordEntity>;
  season_mode_records: Record<string, Record<string, SeasonModeRecordEntity>>;
  leaderboard_position?: number | null;
  ranked_solo_leaderboard_position?: number | null;
  max_rank_season?: string | null;
  ranked_solo_max_rank_season?: string | null;
  platform_profiles: BaseProfileEntity[];
  vanity?: string | null;
}

export interface MatchPlayerSummaryEntity {
  profile_id: string;
  username: string;
  team: number;
  outcome: string;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  rounds: number;
  round_wins: number;
  round_losses: number;
  opening_kills: number;
  opening_deaths: number;
  trades: number;
  suicides: number;
  team_kills: number;
  hidden?: boolean | null;
  privacy_username?: string | null;
}

export interface BaseMatchEntity {
  id: string;
  map: string;
  mode: string;
  playlist: string;
  datacenter: string;
  end_reason: string;
  started_at: string;
  ended_at: string;
  scores: number[];
}

export interface ProfileMatchEntity extends BaseMatchEntity {
  player_summary: MatchPlayerSummaryEntity;
  ranked_session?: RankedSeasonSessionEntity | null;
  ranked_solo_session?: RankedSeasonSessionEntity | null;
  legend_session?: RankedSeasonSessionEntity | null;
}

export interface ProfileOperatorStatsEntity {
  operator: string;
  rounds_played: number;
  wins: number;
  losses: number;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  opening_kills: number;
  opening_deaths: number;
  trades: number;
}

export interface LeaderboardRecordEntity {
  season: string;
  matches: number;
  wins: number;
  losses: number;
  abandons: number;
  draws: number;
  wr: number;
  kills: number;
  deaths: number;
  kd: number;
}

export interface SearchProfileEntity {
  type: "current" | "alias" | string;
  profile: BaseProfileEntity & {
    ranked_season_record?: RankedSeasonRecordEntity | null;
  };
}

export interface LeaderboardEntryEntity {
  position: number;
  position_delta?: number | null;
  profile: BaseProfileEntity & {
    ranked_season_record?: RankedSeasonRecordEntity | null;
    ranked_solo_season_record?: RankedSeasonRecordEntity | null;
    bans?: BanEntity[];
    external_bans?: ExternalBanEntity[];
  };
  record?: LeaderboardRecordEntity | null;
  value: number;
}

export interface PaginationEntity {
  page: number;
  per_page: number;
  total_items: number;
  total_pages: number;
}

export interface LeaderboardEntity {
  board?: string | null;
  stat: string;
  platform_family?: string | null;
  season?: string | null;
  mode?: string | null;
  playlist?: string | null;
  region?: string | null;
  entries: LeaderboardEntryEntity[];
  pagination: PaginationEntity;
  last_updated: string;
  max_entries: number;
  min_matches?: number | null;
}

export interface PaginatedEntity<T> {
  items: T[];
  pagination: PaginationEntity;
}

/** Config entities, all keyed by slug. */
export interface SlugEntity {
  slug: string;
  display: string;
}

export interface RankEntity extends SlugEntity {
  tier: string;
  min_points?: number | null;
  max_points?: number | null;
  has_position: boolean;
  position_image_slug?: string | null;
}

export interface SeasonEntity extends SlugEntity {
  year: number;
  season: number;
  primary_color?: string;
  secondary_color?: string;
  started_at?: string;
  ended_at?: string;
  is_filterable?: boolean;
}

export interface MapEntity extends SlugEntity {
  is_filterable?: boolean;
}

export interface ModeEntity extends SlugEntity {
  is_round_based?: boolean;
  is_team_based?: boolean;
  playlist?: string;
}

export interface OperatorEntity extends SlugEntity {
  color?: string;
  ctu?: string;
  side?: string;
  position?: string;
  difficulty?: string;
  playstyles?: string[];
}

export interface ConfigEntity {
  constants: {
    slugs: {
      current_season: string;
      ranked_playlist: string;
      quick_match_playlist: string;
      ranked_bomb_mode: string;
      unranked_rank: string;
      champion_rank: string;
      [key: string]: unknown;
    };
    profile_update?: unknown;
  };
  seasons: Record<string, SeasonEntity>;
  upcoming_seasons?: Record<string, SeasonEntity>;
  rank_tiers: Record<string, SlugEntity>;
  ranks: Record<string, RankEntity>;
  operators: Record<string, OperatorEntity>;
  maps: Record<string, MapEntity>;
  modes: Record<string, ModeEntity>;
  playlists: Record<string, SlugEntity>;
  platforms: Record<string, SlugEntity>;
  platform_families: Record<string, SlugEntity>;
  profile_match_outcomes: Record<string, SlugEntity>;
  ban_reasons: Record<string, SlugEntity>;
  external_ban_providers?: Record<string, SlugEntity>;
}

export interface WebhookEntity {
  id: string;
  url: string;
  events: string[];
  status: string;
  subscriptions: number;
}

export interface MatchEndedProfile {
  profile_id: string;
  team: number;
  result: string;
  kills: number;
  deaths: number;
  rank_points_change?: number | null;
}

export interface MatchEndedEventData {
  match_id: string;
  season: string;
  mode: string;
  map: string;
  started_at: string;
  ended_at: string;
  scores: number[];
  profiles: MatchEndedProfile[];
}

export interface StatsCCEvent<T = unknown> {
  id: string;
  type: string;
  created_at: string;
  data: T;
}

export type MatchEndedEvent = StatsCCEvent<MatchEndedEventData>;
