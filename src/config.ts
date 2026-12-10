import { resolve } from "node:path";

export interface BotConfig {
  discordToken: string;
  discordClientId: string;
  guildId?: string;
  statsccApiKey: string;
  statsccWebhookSecret?: string;
  statsccWebhookId?: string;
  webhookPort: number;
  matchChannelId?: string;
  dataDir: string;
  autoDeployCommands: boolean;
  /** Serve the read-only tracker API on webhookPort. */
  apiEnabled: boolean;
}

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function required(env: NodeJS.ProcessEnv, name: string, missing: string[]): string {
  const value = optional(env[name]);
  if (!value) missing.push(name);
  return value ?? "";
}

/**
 * A bot token's first segment is the base64-encoded application id, so the
 * client id can be derived when it is not set separately.
 */
export function clientIdFromToken(token: string): string | undefined {
  const segment = token.split(".")[0];
  if (!segment) return undefined;
  try {
    const decoded = Buffer.from(segment, "base64").toString("utf8").trim();
    return /^\d{17,20}$/.test(decoded) ? decoded : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Loads `.env` when present, then reads and validates the environment.
 * Throws with every missing variable named at once.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): BotConfig {
  try {
    process.loadEnvFile();
  } catch {
    // No .env file; real environment variables may still be set.
  }

  const missing: string[] = [];
  const discordToken = required(env, "DISCORD_TOKEN", missing);
  const statsccApiKey = required(env, "STATSCC_API_KEY", missing);
  const discordClientId =
    optional(env.DISCORD_CLIENT_ID) ?? clientIdFromToken(discordToken) ?? "";
  if (!discordClientId && discordToken) missing.push("DISCORD_CLIENT_ID");

  if (missing.length > 0) {
    throw new Error(
      `Missing environment variable${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}. ` +
        "Copy .env.example to .env and fill it in.",
    );
  }

  const port = Number(optional(env.WEBHOOK_PORT) ?? 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`WEBHOOK_PORT must be a port number, got ${env.WEBHOOK_PORT}`);
  }

  return {
    discordToken,
    discordClientId,
    guildId: optional(env.GUILD_ID),
    statsccApiKey,
    statsccWebhookSecret: optional(env.STATSCC_WEBHOOK_SECRET),
    statsccWebhookId: optional(env.STATSCC_WEBHOOK_ID),
    webhookPort: port,
    matchChannelId: optional(env.MATCH_CHANNEL_ID),
    dataDir: resolve(optional(env.DATA_DIR) ?? "./data"),
    autoDeployCommands: (optional(env.AUTO_DEPLOY_COMMANDS) ?? "true").toLowerCase() !== "false",
    apiEnabled: (optional(env.API_ENABLED) ?? "false").toLowerCase() === "true",
  };
}
