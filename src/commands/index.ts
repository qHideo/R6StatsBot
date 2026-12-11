import { banCommand } from "./ban.js";
import { compareCommand } from "./compare.js";
import { configCommand } from "./config.js";
import { helpCommand } from "./help.js";
import { leaderboardCommand } from "./leaderboard.js";
import { linkCommand } from "./link.js";
import { operatorsCommand } from "./operators.js";
import { recentCommand } from "./recent.js";
import { statsCommand } from "./stats.js";
import type { Command } from "./types.js";

export const commands: Command[] = [
  statsCommand,
  recentCommand,
  compareCommand,
  operatorsCommand,
  banCommand,
  leaderboardCommand,
  linkCommand,
  configCommand,
  helpCommand,
];

export const commandData = commands.map((command) => command.data.toJSON());
