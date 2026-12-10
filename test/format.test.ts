import assert from "node:assert/strict";
import test from "node:test";
import {
  banEmbed,
  compareEmbed,
  fmtKd,
  leaderboardEmbed,
  matchEndedEmbed,
  operatorsEmbed,
  profileEmbed,
  recentMatchesEmbed,
} from "../src/format.js";
import {
  sampleGame,
  sampleLeaderboard,
  sampleMatchEndedEvent,
  sampleMatches,
  sampleProfile,
  sampleSecondProfile,
} from "../src/fixtures.js";
import type { ProfileOperatorStatsEntity } from "../src/statscc/types.js";

test("formats K/D without dividing by zero", () => {
  assert.equal(fmtKd(10, 5), "2.00");
  assert.equal(fmtKd(7, 0), "7.00");
});

test("profile embed carries rank, peak and season record", () => {
  const embed = profileEmbed(sampleProfile, sampleGame).toJSON();
  assert.equal(embed.title, "Gold II · 3,612 RP");
  assert.equal(embed.color, 0xe0b23a);

  const fields = embed.fields ?? [];
  const peak = fields.find((field) => field.name === "Peak rank");
  assert.ok(peak?.value.includes("Champion I"));
  assert.ok(peak?.value.includes("4,508 RP"));

  const season = fields.find((field) => field.name === "This season");
  assert.ok(season?.value.includes("49W – 36L"));
  assert.ok(season?.value.includes("1.27"));

  const position = fields.find((field) => field.name === "Ranked position");
  assert.equal(position?.value, "#42");
});

test("profile embed flags an unranked player instead of throwing", () => {
  const unranked = {
    ...sampleProfile,
    ranked_season_records: {},
    season_mode_records: {},
    leaderboard_position: null,
  };
  const embed = profileEmbed(unranked, sampleGame).toJSON();
  assert.equal(embed.title, "Unranked");
  assert.ok(
    (embed.fields ?? []).some((field) => field.value.includes("No ranked matches")),
  );
});

test("recent matches embed shows each match with result and RP change", () => {
  const embed = recentMatchesEmbed(sampleProfile, sampleMatches, sampleGame).toJSON();
  const fields = embed.fields ?? [];
  assert.equal(fields.length, 3);
  assert.ok(fields[0]?.name.includes("Club House"));
  assert.ok(fields[0]?.name.includes("Win"));
  assert.ok(fields[0]?.value.includes("9/5"));
  assert.ok(fields[0]?.value.includes("+24 RP"));
});

test("compare embed has one row per stat", () => {
  const embed = compareEmbed(sampleProfile, sampleSecondProfile, sampleGame).toJSON();
  assert.equal(embed.title, "Nordwind vs RookMain");
  assert.equal((embed.fields ?? []).length, 8);
  const rank = (embed.fields ?? []).find((field) => field.name === "Rank");
  assert.ok(rank?.value.includes("Gold II"));
  assert.ok(rank?.value.includes("Emerald I"));
});

test("operators embed sorts by rounds played", () => {
  const operators: ProfileOperatorStatsEntity[] = [
    {
      operator: "jager",
      rounds_played: 10,
      wins: 5,
      losses: 5,
      kills: 6,
      deaths: 7,
      assists: 0,
      headshots: 3,
      opening_kills: 0,
      opening_deaths: 0,
      trades: 0,
    },
    {
      operator: "ash",
      rounds_played: 20,
      wins: 12,
      losses: 8,
      kills: 15,
      deaths: 10,
      assists: 1,
      headshots: 9,
      opening_kills: 2,
      opening_deaths: 1,
      trades: 1,
    },
  ];
  const embed = operatorsEmbed(sampleProfile, operators, sampleGame).toJSON();
  assert.equal(embed.fields?.[0]?.name, "Ash");
});

test("ban embed separates active, past and third-party bans", () => {
  const banned = {
    ...sampleProfile,
    bans: [
      {
        created_at: "2026-12-01T00:00:00Z",
        expired_at: null,
        reason: "cheating",
      },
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
      },
    ],
  };
  const embed = banEmbed(banned, sampleGame).toJSON();
  assert.equal(embed.color, 0xed4245);
  const names = (embed.fields ?? []).map((field) => field.name);
  assert.ok(names.includes("Active Ubisoft bans"));
  assert.ok(names.includes("Past Ubisoft bans"));
  assert.ok(names.includes("Third-party bans"));
});

test("leaderboard embed renders positions and values", () => {
  const embed = leaderboardEmbed(sampleLeaderboard, sampleGame, "PC").toJSON();
  assert.ok(embed.description?.includes("**#1**"));
  assert.ok(embed.description?.includes("TopFragger"));
  assert.ok(embed.description?.includes("5,120"));
});

test("every embed that shows stats.cc data carries the required credit", () => {
  const embeds = [
    profileEmbed(sampleProfile, sampleGame),
    recentMatchesEmbed(sampleProfile, sampleMatches, sampleGame),
    compareEmbed(sampleProfile, sampleSecondProfile, sampleGame),
    operatorsEmbed(sampleProfile, [], sampleGame),
    banEmbed(sampleProfile, sampleGame),
    leaderboardEmbed(sampleLeaderboard, sampleGame, "PC"),
    matchEndedEmbed(
      sampleMatchEndedEvent,
      [{ discordId: "123", profileId: sampleProfile.id }],
      sampleGame,
    ),
  ];
  for (const embed of embeds) {
    assert.ok(
      embed.toJSON().footer?.text?.includes("Powered by stats.cc"),
      "footer is missing the stats.cc credit",
    );
  }
});

test("match feed embed mentions linked players only", () => {
  const embed = matchEndedEmbed(
    sampleMatchEndedEvent,
    [{ discordId: "123", profileId: sampleProfile.id }],
    sampleGame,
  ).toJSON();
  assert.ok(embed.title?.includes("Club House"));
  assert.equal(embed.description, "Final score **4–2**");
  assert.equal(embed.fields?.[0]?.name, "<@123>");
  assert.ok(embed.fields?.[0]?.value.includes("Win"));
});
