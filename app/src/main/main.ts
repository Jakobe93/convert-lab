import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, net, protocol, shell } from 'electron';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, normalize, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { KIND_EXTS } from '../shared/formats';
import { isOpenTarget, type AppSettings, type CombineJob, type JobRequest, type OpenTarget, type SoundBuild } from '../shared/types';
import { zipFolder } from './engine/archive';
import { expand, probe } from './engine/probe';
import { run } from './engine/run';
import { buildSound } from './engine/sound';
import { cancelAll, cancelJob, history, runCombine, runJobs } from './jobs';
import { registerDownloadIpc } from './download-ipc';
import { registerEnhancedIpc } from './enhanced-ipc';
import { registerToolIpc } from './tools-ipc';
import { log, logDir, logPath, logTail, startLog } from './log';
import { pdfHooks, setPageUrl } from './pdf';
import { selfTest } from './selftest';
import { toolPaths, toolVersions } from './tools';
import { checkUpdate, hasToken, installUpdate, setToken } from './updates';

// Bundled to CommonJS (scripts/build-electron.mjs), so __dirname is dist/main.
const here = __dirname;
const renderer = join(here, '..', 'renderer');
const userData = app.getPath('userData');
const settingsPath = join(userData, 'settings.json');
const tools = toolPaths();
const RELEASES = 'https://github.com/Jakobe93/convert-lab/releases';

let settings: AppSettings = { outFolder: join(app.getPath('documents'), 'Convert Lab') };

// app:// serves the window's own files (pdf.js needs a real origin for its worker); media:// lets
// the window play a local sound for the FiveM tool's preview.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

async function loadSettings(): Promise<void> {
  try {
    const value: unknown = JSON.parse(await readFile(settingsPath, 'utf8'));

    if (typeof value !== 'object' || value === null) return;
    if ('outFolder' in value && typeof value.outFolder === 'string' && value.outFolder) settings.outFolder = value.outFolder;
    if ('gta' in value && typeof value.gta === 'string' && value.gta) settings.gta = value.gta;
    if ('alchemist' in value && typeof value.alchemist === 'string' && value.alchemist) settings.alchemist = value.alchemist;
  } catch {
    // first run: the default output folder
  }
}

async function saveSettings(): Promise<void> {
  await mkdir(userData, { recursive: true });
  await writeFile(settingsPath, JSON.stringify(settings, null, 2));
}

function registerProtocols(): void {
  protocol.handle('app', (request) => {
    const path = normalize(join(renderer, decodeURIComponent(new URL(request.url).pathname)));

    if (!path.startsWith(renderer + sep)) return new Response('not found', { status: 404 });

    return net.fetch(pathToFileURL(path).toString());
  });

  // media://local/<encoded absolute path>; only sound and video files.
  const playable = new Set([...KIND_EXTS.audio, ...KIND_EXTS.video]);

  protocol.handle('media', (request) => {
    const path = decodeURIComponent(new URL(request.url).pathname.slice(1));

    if (!playable.has(extname(path).slice(1).toLowerCase()) || !existsSync(path)) return new Response('not found', { status: 404 });

    return net.fetch(pathToFileURL(path).toString(), { headers: request.headers });
  });

  setPageUrl((page) => `app://local/${page}`);
}

/** Files copied in Explorer. Electron reads only one path from the clipboard, so ask PowerShell
 * for the whole list. */
async function clipboardFiles(): Promise<string[]> {
  if (process.platform !== 'win32') return [];

  const text = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'Get-Clipboard -Format FileDropList | ForEach-Object { $_.FullName }']);

  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

/** The file pickers each tool's Add files button opens. */
const PICK = {
  any: { title: 'Add files', name: '', extensions: [] as string[] },
  audio: { title: 'Add audio files', name: 'Audio and video', extensions: [...KIND_EXTS.audio, ...KIND_EXTS.video] },
  image: { title: 'Add images', name: 'Images', extensions: KIND_EXTS.image },
  ytd: { title: 'Open a texture dictionary', name: 'Texture dictionary', extensions: ['ytd'] },
  font: { title: 'Add fonts', name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] },
  game: { title: 'Add game files or their XML', name: 'Game files', extensions: ['ymap', 'ytyp', 'ymt', 'ymf', 'ycd', 'ynd', 'ynv', 'ybn', 'ytd', 'ydr', 'ydd', 'yft', 'ypt', 'yld', 'yed', 'ywr', 'yvr', 'awc', 'rel', 'cut', 'xml'] },
  rpf: { title: 'Open a dlc.rpf', name: 'RPF archive', extensions: ['rpf'] },
  media: { title: 'Add media', name: 'Video, sound and images', extensions: [...KIND_EXTS.video, ...KIND_EXTS.audio, ...KIND_EXTS.image] },
  folder: { title: 'Add your resources folder, or single resources', name: '', extensions: [] as string[] },
};

function isJobs(value: unknown): value is JobRequest[] {
  if (!Array.isArray(value)) return false;

  return value.every((j) => {
    if (typeof j !== 'object' || j === null) return false;

    return typeof j.id === 'string' && typeof j.path === 'string' && typeof j.target === 'string';
  });
}

function toCombine(value: unknown): CombineJob | null {
  if (typeof value !== 'object' || value === null) return null;

  const id = Reflect.get(value, 'id');
  const sources: unknown = Reflect.get(value, 'sources');
  const output: unknown = Reflect.get(value, 'output');

  if (typeof id !== 'string' || !Array.isArray(sources) || !sources.length) return null;
  if (typeof output !== 'object' || output === null) return null;

  const list = sources.map((s: unknown) => {
    if (typeof s !== 'object' || s === null) return null;

    const path = Reflect.get(s, 'path');
    const pages = Reflect.get(s, 'pages');

    return typeof path === 'string' && typeof pages === 'string' ? { path, pages } : null;
  });
  const [saveTo, folder, nameTemplate, exists] = ['saveTo', 'folder', 'nameTemplate', 'exists'].map((k) => Reflect.get(output, k));

  if (list.some((s) => s === null)) return null;
  if ((saveTo !== 'source' && saveTo !== 'folder') || typeof folder !== 'string' || typeof nameTemplate !== 'string') return null;
  if (exists !== 'rename' && exists !== 'replace' && exists !== 'skip') return null;

  return { id, sources: list.filter((s) => s !== null), output: { saveTo, folder, nameTemplate, exists, keepMetadata: false } };
}

function isSoundBuild(value: unknown): value is SoundBuild {
  if (typeof value !== 'object' || value === null) return false;

  const v = value as Record<string, unknown>;

  return typeof v.resource === 'string' && typeof v.bank === 'string' && typeof v.soundset === 'string' && Array.isArray(v.sounds) && typeof v.folder === 'string';
}

/** ipcMain.handle, with every failure written to the log before it reaches the window. */
function handle(channel: string, fn: (...args: unknown[]) => unknown): void {
  ipcMain.handle(channel, async (_event, ...args: unknown[]) => {
    try {
      return await fn(...args);
    } catch (e) {
      log('app', `${channel} failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
      throw e;
    }
  });
}

async function open(target: OpenTarget): Promise<void> {
  if (target === 'releases') return shell.openExternal(RELEASES);
  if (target === 'alchemist') return shell.openExternal('https://portal.cfx.re/downloads');

  const path = target === 'output' ? settings.outFolder : target === 'log' ? logPath : logDir;

  await mkdir(target === 'log' ? logDir : path, { recursive: true });

  const failed = await shell.openPath(path);

  if (failed) throw new Error(failed);
}

function registerIpc(window: BrowserWindow): void {
  handle('app:version', () => app.getVersion());
  handle('tools:versions', () => toolVersions(tools));
  handle('settings:get', () => settings);
  handle('settings:out-folder', async () => {
    const result = await dialog.showOpenDialog(window, {
      title: 'Choose the output folder',
      defaultPath: settings.outFolder,
      properties: ['openDirectory', 'createDirectory'],
    });
    const folder = result.filePaths[0];

    if (!result.canceled && folder) {
      settings.outFolder = folder;
      await saveSettings();
    }

    return settings;
  });
  handle('settings:gta', async () => {
    const result = await dialog.showOpenDialog(window, { title: 'Choose your GTA V folder (its keys open encrypted RPFs)', properties: ['openDirectory'] });
    const folder = result.filePaths[0];

    if (result.canceled || !folder) return settings;
    if (!existsSync(join(folder, 'GTA5.exe')) && !existsSync(join(folder, 'GTA5_Enhanced.exe'))) throw new Error('That folder has no GTA5.exe in it');

    settings.gta = folder;
    await saveSettings();

    return settings;
  });
  handle('settings:alchemist', async () => {
    const result = await dialog.showOpenDialog(window, {
      title: 'Choose AlchemistCli.exe (or Alchemist.exe beside it)',
      filters: [{ name: 'Alchemist', extensions: ['exe'] }],
      properties: ['openFile'],
    });
    const file = result.filePaths[0];

    if (result.canceled || !file) return settings;

    // The window app is the one people find first; the command-line one sits beside it
    const cli = /^alchemistcli\.exe$/i.test(basename(file)) ? file : join(dirname(file), 'AlchemistCli.exe');

    if (!existsSync(cli)) throw new Error('No AlchemistCli.exe there: it comes with Alchemist from the Cfx Portal');

    settings.alchemist = cli;
    await saveSettings();

    return settings;
  });
  handle('files:pick', async (filter) => {
    const kind = typeof filter === 'string' && filter in PICK ? (filter as keyof typeof PICK) : 'any';
    const pick = PICK[kind];
    const result = await dialog.showOpenDialog(window, {
      title: pick.title,
      properties: kind === 'folder' ? ['openDirectory', 'multiSelections'] : kind === 'rpf' || kind === 'ytd' ? ['openFile'] : ['openFile', 'multiSelections'],
      filters: pick.extensions.length ? [{ name: pick.name, extensions: pick.extensions }] : [],
    });

    return result.canceled ? [] : result.filePaths;
  });
  handle('files:clipboard', () => clipboardFiles());
  handle('files:add', async (paths) => {
    if (!Array.isArray(paths)) return { files: [], skipped: 0 };

    const all = await expand(paths.filter((p): p is string => typeof p === 'string'));
    const found = await Promise.all(all.map((p) => probe(tools, p).catch(() => null)));
    const files = found.filter((f) => f !== null);

    return { files, skipped: all.length - files.length };
  });
  handle('convert:run', (jobs) => {
    if (!isJobs(jobs)) throw new Error('bad jobs');

    return runJobs(tools, pdfHooks, jobs, (e) => window.webContents.send('convert:event', e));
  });
  handle('convert:combine', (job) => {
    const parsed = toCombine(job);

    if (!parsed) throw new Error('bad combine job');

    return runCombine(parsed, (e) => window.webContents.send('combine:event', e));
  });
  handle('convert:cancel', (id) => {
    if (typeof id === 'string') cancelJob(id);
  });
  handle('sound:build', async (build) => {
    if (!isSoundBuild(build)) throw new Error('bad sound build');

    const started = Date.now();
    const result = await buildSound(tools, build, (progress, text) => window.webContents.send('sound:progress', { progress, text }));

    void history.add({
      name: build.resource, source: build.sounds[0]?.path ?? '', kind: 'fivem', from: `AUDIO × ${build.sounds.length}`, to: 'Sound resource',
      state: 'done', out: result.folder, before: 0, ms: Date.now() - started,
    });

    return result;
  });
  handle('zip:folder', (folder) => {
    if (typeof folder !== 'string') throw new Error('bad folder');

    return zipFolder(tools, folder);
  });
  handle('shell:show', (path) => {
    if (typeof path === 'string') shell.showItemInFolder(path);
  });
  handle('shell:open', async (path) => {
    if (typeof path !== 'string') return;

    const failed = await shell.openPath(path);

    if (failed) throw new Error(failed);
  });
  handle('clipboard:text', () => clipboard.readText());
  // A PDF's bytes, for the Convert tab's pages (pdf.js runs in the window)
  handle('pdf:bytes', async (path) => {
    if (typeof path !== 'string' || extname(path).toLowerCase() !== '.pdf') throw new Error('not a PDF');

    return readFile(path);
  });
  handle('clipboard:copy', (text) => {
    if (typeof text === 'string') clipboard.writeText(text);
  });
  handle('log:error', (text) => {
    if (typeof text === 'string') log('window', text.slice(0, 4000));
  });
  handle('log:copy', () => clipboard.writeText(logTail()));
  handle('open', (target) => {
    if (isOpenTarget(target)) return open(target);
  });
  handle('devtools', () => window.webContents.toggleDevTools());
  handle('win:minimize', () => window.minimize());
  handle('win:maximize', () => (window.isMaximized() ? window.unmaximize() : window.maximize()));
  handle('win:close', () => window.close());
  handle('update:check', () => checkUpdate());
  handle('update:has-token', () => hasToken());
  handle('update:set-token', (token) => {
    if (typeof token !== 'string') throw new Error('bad token');

    return setToken(token);
  });
  handle('update:install', () => installUpdate((fraction) => window.webContents.send('update:progress', fraction), cancelAll));
  registerToolIpc(window, tools, handle, () => settings.gta ?? null);
  registerDownloadIpc(window, tools, handle);
  registerEnhancedIpc(window, handle, () => settings.alchemist ?? null);
}

async function createWindow(): Promise<void> {
  await loadSettings();
  registerProtocols();

  const window = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1280,
    minHeight: 720,
    backgroundColor: '#0d0f16',
    title: 'Convert Lab',
    // The app draws its own title bar (TitleBar.svelte), as animation-lab and Serverboard do.
    frame: false,
    webPreferences: {
      preload: join(here, '..', 'preload', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  registerIpc(window);
  Menu.setApplicationMenu(null);

  // Dropping a file outside the drop areas must not navigate the window to it.
  window.webContents.on('will-navigate', (e) => e.preventDefault());

  const devUrl = process.env.VITE_DEV_SERVER_URL;

  if (devUrl) {
    setPageUrl((page) => new URL(page, devUrl).toString());
    await window.loadURL(devUrl);
  } else {
    await window.loadURL('app://local/index.html');
  }
}

app.whenReady().then(() => {
  startLog();
  log('app', `tools: ${JSON.stringify(tools)}`);

  const test = process.env.CONVERTLAB_SELFTEST;

  if (test) {
    registerProtocols();
    return selfTest(tools, test);
  }

  return createWindow();
});

process.on('uncaughtException', (error) => log('app', `uncaught: ${error.stack ?? error.message}`));

app.on('window-all-closed', () => {
  // The self test opens and closes hidden windows only; it quits by itself.
  if (process.env.CONVERTLAB_SELFTEST) return;

  cancelAll();
  app.quit();
});
