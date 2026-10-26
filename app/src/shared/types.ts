// Types shared by the main process, the preload bridge and the renderer.
import type { Kind, Settings } from './formats';

/** What probing a file found. Every field is optional: not every kind has every one. */
export type FileInfo = {
  format?: string;
  duration?: number;
  width?: number;
  height?: number;
  fps?: number;
  vcodec?: string;
  acodec?: string;
  channels?: number;
  sampleRate?: number;
  bitrate?: number;
  frames?: number;
  pages?: number;
};

/** A file added to the queue, as the main process describes it. */
export type AddedFile = {
  id: string;
  path: string;
  name: string;
  ext: string;
  kind: Kind;
  size: number;
  modified: number;
  info: FileInfo;
};

export type Output = {
  saveTo: 'source' | 'folder';
  folder: string;
  /** {name} is the source name without its extension */
  nameTemplate: string;
  exists: 'rename' | 'replace' | 'skip';
  keepMetadata: boolean;
};

export type JobRequest = {
  id: string;
  path: string;
  kind: Kind;
  ext: string;
  info: FileInfo;
  target: string;
  settings: Settings;
  output: Output;
};

export type JobState = 'ready' | 'waiting' | 'running' | 'done' | 'failed' | 'skipped';

export type JobEvent = {
  id: string;
  state: JobState;
  progress: number;
  /** The file or folder written */
  out?: string;
  outSize?: number;
  error?: string;
};

export type ToolVersions = { ffmpeg: string; magick: string; pandoc: string; sevenZip: string; cwhelper: string };

export type AppSettings = { outFolder: string };

// ---- FiveM: sound resource -----------------------------------------------------------------

export type SoundEntry = {
  id: string;
  path: string;
  /** The name scripts pass to the natives */
  name: string;
  duration: number;
  channels: number;
  /** dat54 header volume, as Renewed Audiotool writes it; above 200 uses the louder category */
  volume: number;
};

export type SoundBuild = {
  resource: string;
  bank: string;
  soundset: string;
  sampleRate: 32000 | 44100 | 48000;
  testCommand: boolean;
  folder: string;
  sounds: SoundEntry[];
};

export type SoundResult = { folder: string; files: string[] };

/** What a check for updates found. `dev`: not an installed copy, so it cannot update itself.
 * `no-token`: no GitHub token saved yet; `refused`: GitHub no longer accepts the saved one. */
export type UpdateCheck =
  | { kind: 'none' }
  | { kind: 'dev' }
  | { kind: 'no-token' }
  | { kind: 'refused' }
  | { kind: 'available'; version: string; notes: string[] };

/** Folders, files and pages the title bar's menus open. */
export type OpenTarget = 'output' | 'log' | 'logs' | 'releases';

export function isOpenTarget(value: unknown): value is OpenTarget {
  return value === 'output' || value === 'log' || value === 'logs' || value === 'releases';
}

/** The API the preload script exposes on `window.convertlab`. */
export type ConvertLabApi = {
  version(): Promise<string>;
  tools(): Promise<ToolVersions>;
  getSettings(): Promise<AppSettings>;
  pickOutFolder(): Promise<AppSettings>;
  /** Paths of files dropped on the window (Electron's webUtils), in the order given */
  pathsOf(files: File[]): string[];
  pickFiles(filter: 'any' | 'audio'): Promise<string[]>;
  /** Files on the clipboard (copied in Explorer) */
  clipboardFiles(): Promise<string[]>;
  /** Probes paths; folders are walked. Unknown types are left out and counted. */
  addPaths(paths: string[]): Promise<{ files: AddedFile[]; skipped: number }>;
  convert(jobs: JobRequest[], onEvent: (e: JobEvent) => void): Promise<void>;
  cancel(id: string): Promise<void>;
  /** A playable URL for a local file (the app's media:// scheme) */
  mediaUrl(path: string): string;
  buildSound(build: SoundBuild, onProgress: (progress: number, text: string) => void): Promise<SoundResult>;
  zipFolder(folder: string): Promise<string>;
  showItem(path: string): Promise<void>;
  openPath(path: string): Promise<void>;
  copy(text: string): Promise<void>;
  copyLog(): Promise<void>;
  logError(text: string): Promise<void>;
  open(target: OpenTarget): Promise<void>;
  devTools(): Promise<void>;
  minimize(): Promise<void>;
  toggleMaximize(): Promise<void>;
  close(): Promise<void>;
  checkUpdate(): Promise<UpdateCheck>;
  hasUpdateToken(): Promise<boolean>;
  setUpdateToken(token: string): Promise<void>;
  installUpdate(onProgress: (fraction: number) => void): Promise<void>;
};
