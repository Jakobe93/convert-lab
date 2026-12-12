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
import { ONE_PDF } from '../../shared/pdf';
import type { AddedFile, JobEvent, JobRequest, JobState, Output } from '../../shared/types';
import { api } from './api';
import { countPages, dropPdf } from './pdfpages.svelte';
import { errorText, flash } from './shell.svelte';

export type Item = AddedFile & {
  target: string;
  settings: Settings;
  /** A PDF going into One PDF: "1-3, 5", or "" for every page */
  pages: string;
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
  /** One PDF's file name; {name} is the first PDF's */
  combineName: '{name}_combined',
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

/** The PDFs that become One PDF, in queue order. */
export function combineItems(): Item[] {
  return queue.items.filter((i) => i.kind === 'pdf' && i.target === ONE_PDF);
}

export function setTarget(item: Item, target: string): void {
  // One PDF is about every PDF in the queue, so it goes to all of them
  const items = target === ONE_PDF ? queue.items.filter((i) => i.kind === 'pdf' && !busy(i)) : scope(item);

  for (const i of items) {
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
        pages: '',
        state: 'ready',
        progress: 0,
      });

      if (f.kind === 'pdf') void countPages(f.path);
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
  if (item.kind === 'pdf') dropPdf(item.path);

  if (queue.selected === id) queue.selected = (queue.items[index] ?? queue.items[index - 1])?.id ?? '';
}

/** Moves a file up or down the queue: the order One PDF puts the PDFs in. */
export function move(id: string, delta: -1 | 1): void {
  const at = queue.items.findIndex((i) => i.id === id);
  const to = at + delta;
  const a = queue.items[at];
  const b = queue.items[to];

  if (!a || !b) return;

  queue.items[at] = b;
  queue.items[to] = a;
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

/** The One PDF run going on, so a cancel on any of its files stops it. */
let combining: { id: string; items: string[] } | null = null;
let combines = 0;

async function runCombine(items: Item[]): Promise<void> {
  const id = `combine-${++combines}`;

  combining = { id, items: items.map((i) => i.id) };

  try {
    await api.combinePdfs({
      id,
      sources: items.map((i) => ({ path: i.path, pages: i.pages })),
      output: { ...$state.snapshot(queue.output), nameTemplate: queue.combineName || '{name}_combined' },
    }, (e) => {
      for (const i of items) apply({ ...e, id: i.id });
    });
  } finally {
    combining = null;
  }
}

async function runItems(items: Item[]): Promise<void> {
  if (!items.length || queue.running) return;

  queue.running = true;

  const combine = items.filter((i) => i.kind === 'pdf' && i.target === ONE_PDF);
  const rest = items.filter((i) => !combine.includes(i));
  const jobs: JobRequest[] = rest.map((i) => ({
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
    await Promise.all([jobs.length ? api.convert(jobs, apply) : null, combine.length ? runCombine(combine) : null]);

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
  void api.cancel(combining?.items.includes(id) ? combining.id : id);
}
