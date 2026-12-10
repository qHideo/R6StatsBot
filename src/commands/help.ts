import { EmbedBuilder, SlashCommandBuilder } from "discord.js";
import { runCommand } from "./util.js";
import type { Command } from "./types.js";

const COMMANDS = [
  "`/stats` — rank, RP, peak rank, level and season K/D",
  "`/recent` — the last ranked matches with score and RP change",
  "`/compare` — two players side by side",
  "`/operators` — top operators by rounds played",
  "`/ban` — Ubisoft and third-party bans",
  "`/leaderboard` — top players on the ranked board",
  "`/link` — link your profile so finished matches are posted",
];

export const helpCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("Commands and where the data comes from"),

  async execute(interaction) {
    await runCommand(
      interaction,
      async () => {
        const embed = new EmbedBuilder()
          .setTitle("R6 Stats Bot")
          .setURL("https://stats.cc")
          .setDescription(
            ["**Commands**", ...COMMANDS, "", "Data from [stats.cc](https://stats.cc)."].join("\n"),
          )
          .setColor(0x5865f2)
          .setFooter({ text: "Powered by stats.cc" });
        await interaction.editReply({ embeds: [embed] });
      },
      { ephemeral: true },
    );
  },
};
