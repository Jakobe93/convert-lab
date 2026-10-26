// A stand-in backend for when the page runs in a plain browser (npm run render, or Vite without
// Electron), so the screens can be rendered and compared with the mockups. Made-up files and
// numbers only.
import { kindOf } from '../../shared/formats';
import type { AddedFile, ConvertLabApi, FileInfo, JobEvent } from '../../shared/types';

const SAMPLE: Record<string, { size: number; info: FileInfo }> = {
  'loadscreen_intro.mov': { size: 1.84 * 1024 ** 3, info: { duration: 134, width: 3840, height: 2160, fps: 60, vcodec: 'prores', acodec: 'aac', channels: 2, format: 'QuickTime / MOV' } },
  'bodycam_clip.mkv': { size: 412 * 1024 ** 2, info: { duration: 61, width: 1920, height: 1080, fps: 30, vcodec: 'h264', acodec: 'aac', channels: 2, format: 'Matroska' } },
  'burger_wrap.heic': { size: 2.1 * 1024 ** 2, info: { width: 3024, height: 4032, format: 'HEIC' } },
  'shop_banner.psd': { size: 38 * 1024 ** 2, info: { width: 2560, height: 720, format: 'PSD' } },
  'club_mix.flac': { size: 48 * 1024 ** 2, info: { duration: 312, acodec: 'flac', channels: 2, sampleRate: 44100, format: 'FLAC' } },
  'server_rules.docx': { size: 86 * 1024, info: {} },
  'atm_beep.wav': { size: 40 * 1024, info: { duration: 0.6, acodec: 'pcm_s16le', channels: 1, sampleRate: 44100 } },
  'Keypad Press (1).mp3': { size: 12 * 1024, info: { duration: 0.3, acodec: 'mp3', channels: 2, sampleRate: 44100 } },
  'garage_door.ogg': { size: 70 * 1024, info: { duration: 4.2, acodec: 'vorbis', channels: 1, sampleRate: 44100 } },
  'cash-register.flac': { size: 300 * 1024, info: { duration: 1.8, acodec: 'flac', channels: 2, sampleRate: 44100 } },
  'radio_static.wav': { size: 220 * 1024, info: { duration: 2.5, acodec: 'pcm_s16le', channels: 1, sampleRate: 44100 } },
};

let n = 0;

function added(path: string): AddedFile | null {
  const name = path.split(/[\\/]/).pop() ?? path;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const kind = kindOf(ext);

  if (!kind) return null;

  const s = SAMPLE[name] ?? { size: 1024 * 1024, info: {} };

  return { id: `mock-${++n}`, path, name, ext, kind, size: s.size, modified: Date.UTC(2026, 9, 20), info: s.info };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const mockApi: ConvertLabApi = {
  version: async () => '0.1.0',
  tools: async () => ({ ffmpeg: '7.1', magick: '7.1', pandoc: '3.8', sevenZip: '24.09', cwhelper: '0.1.0' }),
  getSettings: async () => ({ outFolder: 'D:\\Converted' }),
  pickOutFolder: async () => ({ outFolder: 'D:\\Converted' }),
  pathsOf: (files) => files.map((f) => f.name),
  pickFiles: async () => [],
  clipboardFiles: async () => [],
  addPaths: async (paths) => {
    const files = paths.map(added).filter((f): f is AddedFile => f !== null);

    return { files, skipped: paths.length - files.length };
  },
  async convert(jobs, onEvent: (e: JobEvent) => void) {
    for (const j of jobs) {
      onEvent({ id: j.id, state: 'running', progress: 0 });

      for (let p = 0.2; p < 1; p += 0.2) {
        await wait(150);
        onEvent({ id: j.id, state: 'running', progress: p });
      }

      onEvent({ id: j.id, state: 'done', progress: 1, out: `D:\\Converted\\${j.path.split(/[\\/]/).pop()}`, outSize: 1024 * 1024 });
    }
  },
  cancel: async () => undefined,
  mediaUrl: () => '',
  buildSound: async (b) => ({ folder: `${b.folder}\\${b.resource}`, files: [] }),
  zipFolder: async (f) => `${f}.zip`,
  showItem: async () => undefined,
  openPath: async () => undefined,
  copy: async () => undefined,
  copyLog: async () => undefined,
  logError: async (t) => console.error(t),
  open: async () => undefined,
  devTools: async () => undefined,
  minimize: async () => undefined,
  toggleMaximize: async () => undefined,
  close: async () => undefined,
  checkUpdate: async () => ({ kind: 'dev' }),
  hasUpdateToken: async () => false,
  setUpdateToken: async () => undefined,
  installUpdate: async () => undefined,
};

/** The files the render script's demo states start with. */
export const DEMO_CONVERT = ['D:\\Clips\\Server\\loadscreen_intro.mov', 'D:\\Clips\\bodycam_clip.mkv', 'D:\\Pictures\\burger_wrap.heic', 'D:\\Pictures\\shop_banner.psd', 'D:\\Music\\club_mix.flac', 'D:\\Docs\\server_rules.docx'];
export const DEMO_SOUNDS = ['D:\\Sounds\\atm_beep.wav', 'D:\\Sounds\\Keypad Press (1).mp3', 'D:\\Sounds\\garage_door.ogg', 'D:\\Sounds\\cash-register.flac', 'D:\\Sounds\\radio_static.wav'];
