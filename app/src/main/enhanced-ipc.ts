// Legacy to Enhanced's channels. Alchemist is the one the user chose (settings.alchemist), never
// a path from the window.
import { type BrowserWindow } from 'electron';
import type { EnhancedJob, JobEvent } from '../shared/types';
import { convertEnhanced, folderSize, scanResources } from './engine/enhanced';
import { history, runQueue, type Progress } from './jobs';

type Handle = (channel: string, fn: (...args: unknown[]) => unknown) => void;

const field = (v: object, key: string): unknown => Reflect.get(v, key);

function toJob(v: unknown): EnhancedJob | null {
  if (typeof v !== 'object' || v === null) return null;

  const [id, path, name, folder] = ['id', 'path', 'name', 'folder'].map((k) => field(v, k));
  const mode = field(v, 'mode');
  const writeTo = field(v, 'writeTo');
  const relaxed = field(v, 'relaxed');

  if (typeof id !== 'string' || typeof path !== 'string' || !path) return null;
  if (typeof name !== 'string' || !name || /[\\/]/.test(name) || typeof folder !== 'string' || !folder) return null;
  if (mode !== 'convert' && mode !== 'refine') return null;
  if (writeTo !== 'beside' && writeTo !== 'folder') return null;
  if (typeof relaxed !== 'boolean') return null;

  return { id, path, name, folder, mode, writeTo, relaxed };
}

export function registerEnhancedIpc(window: BrowserWindow, handle: Handle, alchemist: () => string | null): void {
  handle('enhanced:scan', (paths) => scanResources((Array.isArray(paths) ? paths : []).filter((p): p is string => typeof p === 'string')));

  handle('enhanced:run', (jobs) => {
    const exe = alchemist();

    if (!exe) throw new Error('Choose AlchemistCli.exe first');

    const list = (Array.isArray(jobs) ? jobs : []).map(toJob).filter((j): j is EnhancedJob => j !== null);
    const send = (e: JobEvent) => window.webContents.send('enhanced:event', e);
    const work = async (job: EnhancedJob, onProgress: Progress, signal: AbortSignal) => {
      const done = await convertEnhanced([exe], job, onProgress, signal);

      return { ...done, outSize: await folderSize(done.out) };
    };

    return runQueue(list, work, send, (job, state, ms, done, error) => {
      void history.add({
        kind: 'fivem',
        name: job.name,
        source: job.path,
        from: 'Legacy',
        to: job.writeTo === 'beside' ? 'Enhanced · stream_enhanced' : 'Enhanced · new folder',
        state,
        out: done?.out,
        before: 0,
        after: done?.outSize,
        ms,
        error,
      });
    });
  });
}
