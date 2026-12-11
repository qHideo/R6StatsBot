import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Client, EmbedBuilder } from "discord.js";
import { matchEndedEmbed, type LinkedPlayer } from "../format.js";
import type { GameData } from "../game.js";
import { log, logError } from "../log.js";
import { StatsCCError, type StatsCCClient } from "../statscc/client.js";
import type {
  MatchEndedEvent,
  MatchEndedEventData,
  StatsCCEvent,
} from "../statscc/types.js";
import type { GuildConfigStore } from "../guilds.js";
import type { LinkRecord, LinkStore } from "../store.js";
import type { EventDedup } from "../webhooks/dedup.js";
import {
  WebhookConfigError,
  WebhookVerificationError,
  verifyStatsccWebhook,
} from "../webhooks/verify.js";

const MAX_BODY_BYTES = 1_000_000;
const RATE_LIMIT_PER_MINUTE = 60;
const RATE_WINDOW_MS = 60_000;
const DASHBOARD_FILE = fileURLToPath(new URL("../../public/index.html", import.meta.url));
const DASHBOARD_CACHE_MS = 30_000;

let dashboardCache: { body: Buffer; at: number } | null = null;

async function readDashboard(): Promise<Buffer> {
  const now = Date.now();
  if (dashboardCache && now - dashboardCache.at < DASHBOARD_CACHE_MS) {
    return dashboardCache.body;
  }
  const body = await readFile(DASHBOARD_FILE);
  dashboardCache = { body, at: now };
  return body;
}

export interface ApiOptions {
  client: StatsCCClient;
  game: GameData;
}

export interface HttpServerOptions {
  port: number;
  /** Omit to serve the tracker API only. */
  secret?: string;
  channelId?: string;
  client: Client;
  game: GameData;
  links: LinkStore;
  guilds: GuildConfigStore;
  dedup: EventDedup;
  api?: ApiOptions;
}

class BodyTooLargeError extends Error {}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new BodyTooLargeError();
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

function headerRecord(request: IncomingMessage): Record<string, string | string[] | undefined> {
  return request.headers;
}

// ---- Tracker API ------------------------------------------------------

interface CacheEntry {
  expires: number;
  value: unknown;
}

const cache = new Map<string, CacheEntry>();
const rateBuckets = new Map<string, { count: number; reset: number }>();

async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await load();
  cache.set(key, { expires: Date.now() + ttlMs, value });
  return value;
}

function rateLimited(address: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(address);
  if (!bucket || bucket.reset <= now) {
    rateBuckets.set(address, { count: 1, reset: now + RATE_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_LIMIT_PER_MINUTE;
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type",
    "cache-control": "no-store",
  });
  response.end(payload);
}

function upstreamError(response: ServerResponse, error: unknown): void {
  if (error instanceof StatsCCError) {
    const status = error.status >= 400 && error.status < 600 ? error.status : 502;
    sendJson(response, status, {
      error: error.kind,
      message: error.message,
      request_id: error.requestId,
    });
    return;
  }
  logError("API request failed:", error);
  sendJson(response, 500, { error: "internal", message: "Internal server error" });
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function handleApi(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  api: ApiOptions,
): Promise<void> {
  const address = request.socket.remoteAddress ?? "unknown";
  if (rateLimited(address)) {
    sendJson(response, 429, { error: "rate_limited", message: "Too many requests" });
    return;
  }

  const parts = url.pathname.split("/").filter(Boolean).map(decode);
  // ["api", ...]
  const route = parts[1];
  const { client, game } = api;

  try {
    if (route === "health") {
      sendJson(response, 200, { ok: true });
      return;
    }

    if (route === "config") {
      await game.ensure();
      sendJson(response, 200, game.getConfig());
      return;
    }

    if (route === "profile") {
      // /api/profile/{platform}/{username}  -> length 4
      // /api/profile/{profile_id}           -> length 3
      // /api/profile/{id}/matches|operators -> length 5
      if (parts.length === 4) {
        const platform = parts[2]!;
        const username = parts[3]!;
        const profile = await cached(
          `profile:${platform.toLowerCase()}:${username.toLowerCase()}`,
          60_000,
          () => client.getProfileByUsername(platform, username),
        );
        sendJson(response, 200, profile);
        return;
      }

      if (parts.length === 3) {
        const profile = await cached(`profile-id:${parts[2]}`, 60_000, () =>
          client.getProfile(parts[2]!),
        );
        sendJson(response, 200, profile);
        return;
      }

      if (parts.length === 5) {
        const profileId = parts[2]!;
        const leafName = parts[4]!;
        if (leafName === "matches") {
          const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 5), 1), 20);
          const matches = await cached(`matches:${profileId}:${limit}`, 45_000, () =>
            client.getProfileMatches(profileId, { limit, playlist: "ranked" }),
          );
          sendJson(response, 200, matches);
          return;
        }
        if (leafName === "operators") {
          const operators = await cached(`operators:${profileId}`, 300_000, () =>
            client.getProfileOperators(profileId),
          );
          sendJson(response, 200, operators);
          return;
        }
        if (leafName === "sessions") {
          const playlist = url.searchParams.get("playlist") ?? "ranked";
          const sessions = await cached(`sessions:${profileId}:${playlist}`, 60_000, () =>
            client.getProfileSessions(profileId, { playlist }),
          );
          sendJson(response, 200, sessions);
          return;
        }
        if (leafName === "summary") {
          const playlist = url.searchParams.get("playlist") ?? "ranked";
          const start = url.searchParams.get("start_date") ?? undefined;
          const end = url.searchParams.get("end_date") ?? undefined;
          const summary = await cached(
            `summary:${profileId}:${playlist}:${start ?? ""}:${end ?? ""}`,
            60_000,
            () => client.getProfileSummary(profileId, { playlist, start_date: start, end_date: end }),
          );
          sendJson(response, 200, summary);
          return;
        }
      }

      sendJson(response, 404, { error: "not_found", message: "Unknown profile route" });
      return;
    }

    if (route === "compare") {
      const platform = url.searchParams.get("platform") ?? "pc";
      const a = url.searchParams.get("a");
      const b = url.searchParams.get("b");
      if (!a || !b) {
        sendJson(response, 400, { error: "bad_request", message: "a and b are required" });
        return;
      }
      const [first, second] = await Promise.all([
        cached(`profile:${platform.toLowerCase()}:${a.toLowerCase()}`, 60_000, () =>
          client.getProfileByUsername(platform, a),
        ),
        cached(`profile:${platform.toLowerCase()}:${b.toLowerCase()}`, 60_000, () =>
          client.getProfileByUsername(platform, b),
        ),
      ]);
      sendJson(response, 200, { a: first, b: second });
      return;
    }

    if (route === "leaderboard") {
      const stat = url.searchParams.get("stat") ?? "rp";
      const platform = url.searchParams.get("platform") ?? "all";
      const allowedStats = ["rp", "wins", "losses", "abandons", "kills", "deaths"];
      const allowedPlatforms = ["all", "pc", "console"];
      if (!allowedStats.includes(stat) || !allowedPlatforms.includes(platform)) {
        sendJson(response, 400, { error: "bad_request", message: "Unsupported stat or platform" });
        return;
      }
      await game.ensure();
      const board = await cached(`leaderboard:${stat}:${platform}`, 120_000, () =>
        client.getRankedLeaderboard({
          stat: stat as "rp",
          platform: platform as "all",
          season: game.currentSeason(),
          perPage: 10,
        }),
      );
      sendJson(response, 200, board);
      return;
    }

    if (route === "match") {
      const matchId = parts[2];
      if (!matchId) {
        sendJson(response, 400, { error: "bad_request", message: "Missing match id" });
        return;
      }
      const match = await cached(`match:${matchId}`, 300_000, () => client.getMatch(matchId));
      sendJson(response, 200, match);
      return;
    }

    sendJson(response, 404, { error: "not_found", message: "Unknown API route" });
  } catch (error) {
    upstreamError(response, error);
  }
}

/**
 * One HTTP server for the stats.cc webhook and the tracker API. The webhook
 * route is only live when a signing secret is configured; the API route is
 * only live when `apiEnabled` is set.
 */
export function startHttpServer(options: HttpServerOptions): Server {
  let queue: Promise<void> = Promise.resolve();

  const enqueue = (event: StatsCCEvent): void => {
    queue = queue
      .then(() => processEvent(event, options))
      .catch((error) => logError("Webhook processing failed:", error));
  };

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");

    if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
      response.writeHead(204, {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "content-type",
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/health") {
      response.writeHead(200, { "content-type": "text/plain" }).end("ok");
      return;
    }

    if (request.method === "GET" && url.pathname === "/favicon.ico") {
      response.writeHead(204).end();
      return;
    }

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      try {
        const body = await readDashboard();
        response
          .writeHead(200, {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-cache",
          })
          .end(body);
      } catch {
        response
          .writeHead(503, { "content-type": "text/plain; charset=utf-8" })
          .end("The dashboard file is missing. Upload public/index.html.");
      }
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      if (!options.api) {
        response.writeHead(404).end();
        return;
      }
      await handleApi(request, response, url, options.api);
      return;
    }

    if (url.pathname !== "/webhooks/statscc") {
      response.writeHead(404).end();
      return;
    }
    if (!options.secret) {
      response.writeHead(404).end();
      return;
    }
    if (request.method !== "POST") {
      response.writeHead(405).end();
      return;
    }

    let body: Buffer;
    try {
      body = await readBody(request);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        response.writeHead(413).end();
        request.destroy();
        return;
      }
      logError("Could not read webhook body:", error);
      response.writeHead(400).end();
      return;
    }

    let event: StatsCCEvent;
    try {
      event = verifyStatsccWebhook(body, headerRecord(request), options.secret);
    } catch (error) {
      if (error instanceof WebhookConfigError) {
        logError("Webhook secret is misconfigured:", error.message);
        response.writeHead(500).end();
        return;
      }
      if (error instanceof WebhookVerificationError) {
        log("Rejected webhook delivery:", error.message);
        response.writeHead(400).end();
        return;
      }
      throw error;
    }

    if (options.dedup.has(event.id)) {
      response.writeHead(204).end();
      return;
    }
    options.dedup.add(event.id);

    response.writeHead(204).end();
    enqueue(event);
  });

  server.listen(options.port, () => {
    const features = [
      options.api ? "tracker API" : null,
      options.secret ? "stats.cc webhook" : null,
    ].filter(Boolean);
    log(`HTTP server on :${options.port} (${features.join(", ") || "health only"})`);
  });
  server.on("error", (error) => logError("HTTP server error:", error));

  return server;
}

/** Sends one match card per linked user who has DMs enabled. Failures are isolated. */
export async function sendMatchUpdateDms(
  client: Pick<Client, "users">,
  linked: LinkRecord[],
  embed: EmbedBuilder,
): Promise<void> {
  for (const record of linked) {
    if (record.notifyOnMatch === false) continue;
    try {
      const user = await client.users.fetch(record.discordId);
      await user.send({ embeds: [embed] });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      log(`Could not DM match update to ${record.discordId}: ${reason}`);
    }
  }
}

async function processEvent(event: StatsCCEvent, options: HttpServerOptions): Promise<void> {
  if (event.type !== "match.ended") return;

  const data = event.data as MatchEndedEventData;
  const linked = options.links.findManyByProfileIds(data.profiles.map((player) => player.profile_id));
  if (linked.length === 0) return;

  const players: LinkedPlayer[] = linked.map((record) => ({
    discordId: record.discordId,
    profileId: record.profileId,
  }));
  const embed = matchEndedEmbed(event as MatchEndedEvent, players, options.game);

  // Match-update DMs are independent of channel routing, so a linked user still
  // gets their result before a server has configured /config match-channel.
  await sendMatchUpdateDms(options.client, linked, embed);

  // Once a guild saves /config, per-guild settings win. The env channel is a
  // legacy fallback for a bot that has not been configured through Discord yet.
  const guildConfigs = options.guilds.listAll();
  let targets: string[];
  if (guildConfigs.length > 0) {
    targets = guildConfigs
      .filter((guild) => guild.matchFeedEnabled && guild.matchChannelId)
      .map((guild) => guild.matchChannelId as string);
    if (targets.length === 0) {
      log("Match feed is configured for guilds but no guild has an enabled channel; DMs were still sent.");
      return;
    }
  } else if (options.channelId) {
    targets = [options.channelId];
  } else {
    log("Match feed has linked players but no guild channel or MATCH_CHANNEL_ID is set; DMs were still sent.");
    return;
  }

  for (const channelId of new Set(targets)) {
    try {
      const channel = await options.client.channels.fetch(channelId);
      if (!channel || !channel.isSendable()) {
        logError(`Match feed channel ${channelId} is not a sendable channel.`);
        continue;
      }
      await channel.send({
        embeds: [embed],
        allowedMentions: { users: players.map((player) => player.discordId) },
      });
    } catch (error) {
      logError(`Could not post match feed to ${channelId}:`, error);
    }
  }
}
