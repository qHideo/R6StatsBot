import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { LinkStore } from "../src/store.js";

test("link records default to match DMs on and persist the opt-out", () => {
  const dir = mkdtempSync(join(tmpdir(), "siegestats-links-"));
  const path = join(dir, "links.json");
  try {
    const store = new LinkStore(path);
    store.load();
    store.link({
      discordId: "111",
      platform: "pc",
      username: "Tester",
      profileId: "profile-1",
      linkedAt: new Date().toISOString(),
    });
    assert.equal(store.get("111")?.notifyOnMatch, true);

    const updated = store.setNotify("111", false);
    assert.equal(updated?.notifyOnMatch, false);
    assert.equal(store.findManyByProfileIds(["profile-1"]).length, 1);

    const reopened = new LinkStore(path);
    reopened.load();
    assert.equal(reopened.get("111")?.notifyOnMatch, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
