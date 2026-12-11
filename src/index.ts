import { resolve } from "node:path";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { commandData, commands } from "./commands/index.js";
import { loadConfig } from "./config.js";
import { deployCommands } from "./deploy.js";
import { GameData } from "./game.js";
import { GuildConfigStore } from "./guilds.js";
import { log, logError } from "./log.js";
import { StatsCCClient } from "./statscc/client.js";
import { LinkStore } from "./store.js";
import { EventDedup } from "./webhooks/dedup.js";
import { startHttpServer } from "./http/server.js";

const config = loadConfig();
const api = new StatsCCClient(config.statsccApiKey);
const game = new GameData(api);
const links = new LinkStore(resolve(config.dataDir, "links.json"));
links.load();
const guilds = new GuildConfigStore(resolve(config.dataDir, "siegestats.db"));

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const context = { api, game, links, guilds, config };

client.once(Events.ClientReady, async (ready) => {
  log(`Logged in as ${ready.user.tag} (${ready.user.id})`);

  try {
    await game.ensure();
    log(`stats.cc config loaded (current season: ${game.currentSeason()})`);
  } catch (error) {
    logError("Could not load the stats.cc config at startup:", error);
  }

  if (config.autoDeployCommands) {
    try {
      await deployCommands(config, commandData);
    } catch (error) {
      logError("Could not register slash commands:", error);
    }
  }

  if (config.statsccWebhookSecret || config.apiEnabled) {
    if (config.statsccWebhookSecret && !config.matchChannelId) {
      log("MATCH_CHANNEL_ID is empty; verified webhook events will be ignored.");
    }
    startHttpServer({
      port: config.webhookPort,
      secret: config.statsccWebhookSecret,
      channelId: config.matchChannelId,
      client,
      game,
      links,
      guilds,
      dedup: new EventDedup(resolve(config.dataDir, "webhook-events.json")),
      api: config.apiEnabled ? { client: api, game } : undefined,
    });
  } else {
    log("Match feed and tracker API disabled (set API_ENABLED=true to serve the app).");
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = commands.find((entry) => entry.data.name === interaction.commandName);
  if (!command) return;
  await command.execute(interaction, context);
});

client.on(Events.Error, (error) => logError("Discord client error:", error));

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  log(`Received ${signal}; shutting down.`);
  try {
    await client.destroy();
  } catch {
    // Client was already gone.
  }
  try {
    guilds.close();
  } catch {
    // The database was already closed.
  }
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

await client.login(config.discordToken);
