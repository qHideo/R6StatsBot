import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

interface StoredIds {
  version: 1;
  ids: string[];
}

/**
 * Remembers webhook event ids so a retried delivery is not posted twice.
 * Persisted because retries can outlive a restart.
 */
export class EventDedup {
  private readonly ids = new Set<string>();
  private order: string[] = [];

  constructor(
    private readonly filePath: string,
    private readonly max = 1000,
  ) {
    this.load();
  }

  has(id: string): boolean {
    return this.ids.has(id);
  }

  /** Returns false when the id was already recorded. */
  add(id: string): boolean {
    if (this.ids.has(id)) return false;
    this.ids.add(id);
    this.order.push(id);
    while (this.order.length > this.max) {
      const removed = this.order.shift();
      if (removed) this.ids.delete(removed);
    }
    this.persist();
    return true;
  }

  private load(): void {
    if (!existsSync(this.filePath)) return;
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as StoredIds;
      if (parsed?.version !== 1 || !Array.isArray(parsed.ids)) return;
      for (const id of parsed.ids) {
        if (typeof id === "string") {
          this.ids.add(id);
          this.order.push(id);
        }
      }
    } catch {
      // Start empty on a corrupt file.
    }
  }

  private persist(): void {
    const payload: StoredIds = { version: 1, ids: this.order };
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    writeFileSync(tempPath, `${JSON.stringify(payload)}\n`, "utf8");
    renameSync(tempPath, this.filePath);
  }
}
