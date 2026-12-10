import { commandData } from "./commands/index.js";
import { loadConfig } from "./config.js";
import { deployCommands } from "./deploy.js";

const config = loadConfig();
await deployCommands(config, commandData);
