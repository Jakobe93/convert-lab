// Updates itself from this repo's own Releases. The repo is public, so no token is needed. While it
// was private GitHub wanted one: a read-only token pasted into Tools > Update access, kept on this
// PC encrypted with Windows' own protection (safeStorage). A saved token is still used, so the app
// keeps updating if the repo goes private again. It is never in the installer or a repo.
import { app, net, safeStorage } from 'electron';
import { autoUpdater, type ProgressInfo } from 'electron-updater';
import { existsSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { UpdateCheck } from '../shared/types';
import { log } from './log';

const OWNER = 'Jakobe93';
const REPO = 'convert-lab';
const tokenPath = join(app.getPath('userData'), 'update-token.bin');

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.logger = {
  info: (m: unknown) => log('update', String(m)),
  warn: (m: unknown) => log('update', String(m)),
  error: (m: unknown) => log('update', String(m)),
  debug: () => undefined,
};

async function readToken(): Promise<string | null> {
  if (!existsSync(tokenPath)) return null;

  try {
    return safeStorage.decryptString(await readFile(tokenPath));
  } catch (e) {
    log('update', `the saved token could not be read: ${e instanceof Error ? e.message : String(e)}`);

    return null;
  }
}

export function hasToken(): boolean {
  return existsSync(tokenPath);
}

/** GitHub's own answer for the repo, with the token when there is one. */
async function github(path: string, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'convert-lab' };

  if (token) headers.authorization = `Bearer ${token}`;

  return net.fetch(`https://api.github.com/repos/${OWNER}/${REPO}${path}`, { headers });
}

/** Checks the token against GitHub, then keeps it. An empty token removes the saved one. */
export async function setToken(token: string): Promise<void> {
  const text = token.trim();

  if (!text) {
    await rm(tokenPath, { force: true });
    return;
  }

  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows cannot encrypt the token on this PC');

  const response = await github('', text);

  if (response.status === 401) throw new Error('GitHub does not accept that token (wrong, or it has expired)');
  if (response.status === 404) throw new Error(`That token cannot see ${OWNER}/${REPO}: give it access to that repo`);
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);

  await writeFile(tokenPath, safeStorage.encryptString(text));
}

/** The release's "What's new": its notes, one line each. */
async function releaseNotes(version: string, token: string | null): Promise<string[]> {
  try {
    const response = await github(`/releases/tags/v${version}`, token);

    if (!response.ok) return [];

    const release: unknown = await response.json();
    const body = typeof release === 'object' && release !== null && 'body' in release ? release.body : '';

    if (typeof body !== 'string') return [];

    return body
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*(?:[-*•]|devlog:)\s*/i, '').trim())
      .filter(Boolean)
      .slice(0, 8);
  } catch {
    return [];
  }
}

export async function checkUpdate(): Promise<UpdateCheck> {
  if (!app.isPackaged) return { kind: 'dev' };

  const token = await readToken();
  const found = await checkWith(token);

  // A saved token GitHub no longer takes: the public repo needs none
  return found.kind === 'refused' && token ? checkWith(null) : found;
}

async function checkWith(token: string | null): Promise<UpdateCheck> {
  const feed = { provider: 'github' as const, owner: OWNER, repo: REPO };

  autoUpdater.setFeedURL(token ? { ...feed, private: true, token } : feed);

  try {
    const result = await autoUpdater.checkForUpdates();

    if (!result?.isUpdateAvailable) return { kind: 'none' };

    const version = result.updateInfo.version;

    return { kind: 'available', version, notes: await releaseNotes(version, token) };
  } catch (e) {
    const text = e instanceof Error ? e.message : String(e);

    // A release without latest.yml: nothing to update to.
    if (text.includes('ERR_UPDATER_CHANNEL_FILE_NOT_FOUND') || text.includes('Cannot find latest.yml')) {
      return { kind: 'none' };
    }

    // An expired or removed token: GitHub says 401 (403 when it is not allowed).
    if (/\b(401|403)\b/.test(text)) return { kind: 'refused' };

    // No token and GitHub cannot find the repo: it has gone private again
    if (!token && /\b404\b/.test(text)) return { kind: 'no-token' };

    throw e;
  }
}

/** Downloads the update found by the last check, then `beforeQuit` stops running conversions (the
 * installer replaces the bundled tools they use), and the installer runs without asking and opens the app again. */
export async function installUpdate(onProgress: (fraction: number) => void, beforeQuit: () => void): Promise<void> {
  const listener = (p: ProgressInfo) => onProgress(p.percent / 100);

  autoUpdater.on('download-progress', listener);

  try {
    await autoUpdater.downloadUpdate();
  } finally {
    autoUpdater.off('download-progress', listener);
  }

  log('update', 'downloaded; closing to install');
  beforeQuit();
  autoUpdater.quitAndInstall(true, true);
}
