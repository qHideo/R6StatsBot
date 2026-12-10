import type {
  ConfigEntity,
  FullProfileEntity,
  LeaderboardEntity,
  MatchDetailsEntity,
  PaginatedEntity,
  PlatformSlug,
  ProfileMatchEntity,
  ProfileOperatorStatsEntity,
  ProfileSummaryEntity,
  RankedSeasonSessionEntity,
  SearchProfileEntity,
  SeasonModeRecordEntity,
  StatsCCEvent,
  WebhookEntity,
} from "./types.js";

const BASE_URL = "https://api.stats.cc/siege";

export type FetchLike = typeof fetch;

export interface StatsCCClientOptions {
  fetchImpl?: FetchLike;
  /** Used between retries; replaceable so tests don't sleep. */
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  maxAttempts?: number;
  userAgent?: string;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
}

/** An error answer from stats.cc, or a transport failure. */
export class StatsCCError extends Error {
  constructor(
    /** The API's `kind` (unknown_profile, rate_limited, ...), or `network`. */
    readonly kind: string,
    readonly status: number,
    message: string,
    readonly requestId?: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "StatsCCError";
  }
}

interface ErrorBody {
  kind?: string;
  message?: string;
  request_id?: string;
}

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const url = new URL(BASE_URL + path);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

function backoffMs(attempt: number): number {
  // 500ms, 1s, 2s with jitter, as the docs recommend.
  const base = 500 * 2 ** (attempt - 1);
  return Math.round(base * (0.75 + Math.random() * 0.25));
}

function retryAfterMs(seconds: number | undefined): number | undefined {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return undefined;
  return Math.ceil(seconds * 1000);
}

async function readErrorBody(response: Response): Promise<ErrorBody> {
  try {
    return (await response.json()) as ErrorBody;
  } catch {
    return {};
  }
}

/**
 * Small client for https://api.stats.cc/siege.
 *
 * Retries `429 rate_limited`, 5xx and connection failures (never
 * `429 quota_exceeded`), and surfaces the API's error `kind` so commands can
 * explain what went wrong.
 */
export class StatsCCClient {
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly timeoutMs: number;
  private readonly maxAttempts: number;
  private readonly userAgent: string;

  constructor(
    private readonly apiKey: string,
    options: StatsCCClientOptions = {},
  ) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxAttempts = options.maxAttempts ?? 3;
    this.userAgent = options.userAgent ?? "R6StatsBot/0.1";
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = "GET", query, body } = options;
    const url = buildUrl(path, query);
    const headers: Record<string, string> = {
      "x-api-key": this.apiKey,
      accept: "application/json",
      "user-agent": this.userAgent,
    };
    if (body !== undefined) headers["content-type"] = "application/json";

    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await this.fetchImpl(url, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
      } catch (error) {
        if (attempt < this.maxAttempts) {
          await this.sleep(backoffMs(attempt));
          continue;
        }
        const detail = error instanceof Error ? error.message : String(error);
        throw new StatsCCError("network", 0, `Could not reach stats.cc: ${detail}`);
      }

      if (response.ok) {
        if (response.status === 204) return undefined as T;
        return (await response.json()) as T;
      }

      const errorBody = await readErrorBody(response);
      const kind = errorBody.kind ?? `http_${response.status}`;
      const retryAfter = Number(response.headers.get("retry-after"));
      const error = new StatsCCError(
        kind,
        response.status,
        errorBody.message ?? `stats.cc answered ${response.status}`,
        errorBody.request_id,
        Number.isFinite(retryAfter) ? retryAfter : undefined,
      );

      const retryable =
        attempt < this.maxAttempts &&
        (response.status >= 500 || (response.status === 429 && kind === "rate_limited"));
      if (retryable) {
        const wait = retryAfterMs(error.retryAfterSeconds) ?? backoffMs(attempt);
        await this.sleep(wait);
        continue;
      }

      throw error;
    }
  }

  // ---- Reference data -------------------------------------------------

  getConfig(): Promise<ConfigEntity> {
    return this.request<ConfigEntity>("/v2/config");
  }

  // ---- Profiles -------------------------------------------------------

  getProfileByUsername(platform: PlatformSlug | string, username: string): Promise<FullProfileEntity> {
    return this.request<FullProfileEntity>(
      `/v2/profiles/${encodeURIComponent(platform)}/${encodeURIComponent(username)}`,
      { query: { increment_views: false } },
    );
  }

  getProfile(profileId: string): Promise<FullProfileEntity> {
    return this.request<FullProfileEntity>(`/v2/profiles/${encodeURIComponent(profileId)}`, {
      query: { increment_views: false },
    });
  }

  getProfileMatches(
    profileId: string,
    options: {
      season?: string;
      playlist?: string;
      map?: string;
      datacenter?: string;
      before?: string;
      after?: string;
      limit?: number;
    } = {},
  ): Promise<ProfileMatchEntity[]> {
    return this.request<ProfileMatchEntity[]>(
      `/v2/profiles/${encodeURIComponent(profileId)}/matches`,
      {
        query: {
          season: options.season,
          playlist: options.playlist,
          map: options.map,
          datacenter: options.datacenter,
          before: options.before,
          after: options.after,
          limit: options.limit,
        },
      },
    );
  }

  getProfileOperators(
    profileId: string,
    options: { season?: string; playlist?: string; map?: string } = {},
  ): Promise<ProfileOperatorStatsEntity[]> {
    return this.request<ProfileOperatorStatsEntity[]>(
      `/v2/profiles/${encodeURIComponent(profileId)}/operators`,
      { query: options },
    );
  }

  getProfileSessions(
    profileId: string,
    options: { playlist?: string } = {},
  ): Promise<RankedSeasonSessionEntity[]> {
    return this.request<RankedSeasonSessionEntity[]>(
      `/v2/profiles/${encodeURIComponent(profileId)}/sessions`,
      { query: options },
    );
  }

  getProfileSummary(
    profileId: string,
    options: { playlist?: string; start_date?: string; end_date?: string } = {},
  ): Promise<ProfileSummaryEntity> {
    return this.request<ProfileSummaryEntity>(
      `/v2/profiles/${encodeURIComponent(profileId)}/summary`,
      { query: options },
    );
  }

  getMatch(matchId: string): Promise<MatchDetailsEntity> {
    return this.request<MatchDetailsEntity>(`/v2/matches/${encodeURIComponent(matchId)}`);
  }

  searchProfiles(
    username: string,
    platform: PlatformSlug | string,
    options: { includeAliases?: boolean; force?: boolean; limit?: number } = {},
  ): Promise<SearchProfileEntity[]> {
    return this.request<SearchProfileEntity[]>("/v2/profiles/search", {
      query: {
        username,
        platform,
        include_aliases: options.includeAliases,
        force: options.force,
        limit: options.limit,
      },
    });
  }

  // ---- Leaderboards ---------------------------------------------------

  getRankedLeaderboard(options: {
    stat: "rp" | "wins" | "losses" | "abandons" | "kills" | "deaths";
    platform: "pc" | "console" | "all";
    season?: string;
    page?: number;
    perPage?: number;
  }): Promise<LeaderboardEntity> {
    return this.request<LeaderboardEntity>("/v2/leaderboards/ranked", {
      query: {
        stat: options.stat,
        platform: options.platform,
        season: options.season,
        page: options.page,
        per_page: options.perPage,
      },
    });
  }

  // ---- Webhook management ---------------------------------------------

  listWebhooks(): Promise<WebhookEntity[]> {
    return this.request<WebhookEntity[]>("/v2/webhooks");
  }

  addWebhookProfiles(webhookId: string, profileIds: string[]): Promise<unknown> {
    return this.request(`/v2/webhooks/${encodeURIComponent(webhookId)}/profiles`, {
      method: "PUT",
      body: { profile_ids: profileIds },
    });
  }

  removeWebhookProfiles(webhookId: string, profileIds: string[]): Promise<unknown> {
    return this.request(`/v2/webhooks/${encodeURIComponent(webhookId)}/profiles`, {
      method: "DELETE",
      body: { profile_ids: profileIds },
    });
  }
}

/** Convenience wrapper used by the webhook server. */
export function isMatchEndedEvent(event: StatsCCEvent): boolean {
  return event.type === "match.ended";
}
