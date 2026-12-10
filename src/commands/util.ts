import {
  MessageFlags,
  type ChatInputCommandInteraction,
  type SlashCommandOptionsOnlyBuilder,
  type SlashCommandStringOption,
} from "discord.js";
import { logError } from "../log.js";
import { StatsCCError } from "../statscc/client.js";

export const PLATFORM_CHOICES = [
  { name: "PC", value: "pc" },
  { name: "PlayStation", value: "playstation" },
  { name: "Xbox", value: "xbox" },
] as const;

export function withPlatformChoices(option: SlashCommandStringOption): SlashCommandStringOption {
  return option
    .setDescription("Platform")
    .setRequired(true)
    .addChoices(...PLATFORM_CHOICES.map((choice) => ({ ...choice })));
}

export function addPlatformOption(
  builder: SlashCommandOptionsOnlyBuilder,
  name = "platform",
): SlashCommandOptionsOnlyBuilder {
  return builder.addStringOption((option) => withPlatformChoices(option.setName(name)));
}

const FRIENDLY_ERRORS: Record<string, string> = {
  unknown_profile:
    "No profile found. Check the **current** username (past aliases are not matched) and the platform.",
  unknown_platform: "That platform is not known to stats.cc.",
  missing_scope:
    "The stats.cc application is missing a scope this command needs. Request it in the developer dashboard.",
  profile_not_allowed:
    "That profile is not allowed for this application. Sandbox apps only answer for their test profiles, and approved apps may have a profile restriction.",
  unauthorized: "stats.cc rejected the API key. Check `STATSCC_API_KEY`.",
  application_revoked: "stats.cc revoked this application.",
  ip_not_allowed: "This server's IP is not on the key's allowlist.",
  origin_not_allowed: "This origin is not allowed for the key.",
  rate_limited: "stats.cc rate limit reached — try again in a moment.",
  quota_exceeded: "The stats.cc quota is exhausted for now. Try again after the window resets.",
  incomplete_leaderboard: "That leaderboard has not been computed yet. Try again later.",
  validation_failure: "stats.cc rejected the request parameters.",
  internal: "stats.cc had an internal error. Try again in a moment.",
  network: "Could not reach stats.cc. Try again in a moment.",
  unknown: "stats.cc did not recognise that lookup.",
};

export function friendlyError(error: unknown): string {
  if (error instanceof StatsCCError) {
    const base = FRIENDLY_ERRORS[error.kind] ?? `stats.cc error: \`${error.kind}\` (${error.status})`;
    const requestId = error.requestId ? `\n\`request ${error.requestId}\`` : "";
    return `${base}${requestId}`;
  }
  return "Something went wrong while talking to stats.cc.";
}

async function replyError(
  interaction: ChatInputCommandInteraction,
  error: unknown,
): Promise<void> {
  const content = friendlyError(error);
  try {
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({ content, embeds: [] });
    } else {
      await interaction.reply({ content, flags: MessageFlags.Ephemeral });
    }
  } catch (replyFailure) {
    logError("Could not send the error reply:", replyFailure);
  }
}

/**
 * Defers the reply, runs the command and turns any failure into a readable
 * message. Commands should not defer or catch on their own.
 */
export async function runCommand(
  interaction: ChatInputCommandInteraction,
  work: () => Promise<void>,
  options: { ephemeral?: boolean } = {},
): Promise<void> {
  if (!interaction.deferred && !interaction.replied) {
    await interaction.deferReply(
      options.ephemeral ? { flags: MessageFlags.Ephemeral } : {},
    );
  }
  try {
    await work();
  } catch (error) {
    logError(`/${interaction.commandName} failed:`, error);
    await replyError(interaction, error);
  }
}
