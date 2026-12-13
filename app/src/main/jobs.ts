// The queues: runs a list of jobs two at a time, reports each one's state and progress, lets any
// one be cancelled, and writes each finished job to the history (the History tab).
import { app } from 'electron';
import { basename, extname, join } from 'node:path';
import { targetSummary } from '../shared/formats';
import type { CombineJob, HistoryEntry, JobEvent, JobRequest } from '../shared/types';
import { convertJob } from './engine/convert';
import { combinePdfs } from './engine/pdfcombine';
import type { Hooks } from './engine/doc';
import { History } from './engine/history';
import type { Tools } from './engine/run';
import { log } from './log';

const PARALLEL = 2;
const running = new Map<string, AbortController>();
/** Cancelled while still waiting their turn. */
const dropped = new Set<string>();

export const history = new History(join(app.getPath('userData'), 'history.jsonl'));

export type Progress = (fraction: number, detail?: { speed?: number; eta?: number }) => void;
type Work<T> = (job: T, onProgress: Progress, signal: AbortSignal) => Promise<{ out?: string; outSize?: number; items?: number; report?: string; skipped?: boolean }>;
type Remember<T> = (job: T, state: HistoryEntry['state'], ms: number, done?: { out?: string; outSize?: number }, error?: string) => void;

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function runQueue<T extends { id: string }>(jobs: T[], work: Work<T>, send: (e: JobEvent) => void, remember?: Remember<T>): Promise<void> {
  const queue = [...jobs];

  for (const job of queue) send({ id: job.id, state: 'waiting', progress: 0 });

  async function worker(): Promise<void> {
    for (let job = queue.shift(); job; job = queue.shift()) {
      if (dropped.delete(job.id)) {
        send({ id: job.id, state: 'ready', progress: 0 });
        continue;
      }

      const control = new AbortController();
      const started = Date.now();
      let last = 0;

      running.set(job.id, control);
      send({ id: job.id, state: 'running', progress: 0 });

      try {
        const done = await work(job, (f, detail) => {
          // At most a hundred progress messages per job.
          if (f - last >= 0.01) {
            last = f;
            send({ id: job.id, state: 'running', progress: f, speed: detail?.speed, eta: detail?.eta });
          }
        }, control.signal);

        if (done.skipped) {
          send({ id: job.id, state: 'skipped', progress: 1 });
          remember?.(job, 'skipped', Date.now() - started);
        } else {
          send({ id: job.id, state: 'done', progress: 1, out: done.out, outSize: done.outSize, items: done.items, report: done.report });
          remember?.(job, 'done', Date.now() - started, done);
        }
      } catch (e) {
        const cancelled = control.signal.aborted;

        if (!cancelled) log('queue', `${job.id} failed: ${errorText(e)}`);

        send({ id: job.id, state: cancelled ? 'ready' : 'failed', progress: 0, error: cancelled ? undefined : errorText(e) });
        remember?.(job, cancelled ? 'cancelled' : 'failed', Date.now() - started, undefined, cancelled ? undefined : errorText(e));
      } finally {
        running.delete(job.id);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(PARALLEL, jobs.length) }, worker));
}

/** The Convert tab's queue. */
export function runJobs(tools: Tools, hooks: Hooks, jobs: JobRequest[], send: (e: JobEvent) => void): Promise<void> {
  return runQueue(jobs, async (job, onProgress, signal) => {
    const done = await convertJob(tools, hooks, job, onProgress, signal);

    return 'skipped' in done ? { skipped: true } : done;
  }, send, (job, state, ms, done, error) => {
    void history.add({
      name: basename(job.path),
      source: job.path,
      kind: job.kind,
      from: extname(job.path).slice(1).toUpperCase(),
      to: targetSummary(job.kind, job.target, job.settings),
      target: job.target,
      settings: job.settings,
      state,
      out: done?.out,
      before: job.size ?? 0,
      after: done?.outSize,
      ms,
      error,
    });
  });
}

/** One PDF from several: one job, written to History as one entry. */
export function runCombine(job: CombineJob, send: (e: JobEvent) => void): Promise<void> {
  return runQueue([job], (j, onProgress, signal) => combinePdfs(j, onProgress, signal), send, (j, state, ms, done, error) => {
    void history.add({
      name: done?.out ? basename(done.out) : `${basename(j.sources[0]?.path ?? 'combined')} and ${j.sources.length - 1} more`,
      source: j.sources[0]?.path ?? '',
      kind: 'pdf',
      from: `PDF × ${j.sources.length}`,
      to: 'One PDF',
      state,
      out: done?.out,
      before: 0,
      after: done?.outSize,
      ms,
      error,
    });
  });
}

export function cancelJob(id: string): void {
  const control = running.get(id);

  if (control) control.abort();
  else dropped.add(id);
}

export function cancelAll(): void {
  for (const c of running.values()) c.abort();
}
