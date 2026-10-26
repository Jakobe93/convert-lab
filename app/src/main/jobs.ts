// The conversion queue: runs the window's jobs two at a time, reports each one's state and
// progress, and keeps a history file for the History tab (not built yet; the file is written now
// so there is history to show when it is).
import { app } from 'electron';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { JobEvent, JobRequest } from '../shared/types';
import { convertJob } from './engine/convert';
import type { Hooks } from './engine/doc';
import type { Tools } from './engine/run';
import { log } from './log';

const PARALLEL = 2;
const running = new Map<string, AbortController>();
/** Cancelled while still waiting their turn. */
const dropped = new Set<string>();
const historyPath = join(app.getPath('userData'), 'history.jsonl');

async function remember(job: JobRequest, e: JobEvent): Promise<void> {
  try {
    await mkdir(app.getPath('userData'), { recursive: true });
    const entry = {
      when: new Date().toISOString(),
      source: job.path,
      kind: job.kind,
      target: job.target,
      state: e.state,
      out: e.out,
      outSize: e.outSize,
      error: e.error,
    };

    await appendFile(historyPath, JSON.stringify(entry) + '\n');
  } catch {
    // history is a convenience; a failed write never fails the job
  }
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function runJobs(tools: Tools, hooks: Hooks, jobs: JobRequest[], send: (e: JobEvent) => void): Promise<void> {
  const queue = [...jobs];

  for (const job of queue) send({ id: job.id, state: 'waiting', progress: 0 });

  async function worker(): Promise<void> {
    for (let job = queue.shift(); job; job = queue.shift()) {
      if (dropped.delete(job.id)) {
        send({ id: job.id, state: 'ready', progress: 0 });
        continue;
      }

      const control = new AbortController();
      let last = 0;

      running.set(job.id, control);
      send({ id: job.id, state: 'running', progress: 0 });

      try {
        const done = await convertJob(tools, hooks, job, (f) => {
          // At most a hundred progress messages per job.
          if (f - last >= 0.01) {
            last = f;
            send({ id: job.id, state: 'running', progress: f });
          }
        }, control.signal);
        const event: JobEvent = 'skipped' in done
          ? { id: job.id, state: 'skipped', progress: 1 }
          : { id: job.id, state: 'done', progress: 1, out: done.out, outSize: done.outSize };

        send(event);
        void remember(job, event);
      } catch (e) {
        const cancelled = control.signal.aborted;
        const event: JobEvent = { id: job.id, state: cancelled ? 'ready' : 'failed', progress: 0, error: cancelled ? undefined : errorText(e) };

        if (!cancelled) log('convert', `${job.path} -> ${job.target} failed: ${errorText(e)}`);

        send(event);
        if (!cancelled) void remember(job, event);
      } finally {
        running.delete(job.id);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(PARALLEL, jobs.length) }, worker));
}

export function cancelJob(id: string): void {
  const control = running.get(id);

  if (control) control.abort();
  else dropped.add(id);
}

export function cancelAll(): void {
  for (const c of running.values()) c.abort();
}
