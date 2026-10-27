// Inventory icons: any image to a square PNG / WEBP named after its item, the way ox_inventory
// looks them up (web/images/<item>.png).
import { spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { IconBuild, IconResult } from '../../shared/types';
import { magick, type Tools } from './run';

export const ITEM_NAME = /^[A-Za-z0-9_-]+$/;

/** A small preview of an image for the icon grid, as a data URL. */
export async function thumbnail(tools: Tools, path: string, size = 160): Promise<string> {
  const png = await magickBuffer(tools, [`${path}[0]`, '-auto-orient', '-thumbnail', `${size}x${size}`, 'png:-']);

  return `data:image/png;base64,${png.toString('base64')}`;
}

/** ImageMagick with its output on stdout. */
async function magickBuffer(tools: Tools, args: string[]): Promise<Buffer> {
  const [cmd, ...pre] = tools.magick;

  return new Promise((resolve, reject) => {
    const child = spawn(cmd ?? 'magick', [...pre, ...args], { windowsHide: true });
    const out: Buffer[] = [];
    let err = '';

    child.stdout.on('data', (c: Buffer) => out.push(c));
    child.stderr.on('data', (c: Buffer) => (err += c.toString()));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(err.trim() || `ImageMagick exit ${code}`))));
  });
}

const BACKGROUND = { transparent: 'none', black: 'black', white: 'white' } as const;

export async function buildIcons(tools: Tools, b: IconBuild, onProgress: (f: number, text: string) => void): Promise<IconResult> {
  if (!b.icons.length) throw new Error('Add at least one image');

  const seen = new Set<string>();

  for (const i of b.icons) {
    if (!ITEM_NAME.test(i.name)) throw new Error(`${i.name || '(empty)'}: letters, digits, - and _ only`);
    if (seen.has(i.name.toLowerCase())) throw new Error(`Two icons are called ${i.name}`);

    seen.add(i.name.toLowerCase());
  }

  await mkdir(b.folder, { recursive: true });

  const inner = Math.max(1, Math.round(b.size * (1 - 2 * Math.min(0.25, Math.max(0, b.padding)))));
  const files: string[] = [];
  let bytes = 0;

  for (const [n, icon] of b.icons.entries()) {
    onProgress(n / b.icons.length, icon.name);

    const out = join(b.folder, `${icon.name}.${b.format}`);

    await magick(tools, [
      `${icon.path}[0]`, '-auto-orient',
      // Trim cuts the empty border so every item fills its square the same way.
      ...(b.trim ? ['-trim', '+repage'] : []),
      '-resize', `${inner}x${inner}`,
      '-background', BACKGROUND[b.background], '-gravity', 'center', '-extent', `${b.size}x${b.size}`,
      ...(b.background === 'transparent' ? [] : ['-alpha', 'remove', '-alpha', 'off']),
      ...(b.format === 'webp' ? ['-quality', '90'] : []),
      '-strip', out,
    ]);

    files.push(out);
    bytes += (await stat(out)).size;
  }

  onProgress(1, 'Done');

  return { folder: b.folder, files, bytes };
}
