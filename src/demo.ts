import {
  banEmbed,
  compareEmbed,
  leaderboardEmbed,
  matchEndedEmbed,
  operatorsEmbed,
  profileEmbed,
  recentMatchesEmbed,
} from "./format.js";
import {
  sampleGame,
  sampleLeaderboard,
  sampleMatchEndedEvent,
  sampleMatches,
  sampleProfile,
  sampleSecondProfile,
} from "./fixtures.js";
import type { ProfileOperatorStatsEntity } from "./statscc/types.js";

const operators: ProfileOperatorStatsEntity[] = [
  {
    operator: "ash",
    rounds_played: 412,
    wins: 231,
    losses: 181,
    kills: 301,
    deaths: 245,
    assists: 61,
    headshots: 190,
    opening_kills: 44,
    opening_deaths: 29,
    trades: 18,
  },
  {
    operator: "jager",
    rounds_played: 288,
    wins: 160,
    losses: 128,
    kills: 214,
    deaths: 190,
    assists: 33,
    headshots: 121,
    opening_kills: 21,
    opening_deaths: 25,
    trades: 12,
  },
  {
    operator: "doc",
    rounds_played: 154,
    wins: 84,
    losses: 70,
    kills: 79,
    deaths: 101,
    assists: 48,
    headshots: 31,
    opening_kills: 4,
    opening_deaths: 13,
    trades: 6,
  },
];

const bannedProfile = {
  ...sampleProfile,
  is_cheating_flagged: true,
  bans: [
    {
      created_at: "2025-05-20T08:30:00Z",
      expired_at: "2025-06-20T08:30:00Z",
      reason: "cheating",
    },
  ],
  external_bans: [
    {
      created_at: "2025-05-20T08:30:00Z",
      provider: "reputation",
      reason: "cheating",
      source: null,
    },
  ],
};

const embeds = {
  stats: profileEmbed(sampleProfile, sampleGame),
  recent: recentMatchesEmbed(sampleProfile, sampleMatches, sampleGame),
  compare: compareEmbed(sampleProfile, sampleSecondProfile, sampleGame),
  operators: operatorsEmbed(sampleProfile, operators, sampleGame),
  ban: banEmbed(bannedProfile, sampleGame),
  leaderboard: leaderboardEmbed(sampleLeaderboard, sampleGame, "PC"),
  matchEnded: matchEndedEmbed(
    sampleMatchEndedEvent,
    [{ discordId: "123456789012345678", profileId: sampleProfile.id }],
    sampleGame,
  ),
};

for (const [name, embed] of Object.entries(embeds)) {
  console.log(`\n===== ${name} =====`);
  console.log(JSON.stringify(embed.toJSON(), null, 2));
}
