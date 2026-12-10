import assert from "node:assert/strict";
import test from "node:test";
import { clientIdFromToken } from "../src/config.js";

test("derives the application id from a bot token", () => {
  const id = "123456789012345678";
  const token = `${Buffer.from(id).toString("base64")}.abc.def`;
  assert.equal(clientIdFromToken(token), id);
});

test("ignores a token without a numeric first segment", () => {
  assert.equal(clientIdFromToken("not-a-token"), undefined);
  assert.equal(clientIdFromToken(""), undefined);
});
