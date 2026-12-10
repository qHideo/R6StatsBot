import { SlashCommandBuilder } from "discord.js";
import { leaderboardEmbed } from "../format.js";
import { runCommand } from "./util.js";
import type { Command } from "./types.js";

const STATS = ["rp", "wins", "losses", "abandons", "kills", "deaths"] as const;

export const leaderboardCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("Top players on the current season's ranked leaderboard")
    .addStringOption((option) =>
      option
        .setName("stat")
        .setDescription("Stat to rank by (default rank points)")
        .addChoices(
          { name: "Rank points", value: "rp" },
          { name: "Wins", value: "wins" },
          { name: "Losses", value: "losses" },
          { name: "Abandons", value: "abandons" },
          { name: "Kills", value: "kills" },
          { name: "Deaths", value: "deaths" },
        ),
    )
    .addStringOption((option) =>
      option
        .setName("platform")
        .setDescription("Platform family (default all)")
        .addChoices(
          { name: "All", value: "all" },
          { name: "PC", value: "pc" },
          { name: "Console", value: "console" },
        ),
    ),

  async execute(interaction, context) {
    await runCommand(interaction, async () => {
      const requestedStat = interaction.options.getString("stat") ?? "rp";
      const stat = (STATS.includes(requestedStat as (typeof STATS)[number])
        ? requestedStat
        : "rp") as (typeof STATS)[number];
      const requestedPlatform = interaction.options.getString("platform") ?? "all";
      const platform = (["all", "pc", "console"].includes(requestedPlatform)
        ? requestedPlatform
        : "all") as "all" | "pc" | "console";

      await context.game.ensure();
      const board = await context.api.getRankedLeaderboard({
        stat,
        platform,
        season: context.game.currentSeason(),
        perPage: 10,
      });
      const platformLabel =
        platform === "all" ? "All platforms" : platform === "console" ? "Console" : "PC";
      await interaction.editReply({
        embeds: [leaderboardEmbed(board, context.game, platformLabel)],
      });
    });
  },
};
