import { SlashCommandBuilder } from "discord.js";
import { recentMatchesEmbed } from "../format.js";
import { runCommand, withPlatformChoices } from "./util.js";
import type { Command } from "./types.js";

export const recentCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("recent")
    .setDescription("Recent Rainbow Six Siege matches for a player")
    .addStringOption((option) => withPlatformChoices(option.setName("platform")))
    .addStringOption((option) =>
      option
        .setName("username")
        .setDescription("Current in-game username")
        .setRequired(true)
        .setMaxLength(64),
    )
    .addIntegerOption((option) =>
      option
        .setName("count")
        .setDescription("How many matches to show (default 5)")
        .setMinValue(1)
        .setMaxValue(10),
    ),

  async execute(interaction, context) {
    await runCommand(interaction, async () => {
      const platform = interaction.options.getString("platform", true);
      const username = interaction.options.getString("username", true).trim();
      const count = interaction.options.getInteger("count") ?? 5;

      const profile = await context.api.getProfileByUsername(platform, username);
      const matches = await context.api.getProfileMatches(profile.id, {
        playlist: "ranked",
        limit: count,
      });
      await context.game.ensure();
      await interaction.editReply({
        embeds: [recentMatchesEmbed(profile, matches, context.game)],
      });
    });
  },
};
