import { SlashCommandBuilder } from "discord.js";
import { compareEmbed } from "../format.js";
import { addPlatformOption, runCommand } from "./util.js";
import type { Command } from "./types.js";

export const compareCommand: Command = {
  data: addPlatformOption(
    new SlashCommandBuilder()
      .setName("compare")
      .setDescription("Compare two Rainbow Six Siege players")
      .addStringOption((option) =>
        option
          .setName("player1")
          .setDescription("First player's current username")
          .setRequired(true)
          .setMaxLength(64),
      )
      .addStringOption((option) =>
        option
          .setName("player2")
          .setDescription("Second player's current username")
          .setRequired(true)
          .setMaxLength(64),
      ),
  ),

  async execute(interaction, context) {
    await runCommand(interaction, async () => {
      const platform = interaction.options.getString("platform", true);
      const playerOne = interaction.options.getString("player1", true).trim();
      const playerTwo = interaction.options.getString("player2", true).trim();

      const [first, second] = await Promise.all([
        context.api.getProfileByUsername(platform, playerOne),
        context.api.getProfileByUsername(platform, playerTwo),
      ]);
      await context.game.ensure();
      await interaction.editReply({
        embeds: [compareEmbed(first, second, context.game)],
      });
    });
  },
};
