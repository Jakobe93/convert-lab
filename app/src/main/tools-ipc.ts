// The FiveM tools' and History's channels. Each build is written to History when it finishes.
import { type BrowserWindow } from 'electron';
import { stat } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import type { FontInfo, FontPlan, GameFile, HistoryEntry, IconBuild, NuiJob, VehicleBuild, VehiclePack, XmlJob, YtdBuild } from '../shared/types';
import { buildFonts, fontInfo, planFonts, previewFont } from './engine/fonts';
import { buildIcons, thumbnail } from './engine/icons';
import { convertNui } from './engine/nui';
import type { Tools } from './engine/run';
import { buildVehicle, dropPack, readPack } from './engine/vehicle';
import { convertXml, describe } from './engine/xml';
import { buildYtd, exportYtd, imageInfo } from './engine/ytd';
import { history, runQueue } from './jobs';

type Handle = (channel: string, fn: (...args: unknown[]) => unknown) => void;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function need<T>(value: unknown, ok: (v: Record<string, unknown>) => boolean, what: string): T {
  if (!isObject(value) || !ok(value)) throw new Error(`bad ${what}`);

  return value as T;
}

/** Built artifacts' total size, for History. */
async function bytesOf(paths: string[]): Promise<number> {
  let total = 0;

  for (const p of paths) total += await stat(p).then((s) => s.size).catch(() => 0);

  return total;
}

function remember(e: Omit<HistoryEntry, 'id' | 'when' | 'kind'>): void {
  void history.add({ kind: 'fivem', ...e });
}

/** "PNG × 24", or "AUDIO × 5" when the files are of different types. */
function fromLabel(paths: string[], kind: string): string {
  const exts = new Set(paths.map((p) => extname(p).slice(1).toUpperCase()));
  const one = exts.size === 1 ? [...exts][0] : kind;

  return paths.length > 1 ? `${one} × ${paths.length}` : one ?? kind;
}

export function registerToolIpc(window: BrowserWindow, tools: Tools, handle: Handle, gta: () => string | null): void {
  const progress = (p: number, text: string) => window.webContents.send('tool:progress', { progress: p, text });
  const packs = new Map<string, VehiclePack>();

  handle('image:info', (paths) => Promise.all(strings(paths).map((p) => imageInfo(tools, p))));
  handle('image:thumb', (path) => (typeof path === 'string' ? thumbnail(tools, path) : ''));

  handle('ytd:build', async (value) => {
    const b = need<YtdBuild>(value, (v) => typeof v.name === 'string' && Array.isArray(v.textures), 'texture build');
    const started = Date.now();
    const paths = b.textures.map((t) => t.path);
    const before = await bytesOf(paths);

    try {
      const r = await buildYtd(tools, b, progress);

      remember({
        name: `${b.name}.ytd`,
        source: dirname(paths[0] ?? ''),
        from: fromLabel(paths, 'IMAGE'),
        to: 'Texture dictionary',
        state: 'done',
        out: r.file,
        before,
        after: r.bytes,
        ms: Date.now() - started,
      });

      return r;
    } catch (e) {
      remember({
        name: `${b.name}.ytd`,
        source: dirname(paths[0] ?? ''),
        from: fromLabel(paths, 'IMAGE'),
        to: 'Texture dictionary',
        state: 'failed',
        before,
        ms: Date.now() - started,
        error: String(e),
      });
      throw e;
    }
  });
  handle('ytd:export', (path, folder) => {
    if (typeof path !== 'string' || typeof folder !== 'string') throw new Error('bad ytd export');

    return exportYtd(tools, path, folder);
  });

  handle('icons:build', async (value) => {
    const b = need<IconBuild>(value, (v) => typeof v.folder === 'string' && Array.isArray(v.icons), 'icon build');
    const started = Date.now();
    const paths = b.icons.map((i) => i.path);
    const r = await buildIcons(tools, b, progress);

    remember({
      name: basename(b.folder),
      source: dirname(paths[0] ?? ''),
      from: fromLabel(paths, 'IMAGE'),
      to: 'Inventory icons',
      state: 'done',
      out: b.folder,
      before: await bytesOf(paths),
      after: r.bytes,
      ms: Date.now() - started,
    });

    return r;
  });

  handle('vehicle:read', async (path) => {
    if (typeof path !== 'string') throw new Error('bad vehicle path');

    const pack = await readPack(tools, path, gta());

    for (const old of packs.values()) void dropPack(old);
    packs.clear();
    packs.set(pack.root, pack);

    return pack;
  });
  handle('vehicle:part', (root, part) => {
    if (typeof root !== 'string' || typeof part !== 'string' || !packs.has(root)) throw new Error('bad part');

    return join(root, part);
  });
  handle('vehicle:build', async (value) => {
    const b = need<VehicleBuild>(value, (v) => typeof v.resource === 'string' && isObject(v.pack), 'vehicle build');
    const pack = packs.get(b.pack.root);

    if (!pack) throw new Error('Open the dlc.rpf again');

    const started = Date.now();
    const r = await buildVehicle(tools, { ...b, pack });

    remember({
      name: b.resource,
      source: pack.source,
      from: extname(pack.source) ? 'RPF' : 'FOLDER',
      to: 'Addon vehicle',
      state: 'done',
      out: r.folder,
      before: 0,
      ms: Date.now() - started,
    });

    return r;
  });

  handle('xml:describe', (paths) => Promise.all(strings(paths).map((p) => describe(p))));
  handle('xml:run', (jobs) => {
    const list = Array.isArray(jobs) ? jobs.map((j) => need<XmlJob & { id: string }>(j, (v) => typeof v.id === 'string' && isObject(v.file), 'xml job')) : [];

    return runQueue(list, async (job) => {
      const r = await convertXml(tools, job);

      return 'skipped' in r ? { skipped: true } : { out: r.out, items: r.items };
    }, (e) => window.webContents.send('xml:event', e), (job, state, ms, done, error) => {
      const f: GameFile = job.file;

      remember({
        name: f.name,
        source: f.path,
        from: extname(f.name).slice(1).toUpperCase(),
        to: f.direction === 'to-xml' ? 'XML' : 'Game file',
        state,
        out: done?.out,
        before: 0,
        ms,
        error,
      });
    });
  });

  handle('nui:run', (jobs) => {
    const list = Array.isArray(jobs) ? jobs.map((j) => need<NuiJob>(j, (v) => typeof v.id === 'string' && typeof v.path === 'string', 'nui job')) : [];

    return runQueue(list, async (job, onProgress, signal) => {
      const r = await convertNui(tools, job, onProgress, signal);

      return { out: r.out, outSize: r.bytes };
    }, (e) => window.webContents.send('nui:event', e), (job, state, ms, done, error) => {
      remember({
        name: basename(job.path),
        source: job.path,
        from: extname(job.path).slice(1).toUpperCase(),
        to: `NUI ${job.preset}`,
        state,
        out: done?.out,
        before: 0,
        after: done?.outSize,
        ms,
        error,
      });
    });
  });

  handle('font:info', (paths) => Promise.all(strings(paths).map((p) => fontInfo(p))));
  handle('font:plan', (plan) => planFonts(need<FontPlan>(plan, (v) => Array.isArray(v.fonts), 'font plan')));
  handle('font:preview', (font, plan) => previewFont(need<FontInfo>(font, (v) => typeof v.path === 'string', 'font'), need<FontPlan>(plan, (v) => Array.isArray(v.fonts), 'font plan')));
  handle('font:build', async (plan) => {
    const p = need<FontPlan>(plan, (v) => Array.isArray(v.fonts), 'font plan');
    const started = Date.now();
    const r = await buildFonts(p);

    remember({
      name: p.fonts[0]?.family ?? 'fonts', source: dirname(p.fonts[0]?.path ?? ''), from: fromLabel(p.fonts.map((f) => f.path), 'FONT'), to: p.format.toUpperCase(),
      state: 'done', out: r.folder, before: p.fonts.reduce((n, f) => n + f.size, 0), after: r.fonts.reduce((n, f) => n + f.bytes, 0), ms: Date.now() - started,
    });

    return r;
  });

  handle('history:list', () => history.list());
  handle('history:remove', (id) => {
    if (typeof id === 'string') return history.remove(id);
  });
}
