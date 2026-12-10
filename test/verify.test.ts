import assert from "node:assert/strict";
import test from "node:test";
import {
  signWebhook,
  verifyStatsccWebhook,
  WebhookConfigError,
  WebhookVerificationError,
} from "../src/webhooks/verify.js";
import { sampleMatchEndedEvent } from "../src/fixtures.js";

const SECRET = `whsec_${Buffer.from("0123456789abcdef0123456789abcdef").toString("base64")}`;
const NOW = 1_800_000_000;

function body(): Buffer {
  return Buffer.from(JSON.stringify(sampleMatchEndedEvent));
}

function headers(payload: Buffer, id = sampleMatchEndedEvent.id, at = NOW) {
  return {
    "webhook-id": id,
    "webhook-timestamp": String(at),
    "webhook-signature": `v1,${signWebhook(payload, id, at, SECRET)}`,
  };
}

test("accepts a correctly signed delivery", () => {
  const payload = body();
  const event = verifyStatsccWebhook(payload, headers(payload), SECRET, NOW);
  assert.equal(event.type, "match.ended");
  assert.equal(event.id, sampleMatchEndedEvent.id);
});

test("rejects a changed body", () => {
  const payload = body();
  const signed = headers(payload);
  const tampered = Buffer.from(payload.toString("utf8").replace('"kills":9', '"kills":10'));
  assert.notEqual(tampered.toString(), payload.toString());
  assert.throws(
    () => verifyStatsccWebhook(tampered, signed, SECRET, NOW),
    WebhookVerificationError,
  );
});

test("rejects an old timestamp", () => {
  const payload = body();
  assert.throws(
    () => verifyStatsccWebhook(payload, headers(payload), SECRET, NOW + 301),
    WebhookVerificationError,
  );
});

test("rejects missing headers", () => {
  const payload = body();
  assert.throws(
    () => verifyStatsccWebhook(payload, {}, SECRET, NOW),
    WebhookVerificationError,
  );
});

test("rejects another secret", () => {
  const payload = body();
  const other = `whsec_${Buffer.from("ffffffffffffffffffffffffffffffff").toString("base64")}`;
  assert.throws(
    () => verifyStatsccWebhook(payload, headers(payload), other, NOW),
    WebhookVerificationError,
  );
});

test("treats an empty secret as configuration, not a bad request", () => {
  const payload = body();
  assert.throws(
    () => verifyStatsccWebhook(payload, headers(payload), "", NOW),
    WebhookConfigError,
  );
});
