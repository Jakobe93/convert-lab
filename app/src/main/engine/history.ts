// The History tab's list: one JSON line per conversion or FiveM build, kept for 30 days.
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { KEEP_DAYS } from '../../shared/formats';
import type { HistoryEntry } from '../../shared/types';

export class History {
  constructor(private readonly path: string) {}

  async add(entry: Omit<HistoryEntry, 'id' | 'when'>): Promise<HistoryEntry> {
    const full: HistoryEntry = { id: randomUUID(), when: new Date().toISOString(), ...entry };

    try {
      await mkdir(dirname(this.path), { recursive: true });
      await appendFile(this.path, JSON.stringify(full) + '\n');
    } catch {
      // history is a convenience; a failed write never fails the job
    }

    return full;
  }

  /** Newest first. Entries older than KEEP_DAYS are dropped, and the file rewritten without them. */
  async list(): Promise<HistoryEntry[]> {
    let text = '';

    try {
      text = await readFile(this.path, 'utf8');
    } catch {
      return [];
    }

    const cutoff = Date.now() - KEEP_DAYS * 86_400_000;
    const all = text.split('\n').filter(Boolean).flatMap((line) => {
      try {
        const e = JSON.parse(line) as HistoryEntry;

        return typeof e.id === 'string' && typeof e.when === 'string' ? [e] : [];
      } catch {
        return [];
      }
    });
    const kept = all.filter((e) => Date.parse(e.when) >= cutoff);

    if (kept.length !== all.length) await this.write(kept);

    return kept.reverse();
  }

  async remove(id: string): Promise<void> {
    const kept = (await this.list()).reverse().filter((e) => e.id !== id);

    await this.write(kept);
  }

  private async write(entries: HistoryEntry[]): Promise<void> {
    await writeFile(this.path, entries.map((e) => JSON.stringify(e)).join('\n') + (entries.length ? '\n' : ''));
  }
}
