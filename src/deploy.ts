import { REST, Routes, type RESTPostAPIApplicationCommandsJSONBody } from "discord.js";
import type { BotConfig } from "./config.js";
import { log } from "./log.js";

/**
 * Registers slash commands. With GUILD_ID set they appear instantly in that
 * server; otherwise they are registered globally, which Discord can take up to
 * an hour to propagate.
 */
export async function deployCommands(
  config: BotConfig,
  commands: RESTPostAPIApplicationCommandsJSONBody[],
): Promise<void> {
  const rest = new REST().setToken(config.discordToken);
  const route = config.guildId
    ? Routes.applicationGuildCommands(config.discordClientId, config.guildId)
    : Routes.applicationCommands(config.discordClientId);

  await rest.put(route, { body: commands });
  log(
    `Registered ${commands.length} slash command${commands.length === 1 ? "" : "s"} ` +
      (config.guildId ? `in guild ${config.guildId}` : "globally"),
  );
}
