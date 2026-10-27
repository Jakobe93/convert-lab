// FiveM tab, NUI media: files for a UI or loading screen, each with its preset.
import { defaultImage, defaultSound, defaultVideo, presetFor } from '../../shared/nui';
import type { FileInfo, JobEvent, JobState, NuiImage, NuiPreset, NuiSound, NuiVideo } from '../../shared/types';
import { api } from './api';
import { errorText, flash } from './shell.svelte';
import { joinPath, ui } from './ui.svelte';

export type NuiItem = {
  id: string;
  path: string;
  name: string;
  size: number;
  info: FileInfo;
  preset: NuiPreset;
  video: NuiVideo;
  sound: NuiSound;
  image: NuiImage;
  state: JobState;
  progress: number;
  out?: string;
  outSize?: number;
  error?: string;
};

export const nui = $state({ items: [] as NuiItem[], selected: '', running: false });

export function nuiFolder(): string {
  return joinPath(ui.outFolder, 'nui');
}

export async function addMedia(paths: string[]): Promise<void> {
  try {
    const { files } = await api.addPaths(paths);
    const known = new Set(nui.items.map((i) => i.path.toLowerCase()));
    let left = 0;

    for (const f of files) {
      const preset = presetFor(f.kind);

      if (!preset) {
        left++;
        continue;
      }

      if (known.has(f.path.toLowerCase())) continue;

      nui.items.push({
        id: f.id, path: f.path, name: f.name, size: f.size, info: f.info, preset,
        video: defaultVideo(), sound: defaultSound(f.info.duration), image: defaultImage(), state: 'ready', progress: 0,
      });

      if (!nui.selected) nui.selected = f.id;
    }

    if (left) flash(`Left out: ${left} file${left === 1 ? '' : 's'} that is not video, sound or an image`);
  } catch (e) {
    flash(errorText(e), true);
  }
}

/** A changed file is converted again. */
export function touched(i: NuiItem): void {
  if (i.state === 'done' || i.state === 'failed') {
    i.state = 'ready';
    i.progress = 0;
  }
}

export function setPreset(i: NuiItem, preset: NuiPreset): void {
  // A sound cannot become a video: only presets that fit the file's kind.
  const kind = i.info.vcodec ? 'video' : i.info.acodec ? 'audio' : 'image';
  const allowed: Record<string, NuiPreset[]> = { video: ['video', 'sound'], audio: ['sound'], image: ['image'] };

  if (!(allowed[kind] ?? []).includes(preset)) return;

  i.preset = preset;
  touched(i);
}

export function removeMedia(id: string): void {
  const index = nui.items.findIndex((i) => i.id === id);
  const item = nui.items[index];

  if (!item || item.state === 'running' || item.state === 'waiting') return;

  nui.items.splice(index, 1);

  if (nui.selected === id) nui.selected = (nui.items[index] ?? nui.items[index - 1])?.id ?? '';
}

export function clearFinished(): void {
  nui.items = nui.items.filter((i) => i.state !== 'done');

  if (!nui.items.some((i) => i.id === nui.selected)) nui.selected = nui.items[0]?.id ?? '';
}

function apply(e: JobEvent): void {
  const i = nui.items.find((x) => x.id === e.id);

  if (!i) return;

  i.state = e.state;
  i.progress = e.progress;
  i.error = e.error;

  if (e.state === 'done') {
    i.out = e.out;
    i.outSize = e.outSize;
  }
}

export async function runNui(): Promise<void> {
  const ready = nui.items.filter((i) => i.state === 'ready' || i.state === 'failed');

  if (!ready.length || nui.running) return;

  nui.running = true;

  try {
    const folder = nuiFolder();

    await api.convertNui(ready.map((i) => ({ ...$state.snapshot(i), folder })), apply);
    flash(`${ready.filter((i) => i.state === 'done').length} file(s) ready in ${folder}`);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    nui.running = false;
  }
}
