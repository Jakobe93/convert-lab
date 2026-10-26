// The app's log file: helper output, failed requests and renderer errors, so a problem can be
// copied out and pasted. One file per run; the previous run's is kept as .1.
import { app } from 'electron';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

export const logDir = join(app.getPath('userData'), 'logs');
export const logPath = join(logDir, 'convert-lab.log');

/** How much of the log "Copy error log" puts on the clipboard. */
const COPY_LINES = 400;

export function startLog(): void {
  mkdirSync(logDir, { recursive: true });

  if (existsSync(logPath)) renameSync(logPath, `${logPath}.1`);

  log('app', `Convert Lab ${app.getVersion()} on ${process.platform} ${process.arch}`);
}

export function log(source: string, text: string): void {
  const stamp = new Date().toISOString();
  const lines = text.replace(/\s+$/, '').split(/\r?\n/).map((line) => `${stamp} [${source}] ${line}`);

  try {
    appendFileSync(logPath, lines.join('\n') + '\n');
  } catch {
    // logging must never take the app down
  }
}

export function logTail(): string {
  try {
    return readFileSync(logPath, 'utf8').split('\n').slice(-COPY_LINES).join('\n');
  } catch {
    return 'No log yet.';
  }
}
