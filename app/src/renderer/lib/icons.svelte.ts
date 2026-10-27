// FiveM tab, Inventory icons: the item images and how they are squared up.
import { KIND_EXTS } from '../../shared/formats';
import type { IconBuild, IconResult } from '../../shared/types';
import { api } from './api';
import { errorText, flash } from './shell.svelte';
import { joinPath, ui } from './ui.svelte';

export type Icon = { id: string; path: string; from: string; name: string; thumb: string };

export const icons = $state({
  icons: [] as Icon[],
  selected: '',
  size: 128 as IconBuild['size'],
  format: 'png' as IconBuild['format'],
  trim: true,
  padding: 0.06,
  background: 'transparent' as IconBuild['background'],
  names: 'snake' as 'file' | 'snake',
  /** '' is the output folder's icons\ */
  folder: '',
  building: false,
  progress: 0,
  result: null as IconResult | null,
});

const images = new Set(KIND_EXTS.image);
let n = 0;

/** The file name without its extension or a copy's " (2)". */
function stem(file: string): string {
  return (file.split(/[\\/]/).pop() ?? file).replace(/\.[^.]+$/, '').replace(/\s*\(\d+\)$/, '');
}

/** The item key an image is saved as: its file name, or that name in lower_snake. */
export function itemName(file: string, mode: 'file' | 'snake'): string {
  const s = stem(file);

  if (mode === 'file') return s.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'item';

  return s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'item';
}

function unique(name: string, except?: string): string {
  const taken = new Set(icons.icons.filter((i) => i.id !== except).map((i) => i.name.toLowerCase()));

  if (!taken.has(name.toLowerCase())) return name;

  for (let i = 2; ; i++) if (!taken.has(`${name}_${i}`.toLowerCase())) return `${name}_${i}`;
}

export function saveFolder(): string {
  return icons.folder || joinPath(ui.outFolder, 'icons');
}

export async function addIcons(paths: string[]): Promise<void> {
  const pics = paths.filter((p) => images.has(p.split('.').pop()?.toLowerCase() ?? ''));
  const known = new Set(icons.icons.map((i) => i.path.toLowerCase()));

  if (!pics.length) {
    flash('Drop item images');
    return;
  }

  for (const path of pics) {
    if (known.has(path.toLowerCase())) continue;

    const icon: Icon = { id: `i${++n}`, path, from: path.split(/[\\/]/).pop() ?? path, name: unique(itemName(path, icons.names)), thumb: '' };

    icons.icons.push(icon);

    if (!icons.selected) icons.selected = icon.id;

    // The preview comes in after; the grid shows the tile at once.
    api.thumbnail(path).then((t) => {
      const live = icons.icons.find((i) => i.id === icon.id);

      if (live) live.thumb = t;
    }).catch(() => undefined);
  }
}

export function setNames(mode: 'file' | 'snake'): void {
  icons.names = mode;

  for (const i of icons.icons) i.name = '';
  for (const i of icons.icons) i.name = unique(itemName(i.path, mode), i.id);
}

export function removeIcon(id: string): void {
  const i = icons.icons.findIndex((x) => x.id === id);

  if (i < 0) return;

  icons.icons.splice(i, 1);

  if (icons.selected === id) icons.selected = (icons.icons[i] ?? icons.icons[i - 1])?.id ?? '';
}

export async function buildIcons(): Promise<void> {
  if (icons.building || !icons.icons.length) return;

  icons.building = true;
  icons.progress = 0;
  icons.result = null;

  try {
    icons.result = await api.buildIcons(
      {
        folder: saveFolder(), size: icons.size, format: icons.format, trim: icons.trim, padding: icons.padding, background: icons.background,
        icons: icons.icons.map((i) => ({ path: i.path, name: i.name })),
      },
      (p) => (icons.progress = p),
    );
    flash(`${icons.result.files.length} icons built: copy them into ox_inventory/web/images`);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    icons.building = false;
  }
}
