// Archives with 7-Zip: unpack anything it reads (zip, 7z, rar, tar and the compressed tars),
// or repack the contents as another format.
import { copyFile, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ArchiveSettings } from '../../shared/formats';
import { run, type Tools } from './run';

const LEVEL = { store: '0', normal: '5', max: '9' } as const;

function sevenZip(tools: Tools, args: string[], onProgress: (f: number) => void, signal?: AbortSignal): Promise<string> {
  return run(tools.sevenZip, [...args, '-y', '-bsp1', '-bso0'], {
    signal,
    onLine: (line) => {
      const all = [...line.matchAll(/(\d{1,3})%/g)];
      const last = all[all.length - 1];

      if (last?.[1]) onProgress(Math.min(0.99, Number(last[1]) / 100));
    },
  });
}

/** Unpacks into `dir`. A .tar.gz comes out of the first pass as one .tar, which is unpacked too. */
async function unpack(tools: Tools, path: string, dir: string, onProgress: (f: number) => void, signal?: AbortSignal): Promise<void> {
  await mkdir(dir, { recursive: true });
  await sevenZip(tools, ['x', path, `-o${dir}`], (f) => onProgress(f * 0.9), signal);

  const entries = await readdir(dir);
  const only = entries.length === 1 ? entries[0] : undefined;

  if (only && /\.tar$/i.test(only)) {
    const tar = join(dir, only);

    await sevenZip(tools, ['x', tar, `-o${dir}`], () => undefined, signal);
    await rm(tar, { force: true });
  }
}

export async function convertArchive(
  tools: Tools,
  path: string,
  target: string,
  out: string,
  s: ArchiveSettings,
  onProgress: (f: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (target === 'extract') {
    await unpack(tools, path, out, onProgress, signal);
    return;
  }

  const work = await mkdtemp(join(tmpdir(), 'convertlab-'));

  try {
    const files = join(work, 'files');

    await unpack(tools, path, files, (f) => onProgress(f * 0.5), signal);

    const level = `-mx=${LEVEL[s.level]}`;
    const pack = (f: number) => onProgress(0.5 + f * 0.5);

    if (target === 'tar.gz') {
      const tar = join(work, 'all.tar');

      await sevenZip(tools, ['a', '-ttar', tar, join(files, '*')], () => undefined, signal);
      await sevenZip(tools, ['a', '-tgzip', level, join(work, 'all.tar.gz'), tar], pack, signal);
      // The temp folder can be on another drive than the output, so copy rather than rename.
      await copyFile(join(work, 'all.tar.gz'), out);
      return;
    }

    const type = target === 'zip' ? 'zip' : target === '7z' ? '7z' : 'tar';

    await sevenZip(tools, ['a', `-t${type}`, ...(type === 'tar' ? [] : [level]), out, join(files, '*')], pack, signal);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** Zips a folder (the FiveM tools' "Zip it"), next to it. */
export async function zipFolder(tools: Tools, folder: string): Promise<string> {
  const out = `${folder}.zip`;

  await rm(out, { force: true });
  await sevenZip(tools, ['a', '-tzip', out, folder], () => undefined);

  return out;
}
