import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DEFAULT_TIMEZONE = "Europe/London";

export interface GuildConfig {
  guildId: string;
  matchChannelId?: string;
  matchFeedEnabled: boolean;
  timezone: string;
}

interface GuildConfigRow {
  guild_id: string;
  match_channel_id: string | null;
  match_feed_enabled: number;
  timezone: string;
}

/**
 * Per-guild settings, stored in SQLite so the HTTP server and the bot share one
 * source of truth. The legacy MATCH_CHANNEL_ID env value remains a fallback
 * until a guild saves its first /config setting.
 */
export class GuildConfigStore {
  private readonly db: DatabaseSync;

  constructor(databasePath: string) {
    mkdirSync(dirname(databasePath), { recursive: true });
    this.db = new DatabaseSync(databasePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS guild_config (
        guild_id TEXT PRIMARY KEY,
        match_channel_id TEXT,
        match_feed_enabled INTEGER NOT NULL DEFAULT 1,
        timezone TEXT NOT NULL DEFAULT '${DEFAULT_TIMEZONE}',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
  }

  get(guildId: string): GuildConfig {
    const row = this.db
      .prepare("SELECT guild_id, match_channel_id, match_feed_enabled, timezone FROM guild_config WHERE guild_id = ?")
      .get(guildId) as unknown as GuildConfigRow | undefined;
    return row ? fromRow(row) : defaultConfig(guildId);
  }

  listAll(): GuildConfig[] {
    const rows = this.db
      .prepare("SELECT guild_id, match_channel_id, match_feed_enabled, timezone FROM guild_config ORDER BY guild_id")
      .all() as unknown as GuildConfigRow[];
    return rows.map(fromRow);
  }

  listEnabled(): GuildConfig[] {
    return this.listAll().filter((config) => config.matchFeedEnabled && config.matchChannelId);
  }

  setMatchChannel(guildId: string, channelId: string | undefined): GuildConfig {
    return this.update(guildId, { matchChannelId: channelId });
  }

  setMatchFeed(guildId: string, enabled: boolean): GuildConfig {
    return this.update(guildId, { matchFeedEnabled: enabled });
  }

  setTimezone(guildId: string, timezone: string): GuildConfig {
    return this.update(guildId, { timezone });
  }

  close(): void {
    this.db.close();
  }

  private update(guildId: string, patch: Partial<Omit<GuildConfig, "guildId">>): GuildConfig {
    const current = this.get(guildId);
    const next: GuildConfig = {
      guildId,
      matchChannelId: patch.matchChannelId === undefined ? current.matchChannelId : patch.matchChannelId,
      matchFeedEnabled: patch.matchFeedEnabled ?? current.matchFeedEnabled,
      timezone: patch.timezone ?? current.timezone,
    };
    const now = Date.now();
    this.db
      .prepare(`
        INSERT INTO guild_config
          (guild_id, match_channel_id, match_feed_enabled, timezone, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(guild_id) DO UPDATE SET
          match_channel_id = excluded.match_channel_id,
          match_feed_enabled = excluded.match_feed_enabled,
          timezone = excluded.timezone,
          updated_at = excluded.updated_at
      `)
      .run(
        next.guildId,
        next.matchChannelId ?? null,
        next.matchFeedEnabled ? 1 : 0,
        next.timezone,
        now,
        now,
      );
    return next;
  }
}

function defaultConfig(guildId: string): GuildConfig {
  return {
    guildId,
    matchFeedEnabled: true,
    timezone: DEFAULT_TIMEZONE,
  };
}

function fromRow(row: GuildConfigRow): GuildConfig {
  return {
    guildId: row.guild_id,
    matchChannelId: row.match_channel_id ?? undefined,
    matchFeedEnabled: row.match_feed_enabled !== 0,
    timezone: row.timezone || DEFAULT_TIMEZONE,
  };
}
