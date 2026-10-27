// The Convert tab's queue: files, the target and settings each one has, and the run.
import {
  KIND_CHIP,
  defaultSettings,
  defaultTarget,
  findTarget,
  settingsKey,
  type Kind,
  type Settings,
} from '../../shared/formats';
import type { AddedFile, JobEvent, JobRequest, JobState, Output } from '../../shared/types';
import { api } from './api';
import { errorText, flash } from './shell.svelte';

export type Item = AddedFile & {
  target: string;
  settings: Settings;
  state: JobState;
  progress: number;
  out?: string;
  outSize?: number;
  error?: string;
};

export const queue = $state({
  items: [] as Item[],
  selected: '',
  /** A filter chip: 'all' or a chip name (Image, Video, Doc...) */
  filter: 'all',
  /** "Apply these settings to": this file, or every file of its kind */
  applyTo: 'kind' as 'file' | 'kind',
  output: { saveTo: 'folder', folder: '', nameTemplate: '{name}', exists: 'rename', keepMetadata: false } as Output,
  running: false,
  adding: false,
});

export function selectedItem(): Item | undefined {
  return queue.items.find((i) => i.id === queue.selected);
}

export function visibleItems(): Item[] {
  return queue.filter === 'all' ? queue.items : queue.items.filter((i) => KIND_CHIP[i.kind] === queue.filter);
}

/** The filter chips in kind order, each with its count; kinds with no files are left out. */
export function chips(): { name: string; count: number }[] {
  const counts = new Map<string, number>();

  for (const i of queue.items) counts.set(KIND_CHIP[i.kind], (counts.get(KIND_CHIP[i.kind]) ?? 0) + 1);

  return [...new Set(Object.values(KIND_CHIP))].filter((n) => counts.has(n)).map((name) => ({ name, count: counts.get(name) ?? 0 }));
}

const busy = (i: Item) => i.state === 'waiting' || i.state === 'running';

/** Items that an edit to `item` applies to. */
function scope(item: Item): Item[] {
  if (queue.applyTo === 'file') return [item];

  return queue.items.filter((i) => i.kind === item.kind && !busy(i));
}

/** A finished item that is changed is ready to convert again. */
function touched(i: Item): void {
  if (i.state === 'done' || i.state === 'skipped' || i.state === 'failed') {
    i.state = 'ready';
    i.progress = 0;
    i.error = undefined;
  }
}

export function setTarget(item: Item, target: string): void {
  for (const i of scope(item)) {
    if (!findTarget(i.kind, target)) continue;

    i.target = target;
    touched(i);
  }
}

/** Changes one settings block (video, audio, image...) on the item and, with "all", its kind. */
export function setSetting<K extends keyof Settings>(item: Item, key: K, patch: Partial<Settings[K]>): void {
  for (const i of scope(item)) {
    i.settings[key] = { ...i.settings[key], ...patch };
    touched(i);
  }
}

export function resetSettings(item: Item): void {
  const key = settingsKey(item.kind);

  if (!key) return;

  for (const i of scope(item)) {
    (i.settings as Record<string, unknown>)[key] = defaultSettings()[key];
    touched(i);
  }
}

export async function addPaths(paths: string[]): Promise<void> {
  if (!paths.length) return;

  queue.adding = true;

  try {
    const { files, skipped } = await api.addPaths(paths);
    const known = new Set(queue.items.map((i) => i.path.toLowerCase()));
    const fresh = files.filter((f) => !known.has(f.path.toLowerCase()));
    // A new file starts with the settings the files of its kind already have.
    const like = (kind: Kind) => queue.items.find((i) => i.kind === kind);

    for (const f of fresh) {
      const twin = queue.applyTo === 'kind' ? like(f.kind) : undefined;

      queue.items.push({
        ...f,
        target: twin?.target ?? defaultTarget(f.kind, f.ext),
        settings: twin ? structuredClone($state.snapshot(twin.settings)) : defaultSettings(),
        state: 'ready',
        progress: 0,
      });
    }

    if (fresh[0] && !selectedItem()) queue.selected = fresh[0].id;

    const notes = [
      skipped ? `${skipped} file${skipped === 1 ? '' : 's'} of a type it cannot convert` : '',
      files.length - fresh.length ? `${files.length - fresh.length} already in the queue` : '',
    ].filter(Boolean);

    if (notes.length) flash(`Left out: ${notes.join(', ')}`);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    queue.adding = false;
  }
}

export function remove(id: string): void {
  const index = queue.items.findIndex((i) => i.id === id);
  const item = queue.items[index];

  if (!item || busy(item)) return;

  queue.items.splice(index, 1);

  if (queue.selected === id) queue.selected = (queue.items[index] ?? queue.items[index - 1])?.id ?? '';
}

export function clearFinished(): void {
  queue.items = queue.items.filter((i) => i.state !== 'done' && i.state !== 'skipped');

  if (!selectedItem()) queue.selected = queue.items[0]?.id ?? '';
}

function apply(e: JobEvent): void {
  const i = queue.items.find((x) => x.id === e.id);

  if (!i) return;

  i.state = e.state;
  i.progress = e.progress;
  i.out = e.out ?? (e.state === 'done' ? i.out : undefined);
  i.outSize = e.outSize;
  i.error = e.error;
}

async function runItems(items: Item[]): Promise<void> {
  if (!items.length || queue.running) return;

  queue.running = true;

  const jobs: JobRequest[] = items.map((i) => ({
    id: i.id,
    path: i.path,
    size: i.size,
    kind: i.kind,
    ext: i.ext,
    info: $state.snapshot(i.info),
    target: i.target,
    settings: $state.snapshot(i.settings),
    output: $state.snapshot(queue.output),
  }));

  try {
    await api.convert(jobs, apply);

    const failed = items.filter((i) => i.state === 'failed').length;
    const done = items.filter((i) => i.state === 'done').length;

    flash(failed ? `${done} converted, ${failed} failed` : `${done} file${done === 1 ? '' : 's'} converted`, failed > 0);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    queue.running = false;
  }
}

export function convertReady(): Promise<void> {
  return runItems(queue.items.filter((i) => i.state === 'ready'));
}

export function retryFailed(): Promise<void> {
  return runItems(queue.items.filter((i) => i.state === 'failed'));
}

export function cancel(id: string): void {
  void api.cancel(id);
}
