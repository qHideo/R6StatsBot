import assert from "node:assert/strict";
import test from "node:test";
import { commandData } from "../src/commands/index.js";

interface OptionLike {
  required?: boolean;
  options?: OptionLike[];
  name: string;
}

/** Discord rejects a required option placed after an optional one. */
function assertOptionOrder(command: string, options: OptionLike[]): void {
  let seenOptional = false;
  for (const option of options) {
    if (option.required) {
      assert.ok(!seenOptional, `${command}: required option "${option.name}" comes after an optional one`);
    } else {
      seenOptional = true;
    }
    if (option.options) assertOptionOrder(`${command} ${option.name}`, option.options);
  }
}

test("slash command options satisfy Discord's ordering rules", () => {
  for (const command of commandData) {
    assertOptionOrder(command.name, (command.options ?? []) as OptionLike[]);
  }
});

test("all expected commands are registered", () => {
  const names = commandData.map((command) => command.name).sort();
  assert.deepEqual(names, [
    "ban",
    "compare",
    "config",
    "help",
    "leaderboard",
    "link",
    "operators",
    "recent",
    "stats",
  ]);
});
