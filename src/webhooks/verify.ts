import { createHmac, timingSafeEqual } from "node:crypto";
import type { StatsCCEvent } from "../statscc/types.js";

const TOLERANCE_SECONDS = 5 * 60;

/** The endpoint's secret is misconfigured (empty or not base64). */
export class WebhookConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookConfigError";
  }
}

/** The request is not a valid, fresh, correctly signed stats.cc delivery. */
export class WebhookVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookVerificationError";
  }
}

type HeaderValue = string | string[] | undefined;

function header(headers: Record<string, HeaderValue>, name: string): string | undefined {
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return direct[0];
  return direct;
}

function secretKey(secret: string): Buffer {
  const encoded = secret.replace(/^whsec_/, "");
  if (encoded.length === 0) throw new WebhookConfigError("Webhook secret is empty");
  const key = Buffer.from(encoded, "base64");
  if (key.length === 0) throw new WebhookConfigError("Webhook secret is not valid base64");
  return key;
}

/**
 * Standard Webhooks verification, as stats.cc documents it:
 * HMAC-SHA256 over `{webhook-id}.{webhook-timestamp}.{raw body}`, keyed by the
 * base64 secret, compared in constant time against every `v1` entry.
 */
export function verifyStatsccWebhook(
  payload: Buffer,
  headers: Record<string, HeaderValue>,
  secret: string,
  nowSeconds: number = Date.now() / 1000,
): StatsCCEvent {
  const id = header(headers, "webhook-id");
  const timestamp = header(headers, "webhook-timestamp");
  const signatures = header(headers, "webhook-signature");
  if (!id || !timestamp || !signatures) {
    throw new WebhookVerificationError("Missing a webhook header");
  }

  const seconds = Number(timestamp);
  if (!Number.isInteger(seconds) || Math.abs(nowSeconds - seconds) > TOLERANCE_SECONDS) {
    throw new WebhookVerificationError("Webhook timestamp outside the tolerance");
  }

  const key = secretKey(secret);
  const signed = Buffer.concat([Buffer.from(`${id}.${timestamp}.`), payload]);
  const expected = createHmac("sha256", key).update(signed).digest();

  for (const entry of signatures.split(/\s+/)) {
    const separator = entry.indexOf(",");
    if (separator === -1) continue;
    const version = entry.slice(0, separator);
    const value = entry.slice(separator + 1);
    if (version !== "v1" || value.length === 0) continue;

    let received: Buffer;
    try {
      received = Buffer.from(value, "base64");
    } catch {
      continue;
    }
    if (received.length === expected.length && timingSafeEqual(received, expected)) {
      try {
        return JSON.parse(payload.toString("utf8")) as StatsCCEvent;
      } catch {
        throw new WebhookVerificationError("Webhook body is not valid JSON");
      }
    }
  }

  throw new WebhookVerificationError("No webhook signature matches");
}

/** Test/helper: produce the signature stats.cc would send. */
export function signWebhook(
  payload: Buffer | string,
  id: string,
  timestampSeconds: number,
  secret: string,
): string {
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const signed = Buffer.concat([Buffer.from(`${id}.${timestampSeconds}.`), body]);
  return createHmac("sha256", secretKey(secret)).update(signed).digest("base64");
}
