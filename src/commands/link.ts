import { SlashCommandBuilder } from "discord.js";
import { logError } from "../log.js";
import { rel } from "../format.js";
import { runCommand, withPlatformChoices } from "./util.js";
import type { Command } from "./types.js";

async function subscribe(profileId: string, context: Parameters<Command["execute"]>[1]): Promise<string> {
  if (!context.config.statsccWebhookId) {
    return "Linked locally. Set `STATSCC_WEBHOOK_ID` to auto-subscribe this player to the match feed.";
  }
  try {
    await context.api.addWebhookProfiles(context.config.statsccWebhookId, [profileId]);
    return "Subscribed to the match feed.";
  } catch (error) {
    logError("Could not subscribe the profile to the webhook:", error);
    return "Linked locally, but subscribing to the match feed failed. The app may need the `webhooks` scope.";
  }
}

export const linkCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("link")
    .setDescription("Link your Discord account to a Rainbow Six profile for match posts")
    .addSubcommand((subcommand) =>
      subcommand
        .setName("add")
        .setDescription("Link your account to a profile")
        .addStringOption((option) => withPlatformChoices(option.setName("platform")))
        .addStringOption((option) =>
          option
            .setName("username")
            .setDescription("Current in-game username")
            .setRequired(true)
            .setMaxLength(64),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName("remove").setDescription("Remove your linked profile"),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("notify")
        .setDescription("Choose whether match updates are sent to your DMs")
        .addBooleanOption((option) =>
          option
            .setName("enabled")
            .setDescription("DM me when my linked profile finishes a match")
            .setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName("show").setDescription("Show your linked profile"),
    ),

  async execute(interaction, context) {
    const subcommand = interaction.options.getSubcommand();
    await runCommand(
      interaction,
      async () => {
        if (subcommand === "add") {
          const platform = interaction.options.getString("platform", true);
          const username = interaction.options.getString("username", true).trim();
          const profile = await context.api.getProfileByUsername(platform, username);

          const previous = context.links.link({
            discordId: interaction.user.id,
            platform: profile.platform,
            username: profile.username,
            profileId: profile.id,
            linkedAt: new Date().toISOString(),
          });
          const subscription = await subscribe(profile.id, context);

          const replaced =
            previous && previous.profileId !== profile.id
              ? `\nReplaced the previous link to **${previous.username}**.`
              : "";
          await interaction.editReply({
            content:
              `Linked you to **${profile.username}** (${profile.platform}).\n` +
              `Profile id: \`${profile.id}\`\n${subscription}${replaced}`,
          });
          return;
        }

        if (subcommand === "remove") {
          const removed = context.links.unlink(interaction.user.id);
          if (!removed) {
            await interaction.editReply({ content: "You have no linked profile." });
            return;
          }

          let note = "Local link removed.";
          if (
            context.config.statsccWebhookId &&
            context.links.findByProfileId(removed.profileId).length === 0
          ) {
            try {
              await context.api.removeWebhookProfiles(context.config.statsccWebhookId, [
                removed.profileId,
              ]);
              note = "Unsubscribed from the match feed and removed the local link.";
            } catch (error) {
              logError("Could not unsubscribe the profile from the webhook:", error);
              note = "Local link removed, but unsubscribing from the match feed failed.";
            }
          }
          await interaction.editReply({
            content: `Removed the link to **${removed.username}**. ${note}`,
          });
          return;
        }

        if (subcommand === "notify") {
          const enabled = interaction.options.getBoolean("enabled", true);
          const updated = context.links.setNotify(interaction.user.id, enabled);
          await interaction.editReply({
            content: updated
              ? `Match-update DMs are now ${enabled ? "on" : "off"}.`
              : "Link a profile with `/link add` before changing notifications.",
          });
          return;
        }

        const record = context.links.get(interaction.user.id);
        await interaction.editReply({
          content: record
            ? `Linked to **${record.username}** (${record.platform}) · linked ${rel(record.linkedAt)}\nProfile id: \`${record.profileId}\`\nMatch-update DMs: ${record.notifyOnMatch === false ? "off" : "on"}`
            : "You have no linked profile. Use `/link add` first.",
        });
      },
      { ephemeral: true },
    );
  },
};
