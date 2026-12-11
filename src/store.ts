import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface LinkRecord {
  /** Discord user id. One linked R6 profile per Discord user. */
  discordId: string;
  platform: string;
  username: string;
  profileId: string;
  linkedAt: string;
  /** DM the Discord user when their linked profile finishes a match. Defaults to true. */
  notifyOnMatch?: boolean;
}

interface StoredLinks {
  version: 1;
  links: LinkRecord[];
}

/**
 * Discord user <-> Rainbow Six profile links, persisted as JSON.
 * The match feed uses these to decide whose finished matches to post.
 */
export class LinkStore {
  private records = new Map<string, LinkRecord>();

  constructor(private readonly filePath: string) {}

  load(): void {
    if (!existsSync(this.filePath)) return;
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as StoredLinks;
      if (parsed?.version !== 1 || !Array.isArray(parsed.links)) return;
      for (const record of parsed.links) {
        if (record?.discordId && record.profileId) {
          this.records.set(record.discordId, record);
        }
      }
    } catch {
      // A corrupt file should not take the bot down; it starts empty.
    }
  }

  get(discordId: string): LinkRecord | undefined {
    return this.records.get(discordId);
  }

  list(): LinkRecord[] {
    return [...this.records.values()];
  }

  link(record: LinkRecord): LinkRecord | undefined {
    const previous = this.records.get(record.discordId);
    this.records.set(record.discordId, {
      ...record,
      notifyOnMatch: record.notifyOnMatch ?? previous?.notifyOnMatch ?? true,
    });
    this.persist();
    return previous;
  }

  setNotify(discordId: string, enabled: boolean): LinkRecord | undefined {
    const record = this.records.get(discordId);
    if (!record) return undefined;
    const updated = { ...record, notifyOnMatch: enabled };
    this.records.set(discordId, updated);
    this.persist();
    return updated;
  }

  unlink(discordId: string): LinkRecord | undefined {
    const record = this.records.get(discordId);
    if (!record) return undefined;
    this.records.delete(discordId);
    this.persist();
    return record;
  }

  findByProfileId(profileId: string): LinkRecord[] {
    return this.list().filter((record) => record.profileId === profileId);
  }

  findManyByProfileIds(profileIds: Iterable<string>): LinkRecord[] {
    const ids = new Set(profileIds);
    return this.list().filter((record) => ids.has(record.profileId));
  }

  private persist(): void {
    const payload: StoredLinks = { version: 1, links: this.list() };
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    renameSync(tempPath, this.filePath);
  }
}
