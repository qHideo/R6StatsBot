import type { StatsCCClient } from "./statscc/client.js";
import type { ConfigEntity, SlugEntity } from "./statscc/types.js";

export interface GameLabels {
  currentSeason(): string;
  rankedMode(): string;
  seasonLabel(slug: string): string;
  rankLabel(slug: string): string;
  rankTier(slug: string): string;
  rankColor(slug: string): number;
  mapLabel(slug: string): string;
  modeLabel(slug: string): string;
  operatorLabel(slug: string): string;
  playlistLabel(slug: string): string;
  platformLabel(slug: string): string;
  outcomeLabel(slug: string): string;
  banReasonLabel(slug: string): string;
  externalBanProviderLabel(slug: string): string;
}

const TIER_COLORS: Record<string, number> = {
  unranked: 0x8e9297,
  copper: 0xa9715b,
  bronze: 0xc47a4a,
  silver: 0xb8c0c8,
  gold: 0xe0b23a,
  platinum: 0x2fb6a8,
  emerald: 0x2ecc71,
  diamond: 0x7a5cf0,
  champion: 0xe74c3c,
};

const ROMAN = new Set(["i", "ii", "iii", "iv", "v"]);

function titleCase(value: string): string {
  return value
    .split(" ")
    .map((word) => (word.length === 0 ? word : word[0]!.toUpperCase() + word.slice(1)))
    .join(" ");
}

/** "club-house" -> "Club House", "v7-gold-ii" -> "Gold II" */
export function prettifySlug(slug: string): string {
  const words = slug.replace(/^v\d+-/, "").split("-").filter(Boolean);
  return titleCase(
    words.map((word) => (ROMAN.has(word) ? word.toUpperCase() : word)).join(" "),
  );
}

function labelOf(group: Record<string, SlugEntity> | undefined, slug: string): string {
  return group?.[slug]?.display ?? prettifySlug(slug);
}

/**
 * Caches GET /v2/config so every response can turn slugs into display names.
 * The config changes only when Ubisoft ships content, and it never counts
 * toward the stats.cc quota.
 */
export class GameData implements GameLabels {
  private config: ConfigEntity | null = null;
  private fetchedAt = 0;

  constructor(
    private readonly api: StatsCCClient,
    private readonly ttlMs = 6 * 60 * 60 * 1000,
  ) {}

  async ensure(force = false): Promise<void> {
    const fresh = this.config !== null && Date.now() - this.fetchedAt < this.ttlMs;
    if (fresh && !force) return;

    try {
      this.config = await this.api.getConfig();
      this.fetchedAt = Date.now();
    } catch (error) {
      // A stale copy is better than failing every command when config is down.
      if (this.config === null) throw error;
    }
  }

  get loaded(): boolean {
    return this.config !== null;
  }

  /** The cached config; call ensure() first. */
  getConfig(): ConfigEntity {
    return this.c;
  }

  private get c(): ConfigEntity {
    if (this.config === null) throw new Error("Game data was not loaded");
    return this.config;
  }

  currentSeason(): string {
    return this.c.constants.slugs.current_season;
  }

  rankedMode(): string {
    return this.c.constants.slugs.ranked_bomb_mode;
  }

  seasonLabel(slug: string): string {
    return labelOf(this.c.seasons, slug);
  }

  rankLabel(slug: string): string {
    return labelOf(this.c.ranks, slug);
  }

  rankTier(slug: string): string {
    return this.c.ranks[slug]?.tier ?? slug.replace(/^v\d+-/, "").split("-")[0] ?? "unranked";
  }

  rankColor(slug: string): number {
    return TIER_COLORS[this.rankTier(slug)] ?? TIER_COLORS.unranked!;
  }

  mapLabel(slug: string): string {
    return labelOf(this.c.maps, slug);
  }

  modeLabel(slug: string): string {
    return labelOf(this.c.modes, slug);
  }

  operatorLabel(slug: string): string {
    return labelOf(this.c.operators, slug);
  }

  playlistLabel(slug: string): string {
    return labelOf(this.c.playlists, slug);
  }

  platformLabel(slug: string): string {
    return labelOf(this.c.platforms, slug);
  }

  outcomeLabel(slug: string): string {
    return labelOf(this.c.profile_match_outcomes, slug);
  }

  banReasonLabel(slug: string): string {
    return labelOf(this.c.ban_reasons, slug);
  }

  externalBanProviderLabel(slug: string): string {
    return labelOf(this.c.external_ban_providers, slug);
  }
}
