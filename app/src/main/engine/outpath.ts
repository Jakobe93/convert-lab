// Where a conversion writes: the folder (next to the source or the output folder), the name from
// the template, and what happens when that file is already there.
import { existsSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve } from 'node:path';
import type { Output } from '../../shared/types';

/** The source name without its extension; ".tar.gz" counts as one extension. */
export function stem(path: string): string {
  const name = basename(path);

  if (/\.tar\.(gz|bz2|xz)$/i.test(name)) return name.replace(/\.tar\.(gz|bz2|xz)$/i, '');

  return name.slice(0, name.length - extname(name).length) || name;
}

function clean(name: string): string {
  return name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').trim() || 'output';
}

/** For a folder output (frames, pages, an unpacked archive) the folder's name gets this suffix. */
export function folderSuffix(target: string): string {
  if (target.startsWith('frames-')) return '_frames';
  if (target.startsWith('pages-')) return '_pages';

  return '';
}

export type OutPlan = { path: string; isFolder: boolean };

/** null when the file exists and the policy is skip. Never returns the source itself. */
export async function planOutput(source: string, target: string, ext: string, output: Output): Promise<OutPlan | null> {
  const dir = output.saveTo === 'source' || !output.folder ? dirname(source) : output.folder;
  const name = clean(output.nameTemplate.replaceAll('{name}', stem(source)) || stem(source));
  const isFolder = ext === '';
  const base = isFolder ? `${name}${folderSuffix(target)}` : name;
  const make = (n: string) => join(dir, isFolder ? n : `${n}.${ext}`);

  await mkdir(dir, { recursive: true });

  let path = make(base);
  const isSource = (p: string) => resolve(p).toLowerCase() === resolve(source).toLowerCase();

  if (existsSync(path) || isSource(path)) {
    if (output.exists === 'skip' && !isSource(path)) return null;

    if (output.exists === 'rename' || isSource(path)) {
      for (let i = 1; existsSync(path) || isSource(path); i++) path = make(`${base} (${i})`);
    } else if (isFolder) {
      await rm(path, { recursive: true, force: true });
    }
  }

  return { path, isFolder };
}
