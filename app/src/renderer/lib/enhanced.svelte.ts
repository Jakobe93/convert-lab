// FiveM tab, Legacy to Enhanced: the resources found and the run.
import { ENHANCED_EXTS, type EnhancedJob, type EnhancedResource, type JobEvent, type JobState } from '../../shared/types';
import { api } from './api';
import { errorText, flash } from './shell.svelte';
import { joinPath, ui } from './ui.svelte';

export type EnhancedItem = EnhancedResource & { state: JobState; out?: string; items?: number; report?: string; error?: string };

export const enh = $state({
  resources: [] as EnhancedItem[],
  selected: '',
  mode: 'convert' as EnhancedJob['mode'],
  writeTo: 'beside' as EnhancedJob['writeTo'],
  relaxed: false,
  running: false,
});

export const files = (r: EnhancedResource): number => ENHANCED_EXTS.reduce((n, e) => n + r.counts[e], 0);

/** Escrowed files cannot be converted, and stream_enhanced/ replaces stream/ whole, so a resource
 * with any is left for its seller's Enhanced version. */
export const escrowed = (r: EnhancedResource): boolean => r.escrowed > 0;

/** "42 ydr · 9 ytd" */
export const countText = (r: EnhancedResource): string =>
  ENHANCED_EXTS.filter((e) => r.counts[e]).map((e) => `${r.counts[e]} ${e}`).join(' · ');

export const enhancedFolder = (): string => joinPath(ui.outFolder, 'Enhanced');

export const reportOf = (r: EnhancedResource): string => joinPath(enhancedFolder(), `${r.name}.report.txt`);

export const pendingResources = (): EnhancedItem[] => enh.resources.filter((r) => !escrowed(r) && (r.state === 'ready' || r.state === 'failed'));

export async function addResources(paths: string[]): Promise<void> {
  try {
    const known = new Set(enh.resources.map((r) => r.path.toLowerCase()));
    const found = (await api.scanResources(paths)).filter((r) => !known.has(r.path.toLowerCase()));

    if (!found.length && paths.length) flash('No resources with models or textures in stream/ there', true);

    for (const r of found) enh.resources.push({ ...r, state: 'ready' });

    if (!enh.selected && enh.resources[0]) enh.selected = enh.resources[0].id;
  } catch (e) {
    flash(errorText(e), true);
  }
}

export function removeResource(id: string): void {
  const i = enh.resources.findIndex((r) => r.id === id);
  const r = enh.resources[i];

  if (!r || r.state === 'running' || r.state === 'waiting') return;

  enh.resources.splice(i, 1);

  if (enh.selected === id) enh.selected = (enh.resources[i] ?? enh.resources[i - 1])?.id ?? '';
}

function apply(e: JobEvent): void {
  const r = enh.resources.find((x) => x.id === e.id);

  if (!r) return;

  r.state = e.state;
  r.error = e.error;

  if (e.state === 'done') {
    r.out = e.out;
    r.items = e.items;
    r.report = e.report;
    r.enhanced ||= enh.writeTo === 'beside';
  }
}

export async function runEnhanced(): Promise<void> {
  const ready = pendingResources();

  if (!ready.length || enh.running) return;
  if (!ui.alchemist) {
    flash('Find AlchemistCli.exe first', true);
    return;
  }

  enh.running = true;

  try {
    await api.convertEnhanced(
      ready.map((r) => ({ id: r.id, path: r.path, name: r.name, mode: enh.mode, writeTo: enh.writeTo, relaxed: enh.relaxed, folder: enhancedFolder() })),
      apply,
    );

    const failed = ready.filter((r) => r.state === 'failed').length;

    flash(failed ? `${ready.length - failed} converted, ${failed} failed` : `${ready.length} resource${ready.length === 1 ? '' : 's'} converted`, failed > 0);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    enh.running = false;
  }
}

export async function findAlchemist(): Promise<void> {
  try {
    ui.alchemist = (await api.pickAlchemist()).alchemist ?? '';
  } catch (e) {
    flash(errorText(e), true);
  }
}
