// FiveM tab, Game file <-> XML: the files and the run.
import type { GameFile, JobEvent, JobState, XmlJob } from '../../shared/types';
import { api } from './api';
import { errorText, flash } from './shell.svelte';
import { ui } from './ui.svelte';

export type XmlItem = GameFile & { state: JobState; out?: string; items?: number; error?: string };

export const xml = $state({
  files: [] as XmlItem[],
  selected: '',
  saveTo: 'source' as XmlJob['saveTo'],
  exists: 'rename' as XmlJob['exists'],
  openWhenDone: false,
  wav: true,
  running: false,
});

export const convertible = (f: XmlItem) => f.direction !== 'none' && !f.problem;

export async function addGameFiles(paths: string[]): Promise<void> {
  try {
    const known = new Set(xml.files.map((f) => f.path.toLowerCase()));
    const found = await api.describeGameFiles(paths.filter((p) => !known.has(p.toLowerCase())));

    for (const f of found) xml.files.push({ ...f, state: 'ready' });

    if (!xml.selected && xml.files[0]) xml.selected = xml.files[0].id;
  } catch (e) {
    flash(errorText(e), true);
  }
}

export function removeFile(id: string): void {
  const i = xml.files.findIndex((f) => f.id === id);
  const f = xml.files[i];

  if (!f || f.state === 'running' || f.state === 'waiting') return;

  xml.files.splice(i, 1);

  if (xml.selected === id) xml.selected = (xml.files[i] ?? xml.files[i - 1])?.id ?? '';
}

export function clearFinished(): void {
  xml.files = xml.files.filter((f) => f.state !== 'done' && f.state !== 'skipped');

  if (!xml.files.some((f) => f.id === xml.selected)) xml.selected = xml.files[0]?.id ?? '';
}

function apply(e: JobEvent): void {
  const f = xml.files.find((x) => x.id === e.id);

  if (!f) return;

  f.state = e.state;
  f.error = e.error;

  if (e.state === 'done') {
    f.out = e.out;
    f.items = e.items;

    if (xml.openWhenDone && f.direction === 'to-xml' && e.out) void api.openPath(e.out);
  }
}

export async function runXml(): Promise<void> {
  const ready = xml.files.filter((f) => convertible(f) && (f.state === 'ready' || f.state === 'failed'));

  if (!ready.length || xml.running) return;

  xml.running = true;

  try {
    await api.convertXml(
      ready.map((f) => ({ id: f.id, file: $state.snapshot(f), saveTo: xml.saveTo, folder: ui.outFolder, exists: xml.exists, wav: xml.wav })),
      apply,
    );

    const failed = ready.filter((f) => f.state === 'failed').length;

    flash(failed ? `${ready.length - failed} converted, ${failed} failed` : `${ready.length} file${ready.length === 1 ? '' : 's'} converted`, failed > 0);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    xml.running = false;
  }
}
