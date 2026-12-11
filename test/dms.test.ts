import assert from "node:assert/strict";
import test from "node:test";
import { EmbedBuilder, type Client } from "discord.js";
import { sendMatchUpdateDms } from "../src/http/server.js";
import type { LinkRecord } from "../src/store.js";

function record(discordId: string, notifyOnMatch: boolean): LinkRecord {
  return {
    discordId,
    platform: "pc",
    username: `user-${discordId}`,
    profileId: `profile-${discordId}`,
    linkedAt: new Date().toISOString(),
    notifyOnMatch,
  };
}

function fakeClient(failFor: string | undefined, sent: string[]): Pick<Client, "users"> {
  return {
    users: {
      fetch: async (id: string) => {
        if (id === failFor) throw new Error("DMs closed");
        return {
          send: async () => {
            sent.push(id);
          },
        };
      },
    },
  } as unknown as Pick<Client, "users">;
}

test("match DMs skip users who opted out", async () => {
  const sent: string[] = [];
  await sendMatchUpdateDms(
    fakeClient(undefined, sent),
    [record("1", true), record("2", false)],
    new EmbedBuilder().setTitle("Match"),
  );
  assert.deepEqual(sent, ["1"]);
});

test("a failed DM does not stop the remaining users", async () => {
  const sent: string[] = [];
  await sendMatchUpdateDms(
    fakeClient("2", sent),
    [record("1", true), record("2", true), record("3", true)],
    new EmbedBuilder().setTitle("Match"),
  );
  assert.deepEqual(sent, ["1", "3"]);
});
