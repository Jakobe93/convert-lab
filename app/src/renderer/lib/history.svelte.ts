// The History tab: past conversions and builds, searchable, and a way to do one again.
import type { HistoryEntry } from '../../shared/types';
import { api } from './api';
import { addLinks } from './download.svelte';
import { addPaths, queue, setSetting, setTarget } from './queue.svelte';
import { errorText, flash } from './shell.svelte';
import { ui } from './ui.svelte';

export const hist = $state({ entries: [] as HistoryEntry[], selected: '', search: '', filter: 'All', loading: false });

export const CHIPS = ['All', 'Video', 'Image', 'Audio', 'Doc', 'FiveM', 'Download', 'Failed'] as const;

function chipOf(e: HistoryEntry): string {
  switch (e.kind) {
    case 'video': return 'Video';
    case 'image': return 'Image';
    case 'audio': return 'Audio';
    case 'fivem': return 'FiveM';
    case 'download': return 'Download';
    case 'doc': case 'pdf': return 'Doc';
    default: return 'Other';
  }
}

export function matches(e: HistoryEntry, chip: string): boolean {
  if (chip === 'All') return true;
  if (chip === 'Failed') return e.state === 'failed';

  return chipOf(e) === chip;
}

export function visible(): HistoryEntry[] {
  const q = hist.search.trim().toLowerCase();

  return hist.entries.filter((e) => matches(e, hist.filter) && (!q || e.name.toLowerCase().includes(q)));
}

export async function loadHistory(): Promise<void> {
  hist.loading = true;

  try {
    hist.entries = await api.history();

    if (!hist.entries.some((e) => e.id === hist.selected)) hist.selected = hist.entries[0]?.id ?? '';
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    hist.loading = false;
  }
}

export async function removeEntry(id: string): Promise<void> {
  const i = hist.entries.findIndex((e) => e.id === id);

  await api.removeHistory(id);
  hist.entries.splice(i, 1);

  if (hist.selected === id) hist.selected = (hist.entries[i] ?? hist.entries[i - 1])?.id ?? '';
}

/** Puts the file back in the Convert queue with the same target and settings, or a download's
 * link back in the Download tab with the same settings. */
export async function convertAgain(e: HistoryEntry): Promise<void> {
  if (e.kind === 'download') {
    ui.tab = 'download';
    await addLinks([e.source], e.download);
    return;
  }

  if (e.kind === 'fivem' || !e.target) {
    flash('Open the FiveM tool again to rebuild this one');
    return;
  }

  await addPaths([e.source]);

  const item = queue.items.find((i) => i.path.toLowerCase() === e.source.toLowerCase());

  if (!item) return;

  const was = queue.applyTo;

  queue.applyTo = 'file';
  setTarget(item, e.target);

  if (e.settings) {
    for (const key of Object.keys(e.settings) as (keyof typeof e.settings)[]) setSetting(item, key, e.settings[key]);
  }

  queue.applyTo = was;
  queue.selected = item.id;
  ui.tab = 'convert';
}

/** "Today 23:41", "Yesterday 19:02", "Oct 23" */
export function when(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

  if (diff === 0) return `Today ${time}`;
  if (diff === 1) return `Yesterday ${time}`;

  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function took(ms: number): string {
  const s = Math.round(ms / 1000);

  if (s < 1) return 'under a second';
  if (s < 60) return `${s} s`;

  return `${Math.floor(s / 60)} min ${s % 60} s`;
}
