import type {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from "discord.js";
import type { BotConfig } from "../config.js";
import type { GameData } from "../game.js";
import type { GuildConfigStore } from "../guilds.js";
import type { StatsCCClient } from "../statscc/client.js";
import type { LinkStore } from "../store.js";

export interface CommandContext {
  api: StatsCCClient;
  game: GameData;
  links: LinkStore;
  guilds: GuildConfigStore;
  config: BotConfig;
}

export type CommandBuilder =
  | SlashCommandBuilder
  | SlashCommandOptionsOnlyBuilder
  | SlashCommandSubcommandsOnlyBuilder;

export interface Command {
  data: CommandBuilder;
  execute(interaction: ChatInputCommandInteraction, context: CommandContext): Promise<void>;
}
