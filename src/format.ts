import { EmbedBuilder } from "discord.js";
import type { GameLabels } from "./game.js";
import type {
  BanEntity,
  FullProfileEntity,
  LeaderboardEntity,
  MatchEndedEvent,
  ProfileMatchEntity,
  ProfileOperatorStatsEntity,
  RankedSeasonRecordEntity,
  SeasonModeRecordEntity,
} from "./statscc/types.js";

const COLORS = {
  neutral: 0x5865f2,
  green: 0x57f287,
  red: 0xed4245,
  gold: 0xf1c40f,
  grey: 0x95a5a6,
};

export function fmtInt(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return Math.round(value).toLocaleString("en-GB");
}

export function fmtNum(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value.toFixed(digits);
}

export function fmtPct(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isFinite(value) ? "—" : `${fmtNum(value, 1)}%`;
}

export function fmtKd(kills: number, deaths: number): string {
  return deaths === 0 ? fmtNum(kills, 2) : fmtNum(kills / deaths, 2);
}

export function fmtDelta(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "";
  if (value === 0) return "±0 RP";
  return `${value > 0 ? "+" : ""}${fmtInt(value)} RP`;
}

export function rel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "—";
  return `<t:${Math.floor(ms / 1000)}:R>`;
}

export function truncate(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}

export function seasonRecord(
  profile: FullProfileEntity,
  season: string,
): RankedSeasonRecordEntity | undefined {
  return profile.ranked_season_records?.[season];
}

/** The ranked-bomb record if present, otherwise whichever mode has the most matches. */
export function modeRecord(
  profile: FullProfileEntity,
  season: string,
  rankedMode: string,
): SeasonModeRecordEntity | undefined {
  const records = profile.season_mode_records?.[season];
  if (!records) return undefined;
  const ranked = records[rankedMode];
  if (ranked) return ranked;
  return Object.values(records).sort((a, b) => b.matches - a.matches)[0];
}

export function activeBans(bans: BanEntity[] | undefined): BanEntity[] {
  const now = Date.now();
  return (bans ?? []).filter((ban) => !ban.expired_at || Date.parse(ban.expired_at) > now);
}

function peakRecord(
  profile: FullProfileEntity,
  season: string,
): { record?: RankedSeasonRecordEntity; season: string } {
  const peakSeason = profile.max_rank_season ?? season;
  const record = profile.ranked_season_records?.[peakSeason] ?? profile.ranked_season_records?.[season];
  return { record, season: peakSeason };
}

export function profileEmbed(profile: FullProfileEntity, game: GameLabels): EmbedBuilder {
  const season = game.currentSeason();
  const record = seasonRecord(profile, season);
  const mode = modeRecord(profile, season, game.rankedMode());
  const peak = peakRecord(profile, season);
  const bans = activeBans(profile.bans);
  const flagged = Boolean(profile.is_cheating_banned || profile.is_cheating_flagged);
  const thirdParty = profile.external_bans?.length ?? 0;

  const rankLine = record ? `${game.rankLabel(record.rank)} · ${fmtInt(record.rank_points)} RP` : "Unranked";
  const peakLine = peak.record
    ? `${game.rankLabel(peak.record.max_rank)} · ${fmtInt(peak.record.max_rank_points)} RP`
    : "—";

  const embed = new EmbedBuilder()
    .setAuthor({
      name: `${profile.username} · ${game.platformLabel(profile.platform)}`,
      iconURL: profile.avatar_url ?? undefined,
    })
    .setTitle(rankLine)
    .setDescription(`${game.seasonLabel(season)} · ${game.modeLabel(game.rankedMode())}`)
    .setColor(flagged ? COLORS.red : record ? game.rankColor(record.rank) : COLORS.grey)
    .setTimestamp(Date.parse(profile.fetched_at) || Date.now())
    .setFooter({ text: "Powered by stats.cc" });

  if (profile.avatar_url) embed.setThumbnail(profile.avatar_url);
  if (profile.vanity) embed.setURL(`https://stats.cc/siege/@${encodeURIComponent(profile.vanity)}`);

  embed.addFields(
    { name: "Level", value: fmtInt(profile.level), inline: true },
    { name: "Peak rank", value: peakLine, inline: true },
    { name: "Headshot", value: fmtPct(profile.hs), inline: true },
    {
      name: "Ranked position",
      value: profile.leaderboard_position ? `#${fmtInt(profile.leaderboard_position)}` : "—",
      inline: true,
    },
  );

  if (mode) {
    embed.addFields({
      name: "This season",
      value:
        `**${fmtInt(mode.wins)}W – ${fmtInt(mode.losses)}L** (${fmtInt(mode.matches)} matches)\n` +
        `WR **${fmtPct(mode.wr)}** · K/D **${fmtNum(mode.kd)}** · KPM **${fmtNum(mode.kpm)}**`,
      inline: false,
    });
  } else {
    embed.addFields({ name: "This season", value: "No ranked matches recorded yet.", inline: false });
  }

  if (bans.length > 0 || thirdParty > 0 || flagged) {
    const lines: string[] = [];
    if (bans.length > 0) lines.push(`Ubisoft bans: **${bans.length}** active`);
    if (thirdParty > 0) lines.push(`Third-party bans: **${thirdParty}**`);
    if (profile.is_cheating_banned) lines.push("**Cheating banned** by Ubisoft");
    if (profile.is_cheating_flagged) lines.push("**Flagged for cheating** by a third party");
    embed.addFields({ name: "Bans", value: lines.join("\n"), inline: false });
  }

  if (profile.last_played_at) {
    embed.addFields({ name: "Last played", value: rel(profile.last_played_at), inline: true });
  }

  return embed;
}

export function recentMatchesEmbed(
  profile: FullProfileEntity,
  matches: ProfileMatchEntity[],
  game: GameLabels,
): EmbedBuilder {
  const rows = matches.slice(0, 10).map((match) => {
    const summary = match.player_summary;
    const session = match.ranked_session ?? match.ranked_solo_session;
    const delta = fmtDelta(session?.rank_points_delta);
    const score = `${match.scores[0] ?? 0}–${match.scores[1] ?? 0}`;
    const parts = [
      `K/D **${fmtInt(summary.kills)}/${fmtInt(summary.deaths)}**`,
      `Score **${score}**`,
      rel(match.ended_at),
    ];
    if (delta) parts.push(`**${delta}**`);
    return {
      name: `${game.mapLabel(match.map)} · ${game.modeLabel(match.mode)} · ${game.outcomeLabel(summary.outcome)}`,
      value: parts.join(" · "),
      inline: false,
    };
  });

  const firstOutcome = matches[0]?.player_summary.outcome;
  const color =
    firstOutcome === "win" ? COLORS.green : firstOutcome === "loss" ? COLORS.red : COLORS.neutral;

  const embed = new EmbedBuilder()
    .setTitle(`${profile.username} — recent matches`)
    .setDescription(
      matches.length === 0
        ? "No matches recorded for this player yet."
        : `${game.seasonLabel(game.currentSeason())} · newest first`,
    )
    .setColor(color)
    .setFooter({ text: `${matches.length} match${matches.length === 1 ? "" : "es"} · Powered by stats.cc` });

  if (rows.length > 0) embed.addFields(rows);
  return embed;
}

export function compareEmbed(a: FullProfileEntity, b: FullProfileEntity, game: GameLabels): EmbedBuilder {
  const season = game.currentSeason();
  const rankA = seasonRecord(a, season);
  const rankB = seasonRecord(b, season);
  const modeA = modeRecord(a, season, game.rankedMode());
  const modeB = modeRecord(b, season, game.rankedMode());

  const label = (profile: FullProfileEntity) => truncate(profile.username, 18);
  const row = (name: string, left: string, right: string) => ({
    name,
    value: `**${label(a)}**: ${left}\n**${label(b)}**: ${right}`,
    inline: true,
  });

  return new EmbedBuilder()
    .setTitle(`${a.username} vs ${b.username}`)
    .setDescription(`${game.seasonLabel(season)} · ${game.modeLabel(game.rankedMode())}`)
    .setColor(COLORS.neutral)
    .addFields(
      row(
        "Rank",
        rankA ? `${game.rankLabel(rankA.rank)} · ${fmtInt(rankA.rank_points)} RP` : "Unranked",
        rankB ? `${game.rankLabel(rankB.rank)} · ${fmtInt(rankB.rank_points)} RP` : "Unranked",
      ),
      row(
        "Peak",
        rankA ? game.rankLabel(rankA.max_rank) : "—",
        rankB ? game.rankLabel(rankB.max_rank) : "—",
      ),
      row("Level", fmtInt(a.level), fmtInt(b.level)),
      row("Matches", fmtInt(modeA?.matches), fmtInt(modeB?.matches)),
      row("Win rate", fmtPct(modeA?.wr), fmtPct(modeB?.wr)),
      row(
        "K/D",
        modeA ? fmtNum(modeA.kd) : "—",
        modeB ? fmtNum(modeB.kd) : "—",
      ),
      row("Headshot", fmtPct(a.hs), fmtPct(b.hs)),
      row(
        "Season W–L",
        modeA ? `${fmtInt(modeA.wins)}–${fmtInt(modeA.losses)}` : "—",
        modeB ? `${fmtInt(modeB.wins)}–${fmtInt(modeB.losses)}` : "—",
      ),
    )
    .setFooter({ text: "Powered by stats.cc" });
}

export function operatorsEmbed(
  profile: FullProfileEntity,
  operators: ProfileOperatorStatsEntity[],
  game: GameLabels,
): EmbedBuilder {
  const top = [...operators].sort((x, y) => y.rounds_played - x.rounds_played).slice(0, 8);
  const embed = new EmbedBuilder()
    .setTitle(`${profile.username} — operators`)
    .setDescription(
      top.length === 0
        ? "No operator stats recorded this season."
        : `${game.seasonLabel(game.currentSeason())} · by rounds played`,
    )
    .setColor(COLORS.neutral)
    .setFooter({ text: "Powered by stats.cc" });

  if (top.length === 0) return embed;

  embed.addFields(
    top.map((op) => {
      const rounds = op.wins + op.losses;
      const wr = rounds > 0 ? (op.wins / rounds) * 100 : null;
      return {
        name: game.operatorLabel(op.operator),
        value:
          `**${fmtInt(op.rounds_played)}** rounds · ` +
          `K/D **${fmtKd(op.kills, op.deaths)}** (${fmtInt(op.kills)}/${fmtInt(op.deaths)}) · ` +
          `WR **${fmtPct(wr)}**`,
        inline: true,
      };
    }),
  );

  return embed;
}

export function banEmbed(profile: FullProfileEntity, game: GameLabels): EmbedBuilder {
  const bans = activeBans(profile.bans);
  const expired = (profile.bans ?? []).filter((ban) => !bans.includes(ban));
  const thirdParty = profile.external_bans ?? [];
  const flagged = Boolean(profile.is_cheating_banned || profile.is_cheating_flagged);
  const clean = bans.length === 0 && thirdParty.length === 0 && !flagged;

  const embed = new EmbedBuilder()
    .setTitle(`Ban check — ${profile.username}`)
    .setColor(clean ? COLORS.green : COLORS.red)
    .setFooter({ text: `Powered by stats.cc · profile ${profile.id.slice(0, 8)}` });

  if (clean) {
    embed.setDescription("No active Ubisoft or third-party bans on record.");
    return embed;
  }

  if (bans.length > 0) {
    embed.addFields({
      name: "Active Ubisoft bans",
      value: bans
        .map((ban) => `• ${game.banReasonLabel(ban.reason)} · issued ${rel(ban.created_at)}`)
        .join("\n"),
      inline: false,
    });
  }
  if (expired.length > 0) {
    embed.addFields({
      name: "Past Ubisoft bans",
      value: expired
        .slice(0, 10)
        .map(
          (ban) =>
            `• ${game.banReasonLabel(ban.reason)} · ${rel(ban.created_at)} → ${rel(ban.expired_at)}`,
        )
        .join("\n"),
      inline: false,
    });
  }
  if (thirdParty.length > 0) {
    embed.addFields({
      name: "Third-party bans",
      value: thirdParty
        .slice(0, 10)
        .map(
          (ban) =>
            `• ${game.externalBanProviderLabel(ban.provider)} · ${game.banReasonLabel(ban.reason)} · ${rel(ban.created_at)}`,
        )
        .join("\n"),
      inline: false,
    });
  }
  if (flagged) {
    embed.addFields({
      name: "Flags",
      value: [
        profile.is_cheating_banned ? "Ubisoft cheating ban" : null,
        profile.is_cheating_flagged ? "Third-party cheating flag" : null,
      ]
        .filter(Boolean)
        .join("\n"),
      inline: false,
    });
  }

  return embed;
}

const STAT_LABELS: Record<string, string> = {
  rp: "rank points",
  wins: "wins",
  losses: "losses",
  abandons: "abandons",
  kills: "kills",
  deaths: "deaths",
};

export function leaderboardEmbed(
  board: LeaderboardEntity,
  game: GameLabels,
  platformLabel: string,
): EmbedBuilder {
  const stat = STAT_LABELS[board.stat] ?? board.stat;
  const lines = board.entries.slice(0, 10).map((entry) => {
    const record = entry.profile.ranked_season_record;
    const rank = record ? ` · ${game.rankLabel(record.rank)}` : "";
    return `**#${fmtInt(entry.position)}** ${truncate(entry.profile.username, 24)} — **${fmtInt(Number(entry.value))}** ${stat}${rank}`;
  });

  const embed = new EmbedBuilder()
    .setTitle(`Ranked leaderboard — ${stat}`)
    .setDescription(lines.length > 0 ? lines.join("\n") : "No entries on this page.")
    .setColor(COLORS.gold)
    .setFooter({
      text: `${platformLabel} · ${game.seasonLabel(board.season ?? game.currentSeason())} · page ${board.pagination.page}/${Math.max(board.pagination.total_pages, 1)} · Powered by stats.cc`,
    });

  if (board.last_updated) embed.setTimestamp(Date.parse(board.last_updated) || Date.now());
  return embed;
}

export interface LinkedPlayer {
  discordId: string;
  profileId: string;
}

export function matchEndedEmbed(
  event: MatchEndedEvent,
  linked: LinkedPlayer[],
  game: GameLabels,
): EmbedBuilder {
  const byProfile = new Map(linked.map((entry) => [entry.profileId, entry]));
  const players = event.data.profiles.filter((player) => byProfile.has(player.profile_id));
  const anyWin = players.some((player) => player.result === "win");

  const embed = new EmbedBuilder()
    .setTitle(`${game.mapLabel(event.data.map)} · ${game.modeLabel(event.data.mode)}`)
    .setDescription(`Final score **${event.data.scores[0] ?? 0}–${event.data.scores[1] ?? 0}**`)
    .setColor(players.length === 0 ? COLORS.neutral : anyWin ? COLORS.green : COLORS.red)
    .setTimestamp(Date.parse(event.data.ended_at) || Date.now())
    .setFooter({ text: `${game.seasonLabel(event.data.season)} · Powered by stats.cc` });

  for (const player of players) {
    const link = byProfile.get(player.profile_id)!;
    const delta = fmtDelta(player.rank_points_change);
    const parts = [
      `${game.outcomeLabel(player.result)}`,
      `K/D **${fmtInt(player.kills)}/${fmtInt(player.deaths)}**`,
    ];
    if (delta) parts.push(`**${delta}**`);
    embed.addFields({
      name: `<@${link.discordId}>`,
      value: parts.join(" · "),
      inline: true,
    });
  }

  return embed;
}
