import { SlashCommandBuilder } from "discord.js";
import { profileEmbed } from "../format.js";
import { addPlatformOption, runCommand } from "./util.js";
import type { Command } from "./types.js";

export const statsCommand: Command = {
  data: addPlatformOption(
    new SlashCommandBuilder()
      .setName("stats")
      .setDescription("Rainbow Six Siege stats for a player")
      .addStringOption((option) =>
        option
          .setName("username")
          .setDescription("Current in-game username")
          .setRequired(true)
          .setMaxLength(64),
      ),
  ),

  async execute(interaction, context) {
    await runCommand(interaction, async () => {
      const platform = interaction.options.getString("platform", true);
      const username = interaction.options.getString("username", true).trim();
      const profile = await context.api.getProfileByUsername(platform, username);
      await context.game.ensure();
      await interaction.editReply({ embeds: [profileEmbed(profile, context.game)] });
    });
  },
};
