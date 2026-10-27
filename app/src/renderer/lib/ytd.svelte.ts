// FiveM tab, Texture dictionary: the images and the .ytd they are packed into.
import { KIND_EXTS } from '../../shared/formats';
import type { Compression, YtdResult } from '../../shared/types';
import { TEXTURE_NAME, autoCompression, fitSize, textureBytes, textureName } from '../../shared/ytd';
import { api } from './api';
import { errorText, flash } from './shell.svelte';
import { joinPath, ui } from './ui.svelte';

export type Tex = {
  id: string;
  path: string;
  name: string;
  width: number;
  height: number;
  alpha: boolean;
  /** null follows the default */
  compression: Compression | null;
};

export const ytd = $state({
  textures: [] as Tex[],
  selected: '',
  name: 'nxt_textures',
  compression: 'auto' as 'auto' | Compression,
  mipmaps: true,
  pow2: true,
  building: false,
  progress: 0,
  step: '',
  result: null as YtdResult | null,
});

const images = new Set(KIND_EXTS.image);
let n = 0;

export function compressionOf(t: Tex): Compression {
  if (t.compression) return t.compression;

  return ytd.compression === 'auto' ? autoCompression(t.alpha) : ytd.compression;
}

export function setCompression(t: Tex, c: Compression): void {
  t.compression = c;
}

export function fit(t: Tex): { width: number; height: number } {
  return fitSize(t.width, t.height, ytd.pow2);
}

export function totalBytes(): number {
  return ytd.textures.reduce((sum, t) => {
    const f = fit(t);

    return sum + textureBytes(f.width, f.height, compressionOf(t), ytd.mipmaps);
  }, 0);
}

function unique(name: string): string {
  const taken = new Set(ytd.textures.map((t) => t.name));

  if (!taken.has(name)) return name;

  for (let i = 2; ; i++) if (!taken.has(`${name}_${i}`)) return `${name}_${i}`;
}

/** Images become textures; a dropped .ytd is opened and its textures saved as PNGs. */
export async function addTextures(paths: string[]): Promise<void> {
  const dicts = paths.filter((p) => p.toLowerCase().endsWith('.ytd'));
  const pics = paths.filter((p) => images.has(p.split('.').pop()?.toLowerCase() ?? ''));

  for (const d of dicts) await openYtd(d);

  if (!pics.length) {
    if (!dicts.length) flash('Drop images or a .ytd');
    return;
  }

  try {
    const infos = await api.imageInfo(pics);
    const known = new Set(ytd.textures.map((t) => t.path.toLowerCase()));

    for (const i of infos) {
      if (known.has(i.path.toLowerCase())) continue;

      const t: Tex = { id: `t${++n}`, path: i.path, name: unique(textureName(i.path)), width: i.width, height: i.height, alpha: i.alpha, compression: null };

      ytd.textures.push(t);

      if (!ytd.selected) ytd.selected = t.id;
    }

    if (ytd.textures.length === infos.length && infos[0]) ytd.name = textureName(infos[0].path).replace(/_\d+$/, '') + '_textures';
  } catch (e) {
    flash(errorText(e), true);
  }
}

export async function openYtd(path?: string): Promise<void> {
  const file = path ?? (await api.pickFiles('ytd'))[0];

  if (!file) return;

  try {
    const r = await api.exportYtd(file, ui.outFolder);

    flash(`${r.files.length} texture${r.files.length === 1 ? '' : 's'} saved as PNG`);
    await api.openPath(r.folder);
  } catch (e) {
    flash(errorText(e), true);
  }
}

export function removeTexture(id: string): void {
  const i = ytd.textures.findIndex((t) => t.id === id);

  if (i < 0) return;

  ytd.textures.splice(i, 1);

  if (ytd.selected === id) ytd.selected = (ytd.textures[i] ?? ytd.textures[i - 1])?.id ?? '';
}

export function problem(): string | null {
  if (!TEXTURE_NAME.test(ytd.name)) return 'Dictionary name: lower case letters, digits and _ only';
  if (!ytd.textures.length) return 'Add at least one image';

  const seen = new Set<string>();

  for (const t of ytd.textures) {
    if (!TEXTURE_NAME.test(t.name)) return `${t.name || '(empty)'}: lower case letters, digits and _ only`;
    if (seen.has(t.name)) return `Two textures are called ${t.name}`;

    seen.add(t.name);
  }

  return null;
}

export async function buildYtd(): Promise<void> {
  if (ytd.building) return;

  const bad = problem();

  if (bad) {
    flash(bad, true);
    return;
  }

  ytd.building = true;
  ytd.progress = 0;
  ytd.result = null;

  try {
    ytd.result = await api.buildYtd(
      { name: ytd.name, folder: ui.outFolder, mipmaps: ytd.mipmaps, pow2: ytd.pow2, textures: ytd.textures.map((t) => ({ path: t.path, name: t.name, compression: compressionOf(t) })) },
      (p, text) => {
        ytd.progress = p;
        ytd.step = text;
      },
    );
    flash(`Built ${ytd.name}.ytd: put it in your resource's stream/ folder`);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    ytd.building = false;
  }
}

export function streamFolder(): string {
  return joinPath(ui.outFolder, 'stream');
}
