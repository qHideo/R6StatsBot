import {
  ChannelType,
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { DEFAULT_TIMEZONE } from "../guilds.js";
import type { Command } from "./types.js";

async function ephemeral(
  interaction: Parameters<Command["execute"]>[0],
  content: string,
): Promise<void> {
  await interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

export const configCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("config")
    .setDescription("Configure SiegeStats for this server")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((sub) =>
      sub
        .setName("match-channel")
        .setDescription("Set the channel for finished-match posts")
        .addChannelOption((option) =>
          option
            .setName("channel")
            .setDescription("Text channel for match cards")
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("match-feed")
        .setDescription("Enable or disable finished-match posts")
        .addBooleanOption((option) =>
          option.setName("enabled").setDescription("Post finished matches").setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("timezone")
        .setDescription("Set the timezone used in match cards")
        .addStringOption((option) =>
          option
            .setName("timezone")
            .setDescription("IANA timezone, for example Europe/London")
            .setRequired(true),
        ),
    )
    .addSubcommand((sub) => sub.setName("status").setDescription("Show this server's settings")),

  async execute(interaction, context) {
    const guildId = interaction.guildId;
    if (!guildId) {
      await ephemeral(interaction, "Run this command inside a Discord server.");
      return;
    }

    const subcommand = interaction.options.getSubcommand(true);

    if (subcommand === "match-channel") {
      const selected = interaction.options.getChannel("channel", true);
      const channel = interaction.guild?.channels.cache.get(selected.id);
      if (!channel || !channel.isTextBased() || !channel.isSendable()) {
        await ephemeral(interaction, "Pick a sendable text channel from this server.");
        return;
      }
      const saved = context.guilds.setMatchChannel(guildId, channel.id);
      await ephemeral(
        interaction,
        `Match feed channel set to <#${saved.matchChannelId}>. Match posts are ${saved.matchFeedEnabled ? "enabled" : "disabled"}.`,
      );
      return;
    }

    if (subcommand === "match-feed") {
      const enabled = interaction.options.getBoolean("enabled", true);
      const saved = context.guilds.setMatchFeed(guildId, enabled);
      if (enabled && !saved.matchChannelId) {
        await ephemeral(
          interaction,
          "Match feed enabled, but no channel is set. Use `/config match-channel` next.",
        );
        return;
      }
      await ephemeral(interaction, `Finished-match posts are now ${enabled ? "enabled" : "disabled"}.`);
      return;
    }

    if (subcommand === "timezone") {
      const timezone = interaction.options.getString("timezone", true).trim();
      try {
        new Intl.DateTimeFormat("en-GB", { timeZone: timezone }).format(new Date());
      } catch {
        await ephemeral(interaction, `Unknown timezone: ${timezone}. Use an IANA name such as Europe/London.`);
        return;
      }
      const saved = context.guilds.setTimezone(guildId, timezone);
      await ephemeral(interaction, `Match-card timezone set to ${saved.timezone}.`);
      return;
    }

    const current = context.guilds.get(guildId);
    const channel = current.matchChannelId ? `<#${current.matchChannelId}>` : "not set";
    const fallback = !current.matchChannelId && context.config.matchChannelId
      ? `\nLegacy fallback from MATCH_CHANNEL_ID: <#${context.config.matchChannelId}>`
      : "";
    await ephemeral(
      interaction,
      `**SiegeStats settings**\nMatch channel: ${channel}\nMatch feed: ${current.matchFeedEnabled ? "enabled" : "disabled"}\nTimezone: ${current.timezone || DEFAULT_TIMEZONE}${fallback}`,
    );
  },
};
