// Legacy to Enhanced: finds resources with streamed models and textures and runs Cfx's Alchemist
// (AlchemistCli.exe, from the Cfx Portal; it is not bundled) on them. FiveM for GTAV Enhanced
// loads a resource's stream_enhanced/ instead of its stream/ when it has one, so by default the
// converted files go there and the resource works on both.
import { existsSync } from 'node:fs';
import { mkdir, open, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { ENHANCED_EXTS, type EnhancedExt, type EnhancedJob, type EnhancedResource } from '../../shared/types';
import { run, ToolError } from './run';

const MANIFESTS = ['fxmanifest.lua', '__resource.lua'];
const SKIP = new Set(['node_modules', '.git', 'stream', 'stream_enhanced', 'web', 'html', 'ui']);
const isAsset = (ext: string): ext is EnhancedExt => ENHANCED_EXTS.some((e) => e === ext);
const extOf = (file: string): string => extname(file).slice(1).toLowerCase();

const isResource = (dir: string) => MANIFESTS.some((m) => existsSync(join(dir, m)));

async function dirs(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);

  return entries.filter((e) => e.isDirectory() && !SKIP.has(e.name.toLowerCase())).map((e) => join(dir, e.name));
}

/** Every resource folder at or under `dir` (categories like [maps] included). */
async function findResources(dir: string, depth = 0): Promise<string[]> {
  if (isResource(dir)) return [dir];
  if (depth > 5) return [];

  const found = await Promise.all((await dirs(dir)).map((d) => findResources(d, depth + 1)));

  return found.flat();
}

/** Every file under `dir`, with its path. */
async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(entries.map((e) => {
    const path = join(dir, e.name);

    return e.isDirectory() ? walk(path) : [path];
  }));

  return nested.flat();
}

/**
 * A plain game resource file starts with "RSC7". An escrowed one is encrypted by Cfx and does
 * not, so Alchemist cannot read it. [VERIFY] on real escrowed assets.
 */
async function isPlain(path: string): Promise<boolean> {
  const file = await open(path, 'r');

  try {
    const head = Buffer.alloc(4);

    await file.read(head, 0, 4, 0);

    return head.toString('latin1') === 'RSC7';
  } finally {
    await file.close();
  }
}

async function scanOne(path: string, id: string): Promise<EnhancedResource | null> {
  const stream = join(path, 'stream');

  if (!existsSync(stream)) return null;

  const counts: Record<EnhancedExt, number> = { ydr: 0, ytd: 0, yft: 0, ydd: 0, ypt: 0 };
  let escrowed = 0;

  for (const file of await walk(stream)) {
    const ext = extOf(file);

    if (!isAsset(ext)) continue;

    counts[ext]++;
    if (!(await isPlain(file).catch(() => false))) escrowed++;
  }

  if (!Object.values(counts).some(Boolean)) return null;

  return { id, name: basename(path), path, counts, escrowed, enhanced: existsSync(join(path, 'stream_enhanced')) };
}

/** The resources in the dropped folders that have models or textures to convert. */
export async function scanResources(paths: string[]): Promise<EnhancedResource[]> {
  const folders = [...new Set((await Promise.all(paths.map((p) => findResources(p)))).flat())];
  const found = await Promise.all(folders.map((f, i) => scanOne(f, `r${Date.now().toString(36)}${i}`)));

  return found.filter((r): r is EnhancedResource => r !== null);
}

async function countConverted(dir: string): Promise<number> {
  return (await walk(dir)).filter((f) => isAsset(extOf(f))).length;
}

/** Alchemist's words, plainly, for a run that stopped. */
function alchemistError(e: unknown): ToolError {
  const text = e instanceof Error ? e.message : String(e);

  if (text === 'Cancelled') return new ToolError('Cancelled');

  // Its first run asks to accept the terms, which only a person can do
  if (/terms of service|accept the terms|\btelemetry\b/i.test(text)) {
    return new ToolError(`Alchemist wants its terms accepted first: open AlchemistCli.exe once yourself, answer its questions, then try again.\n${text}`);
  }

  return new ToolError(text);
}

/**
 * Runs Alchemist on one resource. `command` is AlchemistCli.exe, or [node, a script] in the tests.
 * The output is written to a temporary folder first and moved into place only when it worked.
 */
export async function convertEnhanced(
  command: string[],
  job: EnhancedJob,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<{ out: string; items: number; report: string }> {
  const [exe, ...pre] = command;

  if (!exe) throw new ToolError('Choose AlchemistCli.exe first');

  const input = job.writeTo === 'beside' ? join(job.path, 'stream') : job.path;
  const out = job.writeTo === 'beside' ? join(job.path, 'stream_enhanced') : join(job.folder, job.name);
  const temp = `${out}.converting`;
  const args = [input, temp, '-f', '-j8'];
  const lines: string[] = [];

  if (!existsSync(input)) throw new ToolError(`${job.name} has no stream folder`);

  if (job.mode === 'refine') args.push('--refine');
  if (job.relaxed) args.push('--relaxed');

  await rm(temp, { recursive: true, force: true });
  await mkdir(dirname(temp), { recursive: true });

  try {
    await run(exe, [...pre, ...args], {
      signal,
      noInput: true,
      onLine: (line) => {
        lines.push(line);

        // "12/51" or "23%" in a line, when it says how far it is [VERIFY] Alchemist's output
        const of = /(\d+)\s*\/\s*(\d+)/.exec(line);
        const pct = /(\d{1,3})\s*%/.exec(line);

        if (of?.[1] && of[2] && Number(of[2]) > 0) onProgress(Math.min(0.95, Number(of[1]) / Number(of[2])));
        else if (pct?.[1]) onProgress(Math.min(0.95, Number(pct[1]) / 100));
      },
    });
  } catch (e) {
    await rm(temp, { recursive: true, force: true });
    throw alchemistError(e);
  }

  if (!existsSync(temp)) throw new ToolError(`Alchemist finished without writing anything\n${lines.slice(-8).join('\n')}`);

  await rm(out, { recursive: true, force: true });
  await rename(temp, out);

  const items = await countConverted(out);
  const report = [`${items} converted`, ...lines.filter((l) => l.trim()).slice(-12)].join('\n');

  await mkdir(job.folder, { recursive: true });
  await writeFile(reportPath(job), `${job.path}\n${out}\n\n${lines.join('\n')}\n`);

  return { out, items, report };
}

/** Where a run's full output is kept: beside the converted resources, never in stream_enhanced/. */
export const reportPath = (job: Pick<EnhancedJob, 'folder' | 'name'>): string => join(job.folder, `${job.name}.report.txt`);

/** Bytes in a folder, for History. */
export async function folderSize(dir: string): Promise<number> {
  const sizes = await Promise.all((await walk(dir)).map((f) => stat(f).then((s) => s.size, () => 0)));

  return sizes.reduce((a, b) => a + b, 0);
}
