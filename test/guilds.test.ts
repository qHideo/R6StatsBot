import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { DEFAULT_TIMEZONE, GuildConfigStore } from "../src/guilds.js";

test("guild config defaults, updates and persists", () => {
  const dir = mkdtempSync(join(tmpdir(), "siegestats-guilds-"));
  const path = join(dir, "siegestats.db");
  try {
    const store = new GuildConfigStore(path);
    const initial = store.get("123");
    assert.equal(initial.guildId, "123");
    assert.equal(initial.matchChannelId, undefined);
    assert.equal(initial.matchFeedEnabled, true);
    assert.equal(initial.timezone, DEFAULT_TIMEZONE);
    assert.deepEqual(store.listAll(), []);

    store.setMatchChannel("123", "456");
    store.setTimezone("123", "America/New_York");
    const enabled = store.listEnabled();
    assert.equal(enabled.length, 1);
    assert.equal(enabled[0]?.matchChannelId, "456");

    store.setMatchFeed("123", false);
    assert.deepEqual(store.listEnabled(), []);
    store.close();

    const reopened = new GuildConfigStore(path);
    const saved = reopened.get("123");
    assert.equal(saved.matchChannelId, "456");
    assert.equal(saved.matchFeedEnabled, false);
    assert.equal(saved.timezone, "America/New_York");
    reopened.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
