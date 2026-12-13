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
  /** The source's size, for History */
  size?: number;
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
  /** Game file to XML: entities or archetypes in it */
  items?: number;
  /** Legacy to Enhanced: the last lines Alchemist printed */
  report?: string;
  /** Download: bytes a second and seconds left, while it runs */
  speed?: number;
  eta?: number;
  error?: string;
};

export type ToolVersions = { ffmpeg: string; magick: string; pandoc: string; sevenZip: string; cwhelper: string };

/** `gta`: the GTA V folder, only to read the keys of an encrypted dlc.rpf. */
export type AppSettings = { outFolder: string; gta?: string; alchemist?: string };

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

// ---- FiveM: texture dictionary -------------------------------------------------------------

export type Compression = 'dxt1' | 'dxt5' | 'bc7';

/** An image's size and whether it has see-through pixels (which DXT1 cannot keep). */
export type ImageInfo = { path: string; width: number; height: number; alpha: boolean };

export type YtdTexture = { path: string; name: string; compression: Compression };

export type YtdBuild = { name: string; folder: string; textures: YtdTexture[]; mipmaps: boolean; pow2: boolean };

export type YtdResult = { file: string; bytes: number };

export type YtdExport = { folder: string; files: string[] };

// ---- FiveM: inventory icons ----------------------------------------------------------------

export type IconBuild = {
  folder: string;
  size: 64 | 100 | 128 | 256;
  format: 'png' | 'webp';
  trim: boolean;
  /** Empty space on each side, 0 to 0.25 of the icon */
  padding: number;
  background: 'transparent' | 'black' | 'white';
  icons: { path: string; name: string }[];
};

export type IconResult = { folder: string; files: string[]; bytes: number };

// ---- FiveM: addon vehicle ------------------------------------------------------------------

export type VehiclePart = {
  /** Path inside the pack, forward slashes */
  path: string;
  name: string;
  what: string;
  goes: 'stream/' | 'data/' | 'audio/';
  status: 'found' | 'missing' | 'not-linked';
};

export type VehiclePack = {
  source: string;
  /** Unpacked copy of the pack (a temp folder), or the dropped folder itself */
  root: string;
  parts: VehiclePart[];
  spawnNames: string[];
  suggested: string;
};

export type VehicleBuild = { pack: VehiclePack; resource: string; folder: string; audio: boolean };

export type VehicleResult = { folder: string; files: string[]; dataFiles: string[] };

// ---- FiveM: game file <-> XML --------------------------------------------------------------

export type GameFile = {
  id: string;
  path: string;
  name: string;
  /** "Map placement", "Archetypes · XML" */
  type: string;
  direction: 'to-xml' | 'to-binary' | 'none';
  /** Why it cannot be converted (unknown type, broken XML) */
  problem?: string;
};

export type XmlJob = {
  file: GameFile;
  saveTo: 'source' | 'folder';
  folder: string;
  exists: 'rename' | 'replace' | 'skip';
  wav: boolean;
};

export type XmlResult = { out: string; items?: number } | { skipped: true };

// ---- FiveM: NUI media ----------------------------------------------------------------------

export type NuiPreset = 'video' | 'sound' | 'image';

export type NuiVideo = { size: 1080 | 1440 | 720; mode: 'size' | 'quality'; targetMB: number; audio: boolean; loop: boolean };
export type NuiSound = { format: 'ogg' | 'mp3'; channels: 'mono' | 'stereo'; bitrate: 64 | 96 | 128 | 160 | 192 };
export type NuiImage = { format: 'webp' | 'png' | 'jpg'; quality: number; longest: 0 | 512 | 1280 | 1920 };

export type NuiJob = {
  id: string;
  path: string;
  info: FileInfo;
  preset: NuiPreset;
  video: NuiVideo;
  sound: NuiSound;
  image: NuiImage;
  folder: string;
};

// ---- FiveM: font ---------------------------------------------------------------------------

export type FontInfo = {
  path: string;
  name: string;
  family: string;
  style: string;
  weight: number;
  italic: boolean;
  glyphs: number;
  size: number;
};

export type FontSubset = 'latin-basic' | 'latin' | 'all' | 'custom';

export type FontPlan = {
  fonts: FontInfo[];
  format: 'woff2' | 'woff' | 'ttf';
  subset: FontSubset;
  text: string;
  nameTemplate: string;
  licence: boolean;
  css: boolean;
  folder: string;
};

/** Per font: the file it becomes, its glyphs and size after. */
export type FontOut = { path: string; file: string; glyphs: number; bytes: number };

export type FontResult = { folder: string; fonts: FontOut[]; files: string[]; css: string };

// ---- History -------------------------------------------------------------------------------

export type HistoryEntry = {
  id: string;
  when: string;
  /** The file, or the resource / dictionary a FiveM tool built */
  name: string;
  source: string;
  kind: Kind | 'fivem' | 'download';
  /** "MOV", "AUDIO × 5" */
  from: string;
  /** "MP4 · H.264", "Sound resource" */
  to: string;
  target?: string;
  settings?: Settings;
  /** A download: the link and how it was downloaded, for Download again */
  download?: DownloadSettings;
  state: 'done' | 'failed' | 'cancelled' | 'skipped';
  out?: string;
  before: number;
  after?: number;
  ms: number;
  error?: string;
};

/** What a check for updates found. `dev`: not an installed copy, so it cannot update itself.
 * `no-token`: no GitHub token saved yet; `refused`: GitHub no longer accepts the saved one. */
export type UpdateCheck =
  | { kind: 'none' }
  | { kind: 'dev' }
  | { kind: 'no-token' }
  | { kind: 'refused' }
  | { kind: 'available'; version: string; notes: string[] };

/** Folders, files and pages the title bar's menus open. */
export type OpenTarget = 'output' | 'log' | 'logs' | 'releases' | 'alchemist';

export function isOpenTarget(value: unknown): value is OpenTarget {
  return value === 'output' || value === 'log' || value === 'logs' || value === 'releases' || value === 'alchemist';
}

export type PickFilter = 'any' | 'audio' | 'image' | 'ytd' | 'font' | 'game' | 'rpf' | 'media' | 'folder';

export type ToolProgress = (progress: number, text: string) => void;

/** The API the preload script exposes on `window.convertlab`. */
/** One PDF: the files in queue order, each with its "Use pages" text ("" for all). */
export type CombineJob = {
  id: string;
  sources: { path: string; pages: string }[];
  output: Output;
};

// ---- FiveM: Legacy to Enhanced -------------------------------------------------------------

/** The files Alchemist converts (models and textures); everything else is copied as it is. */
/** Models first, then textures: the order the counts are shown in */
export const ENHANCED_EXTS = ['ydr', 'yft', 'ydd', 'ypt', 'ytd'] as const;
export type EnhancedExt = (typeof ENHANCED_EXTS)[number];

export type EnhancedResource = {
  id: string;
  name: string;
  /** The resource folder (the one with fxmanifest.lua) */
  path: string;
  /** Model and texture files in its stream/ folder, by type */
  counts: Record<EnhancedExt, number>;
  /** Of those, files that are not plain game files: escrowed (paid, protected) ones */
  escrowed: number;
  /** It has a stream_enhanced/ already */
  enhanced: boolean;
};

export type EnhancedJob = {
  id: string;
  path: string;
  name: string;
  mode: 'convert' | 'refine';
  /** beside: stream/ becomes stream_enhanced/ in the resource. folder: a converted copy in `folder` */
  writeTo: 'beside' | 'folder';
  relaxed: boolean;
  /** Where converted copies and run reports go: the output folder's Enhanced\ */
  folder: string;
};

export type DownloadFormat = 'mp4' | 'webm' | 'mp3' | 'm4a';
export type VideoQuality = 'best' | 1440 | 1080 | 720 | 480;
export type AudioQuality = 'best' | 320 | 192 | 128;

/** How one link is downloaded. `start` / `end`: "1:20", "2:05" or "" for the whole video. */
export type DownloadSettings = {
  format: DownloadFormat;
  video: VideoQuality;
  audio: AudioQuality;
  nameTemplate: string;
  start: string;
  end: string;
};

export type VideoStream = { height: number; fps: number; vcodec: string; ext: string; size: number };
export type AudioStream = { abr: number; acodec: string; ext: string; size: number };

/** What yt-dlp says about one video. Sizes are bytes, 0 when the site does not say. */
export type LinkInfo = {
  url: string;
  title: string;
  channel: string;
  /** Seconds, 0 for a live stream or when unknown */
  duration: number;
  thumbnail: string;
  /** "youtube.com" */
  site: string;
  /** "20261102" */
  uploaded: string;
  videos: VideoStream[];
  audios: AudioStream[];
};

export type LinkProbe =
  | { kind: 'video'; info: LinkInfo }
  | { kind: 'playlist'; title: string; entries: { url: string; title: string; duration: number }[] };

export type DownloadJob = {
  id: string;
  url: string;
  title: string;
  channel: string;
  /** Seconds, for the section and History */
  duration: number;
  settings: DownloadSettings;
  folder: string;
  exists: Output['exists'];
};

export type ConvertLabApi = {
  version(): Promise<string>;
  tools(): Promise<ToolVersions>;
  getSettings(): Promise<AppSettings>;
  pickOutFolder(): Promise<AppSettings>;
  /** Paths of files dropped on the window (Electron's webUtils), in the order given */
  pathsOf(files: File[]): string[];
  pickFiles(filter: PickFilter): Promise<string[]>;
  /** The GTA V folder, for an encrypted dlc.rpf's keys */
  pickGtaFolder(): Promise<AppSettings>;
  /** Files on the clipboard (copied in Explorer) */
  clipboardFiles(): Promise<string[]>;
  /** Probes paths; folders are walked. Unknown types are left out and counted. */
  addPaths(paths: string[]): Promise<{ files: AddedFile[]; skipped: number }>;
  convert(jobs: JobRequest[], onEvent: (e: JobEvent) => void): Promise<void>;
  cancel(id: string): Promise<void>;
  /** A playable URL for a local file (the app's media:// scheme) */
  mediaUrl(path: string): string;
  buildSound(build: SoundBuild, onProgress: (progress: number, text: string) => void): Promise<SoundResult>;
  imageInfo(paths: string[]): Promise<ImageInfo[]>;
  thumbnail(path: string): Promise<string>;
  buildYtd(build: YtdBuild, onProgress: ToolProgress): Promise<YtdResult>;
  exportYtd(path: string, folder: string): Promise<YtdExport>;
  buildIcons(build: IconBuild, onProgress: ToolProgress): Promise<IconResult>;
  readVehicle(path: string): Promise<VehiclePack>;
  /** The unpacked file of a part, to open in an editor */
  vehiclePart(root: string, part: string): Promise<string>;
  buildVehicle(build: VehicleBuild): Promise<VehicleResult>;
  describeGameFiles(paths: string[]): Promise<GameFile[]>;
  convertXml(jobs: (XmlJob & { id: string })[], onEvent: (e: JobEvent) => void): Promise<void>;
  convertNui(jobs: NuiJob[], onEvent: (e: JobEvent) => void): Promise<void>;
  fontInfo(paths: string[]): Promise<FontInfo[]>;
  planFonts(plan: FontPlan): Promise<FontOut[]>;
  /** The subset of one font as base64 WOFF2, for the preview line */
  previewFont(font: FontInfo, plan: FontPlan): Promise<string>;
  buildFonts(plan: FontPlan): Promise<FontResult>;
  clipboardText(): Promise<string>;
  pdfBytes(path: string): Promise<Uint8Array>;
  combinePdfs(job: CombineJob, onEvent: (e: JobEvent) => void): Promise<void>;
  pickAlchemist(): Promise<AppSettings>;
  scanResources(paths: string[]): Promise<EnhancedResource[]>;
  convertEnhanced(jobs: EnhancedJob[], onEvent: (e: JobEvent) => void): Promise<void>;
  probeLink(url: string): Promise<LinkProbe>;
  linkThumbnail(url: string): Promise<string>;
  download(jobs: DownloadJob[], onEvent: (e: JobEvent) => void): Promise<void>;
  history(): Promise<HistoryEntry[]>;
  removeHistory(id: string): Promise<void>;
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
