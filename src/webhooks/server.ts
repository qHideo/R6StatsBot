import { createServer, type IncomingMessage, type Server } from "node:http";
import type { Client } from "discord.js";
import { matchEndedEmbed, type LinkedPlayer } from "../format.js";
import type { GameData } from "../game.js";
import { log, logError } from "../log.js";
import type {
  MatchEndedEvent,
  MatchEndedEventData,
  StatsCCEvent,
} from "../statscc/types.js";
import type { LinkStore } from "../store.js";
import type { EventDedup } from "./dedup.js";
import { WebhookConfigError, WebhookVerificationError, verifyStatsccWebhook } from "./verify.js";

const MAX_BODY_BYTES = 1_000_000;

export interface WebhookServerOptions {
  port: number;
  secret: string;
  channelId?: string;
  client: Client;
  game: GameData;
  links: LinkStore;
  dedup: EventDedup;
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

/**
 * Public webhook endpoint for stats.cc. Delivery signature is verified before
 * anything is trusted; the response is sent immediately and the Discord post
 * happens on a queue, so a slow Discord never fails a delivery.
 */
export function startWebhookServer(options: WebhookServerOptions): Server {
  let queue: Promise<void> = Promise.resolve();

  const enqueue = (event: StatsCCEvent): void => {
    queue = queue
      .then(() => processEvent(event, options))
      .catch((error) => logError("Webhook processing failed:", error));
  };

  const server = createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/health") {
      response.writeHead(200, { "content-type": "text/plain" }).end("ok");
      return;
    }
    if (request.method !== "POST" || request.url !== "/webhooks/statscc") {
      response.writeHead(404).end();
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
    log(`Webhook server listening on :${options.port} (POST /webhooks/statscc)`);
  });
  server.on("error", (error) => logError("Webhook server error:", error));

  return server;
}

async function processEvent(event: StatsCCEvent, options: WebhookServerOptions): Promise<void> {
  if (event.type !== "match.ended") return;

  const data = event.data as MatchEndedEventData;
  const linked = options.links.findManyByProfileIds(data.profiles.map((player) => player.profile_id));
  if (linked.length === 0) return;

  if (!options.channelId) {
    log("Match feed has linked players but MATCH_CHANNEL_ID is not set; skipping post.");
    return;
  }

  let channel;
  try {
    channel = await options.client.channels.fetch(options.channelId);
  } catch (error) {
    logError(`Could not fetch match feed channel ${options.channelId}:`, error);
    return;
  }
  if (!channel || !channel.isSendable()) {
    logError(`Match feed channel ${options.channelId} is not a sendable channel.`);
    return;
  }

  const players: LinkedPlayer[] = linked.map((record) => ({
    discordId: record.discordId,
    profileId: record.profileId,
  }));

  await channel.send({
    embeds: [matchEndedEmbed(event as MatchEndedEvent, players, options.game)],
    allowedMentions: { users: players.map((player) => player.discordId) },
  });
}
