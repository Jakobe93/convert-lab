// The Download tab: pasted links, what each one is, how it is downloaded, and how far it got.
import { defaultDownload, estimateDownload, sectionOf } from '../../shared/download';
import type { DownloadSettings, JobEvent, JobState, LinkInfo } from '../../shared/types';
import { api } from './api';
import { addPaths } from './queue.svelte';
import { errorText, flash } from './shell.svelte';
import { joinPath, ui } from './ui.svelte';

export type LinkItem = {
  id: string;
  url: string;
  /** Read from the site; null while it is being read or when reading failed */
  info: LinkInfo | null;
  /** Shown before the info arrives (a playlist entry's title) */
  title: string;
  thumb: string;
  settings: DownloadSettings;
  /** 'reading' until the site answered */
  state: JobState | 'reading';
  progress: number;
  speed?: number;
  eta?: number;
  out?: string;
  outSize?: number;
  error?: string;
};

export const dl = $state({
  links: [] as LinkItem[],
  selected: '',
  running: false,
  exists: 'rename' as 'rename' | 'replace' | 'skip',
  /** What the last change set, for the next link pasted */
  last: defaultDownload(),
});

let next = 1;

export function downloadsFolder(): string {
  return joinPath(ui.outFolder, 'Downloads');
}

export const selectedLink = (): LinkItem | undefined => dl.links.find((l) => l.id === dl.selected);

export function sizeOf(l: LinkItem): number {
  return l.outSize ?? (l.info ? estimateDownload(l.info, l.settings) : 0);
}

/** Links in a pasted text: one per line or separated by spaces. */
export function linksIn(text: string): string[] {
  return [...new Set(text.split(/\s+/).map((t) => t.trim()).filter((t) => /^https?:\/\/\S+\.\S+/i.test(t)))];
}

/** Reads one row's link. Rows are looked up by id: the object pushed is not the reactive one. */
async function read(id: string): Promise<void> {
  const item = dl.links.find((l) => l.id === id);

  if (!item) return;

  try {
    const probe = await api.probeLink(item.url);

    if (probe.kind === 'playlist') {
      // The playlist row becomes its videos
      const at = dl.links.indexOf(item);
      const rows = probe.entries.map((e): LinkItem => ({
        id: `l${next++}`, url: e.url, info: null, title: e.title || e.url, thumb: '', settings: { ...item.settings }, state: 'reading', progress: 0,
      }));

      dl.links.splice(at, 1, ...rows);
      if (dl.selected === item.id) dl.selected = rows[0]?.id ?? '';
      flash(`${probe.title || 'Playlist'}: ${rows.length} video${rows.length === 1 ? '' : 's'}`);

      // A few at a time, so a long playlist does not start hundreds of yt-dlp runs at once
      for (let i = 0; i < rows.length; i += 3) await Promise.all(rows.slice(i, i + 3).map((r) => read(r.id)));

      return;
    }

    item.info = probe.info;
    item.title = probe.info.title;
    item.state = 'ready';
    item.thumb = probe.info.thumbnail ? await api.linkThumbnail(probe.info.thumbnail) : '';
  } catch (e) {
    item.state = 'failed';
    item.error = errorText(e);
  }
}

export async function addLinks(urls: string[], settings?: DownloadSettings): Promise<void> {
  const known = new Set(dl.links.map((l) => l.url));
  const fresh = urls.filter((u) => !known.has(u));

  if (!fresh.length) {
    if (urls.length) flash('That link is already in the list');
    return;
  }

  for (const url of fresh) {
    dl.links.push({ id: `l${next++}`, url, info: null, title: url, thumb: '', settings: { ...(settings ?? dl.last) }, state: 'reading', progress: 0 });
  }

  const added = dl.links.slice(-fresh.length);

  dl.selected = added[0]?.id ?? dl.selected;
  await Promise.all(added.map((a) => read(a.id)));
}

/** A changed row downloads again. */
export function touched(l: LinkItem): void {
  dl.last = { ...l.settings };

  if (l.state === 'done' || l.state === 'failed') {
    l.state = l.info ? 'ready' : l.state;
    l.progress = 0;
  }
}

export function removeLink(id: string): void {
  const index = dl.links.findIndex((l) => l.id === id);
  const link = dl.links[index];

  if (!link) return;

  if (link.state === 'running' || link.state === 'waiting') {
    void api.cancel(id);
    return;
  }

  dl.links.splice(index, 1);

  if (dl.selected === id) dl.selected = (dl.links[index] ?? dl.links[index - 1])?.id ?? '';
}

/** Rows that will download when Download is pressed. */
export function pending(): LinkItem[] {
  return dl.links.filter((l) => l.info && (l.state === 'ready' || l.state === 'failed') && sectionOf(l.settings, l.info.duration) !== 'bad');
}

function apply(e: JobEvent): void {
  const l = dl.links.find((x) => x.id === e.id);

  if (!l) return;

  l.state = e.state;
  l.progress = e.progress;
  l.speed = e.speed;
  l.eta = e.eta;
  l.error = e.error;

  if (e.state === 'done') {
    l.out = e.out;
    l.outSize = e.outSize;
  }
}

export async function runDownloads(): Promise<void> {
  const ready = pending();

  if (!ready.length || dl.running) return;

  dl.running = true;

  try {
    const folder = downloadsFolder();

    await api.download(ready.map((l) => ({
      id: l.id,
      url: l.info?.url ?? l.url,
      title: l.info?.title ?? l.title,
      channel: l.info?.channel ?? '',
      duration: l.info?.duration ?? 0,
      settings: $state.snapshot(l.settings),
      folder,
      exists: dl.exists,
    })), apply);

    const done = dl.links.filter((l) => l.state === 'done' && ready.some((r) => r.id === l.id)).length;

    if (done) flash(`${done} download${done === 1 ? '' : 's'} saved in ${folder}`);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    dl.running = false;
  }
}

/** The finished file goes to the Convert queue. */
export async function sendToConvert(l: LinkItem): Promise<void> {
  if (!l.out) return;

  await addPaths([l.out]);
  ui.tab = 'convert';
}
