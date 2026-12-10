import { SlashCommandBuilder } from "discord.js";
import { banEmbed } from "../format.js";
import { addPlatformOption, runCommand } from "./util.js";
import type { Command } from "./types.js";

export const banCommand: Command = {
  data: addPlatformOption(
    new SlashCommandBuilder()
      .setName("ban")
      .setDescription("Check a player for Ubisoft and third-party bans")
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
      await interaction.editReply({ embeds: [banEmbed(profile, context.game)] });
    });
  },
};
