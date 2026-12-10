import { prettifySlug } from "./game.js";
import type { GameLabels } from "./game.js";
import type {
  FullProfileEntity,
  LeaderboardEntity,
  MatchEndedEvent,
  ProfileMatchEntity,
} from "./statscc/types.js";

const RANK_LABELS: Record<string, string> = {
  "v7-gold-ii": "Gold II",
  "v7-emerald-i": "Emerald I",
  "v7-champion-i": "Champion I",
  "v7-diamond-iii": "Diamond III",
  "v7-unranked": "Unranked",
};

const MAP_LABELS: Record<string, string> = {
  "club-house": "Club House",
  "oregon": "Oregon",
  "border": "Border",
};

const OPERATOR_LABELS: Record<string, string> = {
  ash: "Ash",
  jager: "Jäger",
  doc: "Doc",
};

export const sampleGame: GameLabels = {
  currentSeason: () => "vital-signal",
  rankedMode: () => "ranked-bomb",
  seasonLabel: (slug) => (slug === "vital-signal" ? "Vital Signal" : prettifySlug(slug)),
  rankLabel: (slug) => RANK_LABELS[slug] ?? prettifySlug(slug),
  rankTier: (slug) => slug.replace(/^v7?-?/, "").split("-")[0] ?? "unranked",
  rankColor: () => 0xe0b23a,
  mapLabel: (slug) => MAP_LABELS[slug] ?? prettifySlug(slug),
  modeLabel: (slug) => (slug === "ranked-bomb" ? "Ranked Bomb" : prettifySlug(slug)),
  operatorLabel: (slug) => OPERATOR_LABELS[slug] ?? prettifySlug(slug),
  playlistLabel: (slug) => prettifySlug(slug),
  platformLabel: (slug) => (slug === "pc" ? "PC" : prettifySlug(slug)),
  outcomeLabel: (slug) => (slug === "win" ? "Win" : slug === "loss" ? "Loss" : prettifySlug(slug)),
  banReasonLabel: (slug) => prettifySlug(slug),
  externalBanProviderLabel: (slug) => prettifySlug(slug),
};

export const sampleProfile: FullProfileEntity = {
  id: "f67508fb-fd32-414e-8c8c-e1dff7b2eb92",
  user_id: "f67508fb-fd32-414e-8c8c-e1dff7b2eb92",
  username: "Nordwind",
  platform: "pc",
  level: 412,
  hs: 58.1,
  hidden: false,
  is_cheating_banned: false,
  is_cheating_flagged: false,
  fetched_at: "2026-12-10T18:00:00Z",
  last_played_at: "2026-12-10T17:40:00Z",
  updated_at: "2026-12-10T18:00:03Z",
  views: 12,
  username_history: [],
  avatar_url: null,
  banner_url: null,
  bans: [],
  external_bans: [],
  entitlements: [],
  ranked_season_records: {
    "vital-signal": {
      season: "vital-signal",
      rank: "v7-gold-ii",
      rank_points: 3612,
      max_rank: "v7-champion-i",
      max_rank_points: 4508,
      rank_position: null,
      max_rank_position: 640,
    },
  },
  ranked_solo_season_records: {},
  season_mode_records: {
    "vital-signal": {
      "ranked-bomb": {
        season: "vital-signal",
        mode: "ranked-bomb",
        matches: 87,
        wins: 49,
        losses: 36,
        abandons: 1,
        draws: 1,
        wr: 56.3,
        kills: 548,
        deaths: 431,
        assists: 122,
        headshots: 318,
        kd: 1.27,
        kda: 1.55,
        kpm: 6.3,
        hs: 58.1,
      },
    },
  },
  leaderboard_position: 42,
  ranked_solo_leaderboard_position: null,
  max_rank_season: "vital-signal",
  ranked_solo_max_rank_season: null,
  platform_profiles: [],
  vanity: null,
};

export const sampleSecondProfile: FullProfileEntity = {
  ...sampleProfile,
  id: "7d1faf77-1b21-4ad3-b6df-3368e087a9f4",
  user_id: "7d1faf77-1b21-4ad3-b6df-3368e087a9f4",
  username: "RookMain",
  level: 233,
  hs: 47.2,
  ranked_season_records: {
    "vital-signal": {
      season: "vital-signal",
      rank: "v7-emerald-i",
      rank_points: 4102,
      max_rank: "v7-diamond-iii",
      max_rank_points: 4350,
      rank_position: null,
      max_rank_position: null,
    },
  },
  season_mode_records: {
    "vital-signal": {
      "ranked-bomb": {
        season: "vital-signal",
        mode: "ranked-bomb",
        matches: 64,
        wins: 31,
        losses: 32,
        abandons: 1,
        draws: 0,
        wr: 48.4,
        kills: 301,
        deaths: 322,
        assists: 90,
        headshots: 142,
        kd: 0.93,
        kda: 1.21,
        kpm: 4.7,
        hs: 47.2,
      },
    },
  },
  leaderboard_position: null,
  max_rank_season: "vital-signal",
};

function sampleMatch(
  id: string,
  map: string,
  outcome: string,
  kills: number,
  deaths: number,
  scores: number[],
  delta: number,
  endedAt: string,
): ProfileMatchEntity {
  return {
    id,
    map,
    mode: "ranked-bomb",
    playlist: "ranked",
    datacenter: "eu-west",
    end_reason: "finished",
    started_at: endedAt,
    ended_at: endedAt,
    scores,
    player_summary: {
      profile_id: sampleProfile.id,
      username: sampleProfile.username,
      team: 0,
      outcome,
      kills,
      deaths,
      assists: 3,
      headshots: Math.round(kills * 0.6),
      rounds: 9,
      round_wins: scores[0] ?? 0,
      round_losses: scores[1] ?? 0,
      opening_kills: 1,
      opening_deaths: 1,
      trades: 1,
      suicides: 0,
      team_kills: 0,
    },
    ranked_session: {
      created_at: endedAt,
      rank: "v7-gold-ii",
      rank_points: 3612,
      rank_points_delta: delta,
      wins: 1,
      losses: 0,
      abandons: 0,
    },
  };
}

export const sampleMatches: ProfileMatchEntity[] = [
  sampleMatch("m-1", "club-house", "win", 9, 5, [4, 2], 24, "2026-12-10T17:40:00Z"),
  sampleMatch("m-2", "oregon", "loss", 4, 7, [2, 4], -18, "2026-12-10T16:55:00Z"),
  sampleMatch("m-3", "border", "win", 12, 6, [4, 1], 27, "2026-12-10T16:10:00Z"),
];

export const sampleLeaderboard: LeaderboardEntity = {
  board: "ranked",
  stat: "rp",
  platform_family: "pc",
  season: "vital-signal",
  entries: [
    {
      position: 1,
      position_delta: 0,
      profile: {
        id: "11111111-1111-1111-1111-111111111111",
        user_id: "11111111-1111-1111-1111-111111111111",
        username: "TopFragger",
        platform: "pc",
        level: 700,
        hs: 61,
        ranked_season_record: {
          season: "vital-signal",
          rank: "v7-champion-i",
          rank_points: 5120,
          max_rank: "v7-champion-i",
          max_rank_points: 5120,
        },
      },
      value: 5120,
    },
    {
      position: 2,
      position_delta: 1,
      profile: {
        id: "22222222-2222-2222-2222-222222222222",
        user_id: "22222222-2222-2222-2222-222222222222",
        username: "SecondPlace",
        platform: "pc",
        level: 650,
        hs: 55,
        ranked_season_record: {
          season: "vital-signal",
          rank: "v7-champion-i",
          rank_points: 4980,
          max_rank: "v7-champion-i",
          max_rank_points: 5050,
        },
      },
      value: 4980,
    },
  ],
  pagination: { page: 1, per_page: 10, total_items: 2, total_pages: 1 },
  last_updated: "2026-12-10T18:00:00Z",
  max_entries: 1000,
  min_matches: 10,
};

export const sampleMatchEndedEvent: MatchEndedEvent = {
  id: "evt_01jcq7w8zk5m3n4p6r8t0v2x4z",
  type: "match.ended",
  created_at: "2026-12-10T20:14:03Z",
  data: {
    match_id: "7d1faf77-1b21-4ad3-b6df-3368e087a9f4",
    season: "vital-signal",
    mode: "ranked-bomb",
    map: "club-house",
    started_at: "2026-12-10T19:41:12Z",
    ended_at: "2026-12-10T20:13:55Z",
    scores: [4, 2],
    profiles: [
      {
        profile_id: sampleProfile.id,
        team: 0,
        result: "win",
        kills: 9,
        deaths: 5,
        rank_points_change: 24,
      },
    ],
  },
};
