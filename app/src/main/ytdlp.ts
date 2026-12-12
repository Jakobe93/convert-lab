// yt-dlp has to keep up with the sites it reads (YouTube changes often), so the copy the app runs
// lives in the user's app data, starts as the bundled one, and updates itself (yt-dlp -U) at most
// once a day. An update that fails leaves the copy as it was.
import { app } from 'electron';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { run } from './engine/run';
import { log } from './log';

const DAY = 24 * 60 * 60 * 1000;

let pending: Promise<string> | null = null;

async function version(exe: string): Promise<string> {
  try {
    return (await run(exe, ['--version'])).trim();
  } catch {
    return '';
  }
}

async function prepare(bundled: string): Promise<string> {
  // yt-dlp on PATH (development): used as it is
  if (!isAbsolute(bundled)) return bundled;

  const dir = join(app.getPath('userData'), 'yt-dlp');
  const exe = join(dir, 'yt-dlp.exe');
  const stamp = join(dir, 'checked.txt');

  await mkdir(dir, { recursive: true });

  // yt-dlp versions are dates (2026.12.06), so they compare as text
  if (!existsSync(exe) || (await version(bundled)) > (await version(exe))) await copyFile(bundled, exe);

  const checked = Number(await readFile(stamp, 'utf8').catch(() => '0'));

  if (Date.now() - checked > DAY) {
    try {
      const said = await run(exe, ['-U'], { signal: AbortSignal.timeout(90_000) });

      log('yt-dlp', said.trim().split(/\r?\n/).pop() ?? '');
      await writeFile(stamp, String(Date.now()));
    } catch (e) {
      log('yt-dlp', `update failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return exe;
}

/** The yt-dlp to run: copied and updated the first time it is asked for in a session. */
export function ytdlpPath(bundled: string): Promise<string> {
  pending ??= prepare(bundled).catch((e: unknown) => {
    pending = null;
    throw e;
  });

  return pending;
}
