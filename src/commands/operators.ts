import { SlashCommandBuilder } from "discord.js";
import { operatorsEmbed } from "../format.js";
import { addPlatformOption, runCommand } from "./util.js";
import type { Command } from "./types.js";

export const operatorsCommand: Command = {
  data: addPlatformOption(
    new SlashCommandBuilder()
      .setName("operators")
      .setDescription("A player's best operators this season")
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
      const operators = await context.api.getProfileOperators(profile.id);
      await context.game.ensure();
      await interaction.editReply({
        embeds: [operatorsEmbed(profile, operators, context.game)],
      });
    });
  },
};
