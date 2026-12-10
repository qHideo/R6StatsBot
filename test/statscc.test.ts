import assert from "node:assert/strict";
import test from "node:test";
import { StatsCCClient, StatsCCError } from "../src/statscc/client.js";

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

test("sends the key, the query and the user agent", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const client = new StatsCCClient("scc_sk_test", {
    sleep: async () => {},
    fetchImpl: async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} });
      return jsonResponse(200, { id: "x" });
    },
  });

  const profile = await client.getProfileByUsername("pc", "Nordwind");
  assert.deepEqual(profile, { id: "x" });
  assert.equal(calls.length, 1);
  assert.ok(calls[0]!.url.startsWith("https://api.stats.cc/siege/v2/profiles/pc/Nordwind?"));
  assert.ok(calls[0]!.url.includes("increment_views=false"));
  const headers = calls[0]!.init.headers as Record<string, string>;
  assert.equal(headers["x-api-key"], "scc_sk_test");
});

test("retries a rate-limited request after Retry-After", async () => {
  let calls = 0;
  const waits: number[] = [];
  const client = new StatsCCClient("scc_sk_test", {
    sleep: async (ms) => {
      waits.push(ms);
    },
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) {
        return jsonResponse(429, { kind: "rate_limited", message: "Too many requests" }, {
          "retry-after": "0.05",
        });
      }
      return jsonResponse(200, { ok: true });
    },
  });

  const result = await client.getProfile("abc");
  assert.deepEqual(result, { ok: true });
  assert.equal(calls, 2);
  assert.deepEqual(waits, [50]);
});

test("does not retry a quota_exceeded answer", async () => {
  let calls = 0;
  const client = new StatsCCClient("scc_sk_test", {
    sleep: async () => {},
    fetchImpl: async () => {
      calls += 1;
      return jsonResponse(429, {
        kind: "quota_exceeded",
        message: "Quota exceeded",
        request_id: "req_123",
      });
    },
  });

  await assert.rejects(
    () => client.getProfile("abc"),
    (error: unknown) =>
      error instanceof StatsCCError &&
      error.kind === "quota_exceeded" &&
      error.status === 429 &&
      error.requestId === "req_123",
  );
  assert.equal(calls, 1);
});

test("retries 5xx up to the attempt limit, then throws", async () => {
  let calls = 0;
  const client = new StatsCCClient("scc_sk_test", {
    sleep: async () => {},
    fetchImpl: async () => {
      calls += 1;
      return jsonResponse(500, { kind: "internal", message: "Internal server error" });
    },
  });

  await assert.rejects(
    () => client.getProfile("abc"),
    (error: unknown) => error instanceof StatsCCError && error.kind === "internal",
  );
  assert.equal(calls, 3);
});

test("turns a transport failure into a network error", async () => {
  const client = new StatsCCClient("scc_sk_test", {
    sleep: async () => {},
    fetchImpl: async () => {
      throw new Error("connection reset");
    },
  });

  await assert.rejects(
    () => client.getProfile("abc"),
    (error: unknown) => error instanceof StatsCCError && error.kind === "network" && error.status === 0,
  );
});

test("sends the webhook subscribe body as JSON on PUT", async () => {
  let captured: RequestInit | undefined;
  const client = new StatsCCClient("scc_sk_test", {
    sleep: async () => {},
    fetchImpl: async (_input, init) => {
      captured = init;
      return jsonResponse(200, {});
    },
  });

  await client.addWebhookProfiles("wh_1", ["profile-1"]);
  assert.equal(captured?.method, "PUT");
  assert.deepEqual(JSON.parse(String(captured?.body)), { profile_ids: ["profile-1"] });
  assert.equal(
    (captured?.headers as Record<string, string>)["content-type"],
    "application/json",
  );
});
