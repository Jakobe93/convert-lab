// A stand-in backend for when the page runs in a plain browser (npm run render, or Vite without
// Electron), so the screens can be rendered and compared with the mockups. Made-up files and
// numbers only.
import { defaultSettings, kindOf } from '../../shared/formats';
import type { AddedFile, ConvertLabApi, EnhancedExt, FileInfo, FontInfo, GameFile, HistoryEntry, JobEvent, VehiclePack } from '../../shared/types';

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
  'menu_click.wav': { size: 412 * 1024, info: { duration: 0.4, acodec: 'pcm_s16le', channels: 2, sampleRate: 48000 } },
  'notify_pop.mp3': { size: 96 * 1024, info: { duration: 0.5, acodec: 'mp3', channels: 2, sampleRate: 44100 } },
  'loading_music.flac': { size: 52 * 1024 ** 2, info: { duration: 312, acodec: 'flac', channels: 2, sampleRate: 44100 } },
  'bg_city_8k.png': { size: 61 * 1024 ** 2, info: { width: 7680, height: 4320, format: 'PNG' } },
  'rules_part1.pdf': { size: 2.4 * 1024 ** 2, info: {} },
  'rules_part2.pdf': { size: 1.6 * 1024 ** 2, info: {} },
  'job_handbook.pdf': { size: 6.1 * 1024 ** 2, info: {} },
  'appendix_maps.pdf': { size: 3.8 * 1024 ** 2, info: {} },
};

/** Texture sizes and see-through pixels for the Texture dictionary demo. */
const IMAGES: Record<string, [number, number, boolean]> = {
  'nxt_livery_police_1.png': [2048, 2048, true], 'nxt_livery_police_2.png': [2048, 2048, true], 'menu_banner.png': [1000, 260, true],
  'blip_shop.png': [64, 64, true], 'plate_nxt.png': [512, 128, false], 'loading_bg.jpg': [1920, 1080, false],
};

/** Inventory icon stand-ins (the mockup's shapes), drawn at the size the grid shows them. */
const ICONS: Record<string, string> = JSON.parse("{\"Burger.png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><path d=\\\"M4 10a8 6 0 0 1 16 0zM3 12h18v2H3zm1 4h16a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"Water Bottle.png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><path d=\\\"M10 2h4v4l2 3v13H8V9l2-3z\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"phone.webp\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><rect x=\\\"7\\\" y=\\\"2\\\" width=\\\"10\\\" height=\\\"20\\\" rx=\\\"2\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"car-key.png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><circle cx=\\\"8\\\" cy=\\\"12\\\" r=\\\"5\\\" fill=\\\"#9aa4b6\\\"/><path d=\\\"M12 11h10v3h-2v3h-3v-3h-5z\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"Package (2).png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><path d=\\\"M3 7l9-4 9 4v10l-9 4-9-4z\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"painkillers.png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><rect x=\\\"3\\\" y=\\\"8\\\" width=\\\"18\\\" height=\\\"8\\\" rx=\\\"4\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"ID card.png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><rect x=\\\"2\\\" y=\\\"5\\\" width=\\\"20\\\" height=\\\"14\\\" rx=\\\"2\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"eCola.png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><rect x=\\\"7\\\" y=\\\"3\\\" width=\\\"10\\\" height=\\\"18\\\" rx=\\\"2\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"lockpick.png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><path d=\\\"M14 3a5 5 0 0 0-4.6 7L3 16.4 7.6 21 14 14.6A5 5 0 0 0 21 10l-3 3-3-1-1-3 3-3a5 5 0 0 0-3-3z\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"diamond.jpg\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><path d=\\\"M6 4h12l4 6-10 11L2 10z\\\" fill=\\\"#9aa4b6\\\"/></svg>\", \"shopping_bag.png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><path d=\\\"M5 8h14l-1 13H6zM9 8a3 3 0 0 1 6 0\\\" fill=\\\"#9aa4b6\\\" stroke=\\\"#9aa4b6\\\" stroke-width=\\\"2\\\"/></svg>\", \"radio.png\": \"<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"-8.7 -8.7 41.4 41.4\\\"><rect x=\\\"5\\\" y=\\\"7\\\" width=\\\"14\\\" height=\\\"15\\\" rx=\\\"2\\\" fill=\\\"#9aa4b6\\\"/><path d=\\\"M8 7V2\\\" stroke=\\\"#9aa4b6\\\" stroke-width=\\\"2\\\"/></svg>\"}");

const GAME: Record<string, [string, GameFile['direction'], string?]> = {
  'vinewood_shop.ymap': ['Map placement', 'to-xml'], 'vinewood_shop.ytyp': ['Archetypes', 'to-xml'], 'nxt_sounds.awc': ['Audio bank', 'to-xml'],
  'pedalternatevariations.ymt': ['Meta (ymt)', 'to-xml'], 'mp_player_intdrink.ycd': ['Clip dictionary', 'to-xml'], 'nodes12.ynd': ['Path nodes', 'to-xml'],
  'garage_edit.ymap.xml': ['Map placement · XML', 'to-binary'], 'nxt_sounds.dat54.rel.xml': ['Sound data · XML', 'to-binary'],
  'navmesh[120][96].ynv': ['Nav mesh', 'to-xml'], 'broken_export.ytyp.xml': ['Archetypes · XML', 'to-binary', 'Bad XML · line 214'],
};

const WEIGHTS: Record<string, number> = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700 };

const PACK: VehiclePack = {
  source: 'D:\\Mods\\nxtsultan\\dlc.rpf',
  root: 'C:\\Temp\\convert-lab\\nxtsultan',
  spawnNames: ['nxtsultan'],
  suggested: 'sultan',
  parts: [
    ['nxtsultan.yft', 'Model', 'stream/'], ['nxtsultan_hi.yft', 'Model · high detail', 'stream/'], ['nxtsultan.ytd', 'Textures', 'stream/'],
    ['nxtsultan+hi.ytd', 'Textures · high detail', 'stream/'], ['vehicles.meta', 'Vehicle definition', 'data/'], ['carvariations.meta', 'Colours and extras', 'data/'],
    ['carcols.meta', 'Mod kits, lights', 'data/'], ['handling.meta', 'Handling', 'data/'], ['vehiclelayouts.meta', 'Seats and entry', 'data/', 'missing'],
    ['nxtsultan_game.dat151.rel', 'Engine sound', 'audio/', 'not-linked'],
  ].map(([name = '', what = '', goes = '', status = 'found']) => ({ path: status === 'missing' ? '' : `${goes}${name}`, name, what, goes: goes as 'stream/', status: status as 'found' })),
};

function today(h: number, m: number, daysAgo = 0): string {
  const d = new Date();

  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);

  return d.toISOString();
}

const MB = 1024 ** 2;

/** The History demo: made-up conversions over the last week. */
function demoHistory(): HistoryEntry[] {
  const video = defaultSettings();

  Object.assign(video.video, { size: '1080', fps: '30' });

  const rows: [string, string, HistoryEntry['kind'], string, string, number, number | undefined, string, HistoryEntry['state'], string?][] = [
    ['loadscreen_intro.mov', 'D:\\Clips\\Server', 'video', 'MOV', 'MP4 · H.264', 1.84 * 1024 * MB, 118 * MB, today(23, 41), 'done', 'mp4'],
    ['burger_wrap.heic', 'D:\\Pictures', 'image', 'HEIC', 'PNG', 2.1 * MB, 3.4 * MB, today(23, 38), 'done', 'png'],
    ['shop_banner.psd', 'D:\\Pictures', 'image', 'PSD', 'WEBP · 85', 48.2 * MB, 412 * 1024, today(23, 38), 'done', 'webp'],
    ['server_rules.docx', 'D:\\Docs', 'doc', 'DOCX', 'PDF', 86 * 1024, undefined, today(23, 37), 'failed', 'pdf'],
    ['club_mix.flac', 'D:\\Music', 'audio', 'FLAC', 'OGG · 160 kbps', 48 * MB, 6.9 * MB, today(19, 2, 1), 'done', 'ogg'],
    ['nxt-sounds', 'D:\\Sounds', 'fivem', 'AUDIO × 5', 'Sound resource', 1.2 * MB, 640 * 1024, today(18, 55, 1), 'done'],
    ['bodycam_clip.mkv', 'D:\\Clips', 'video', 'MKV', 'MP4 · H.264', 412 * MB, 61 * MB, today(18, 20, 1), 'done', 'mp4'],
    ['patch_notes.md', 'D:\\Docs', 'doc', 'MD', 'HTML', 12 * 1024, 18 * 1024, today(21, 10, 3), 'done', 'html'],
    ['icons_batch', 'D:\\Pictures\\items', 'fivem', 'PNG × 24', 'Inventory icons', 9.8 * MB, 1.1 * MB, today(20, 4, 3), 'done'],
    ['dispatch_ping.wav', 'D:\\Sounds', 'audio', 'WAV', 'MP3 · 192 kbps', 1.6 * MB, undefined, today(17, 30, 4), 'cancelled', 'mp3'],
    ['map_tiles.zip', 'D:\\Mods', 'archive', 'ZIP', '7Z', 220 * MB, 174 * MB, today(16, 45, 4), 'done', '7z'],
    ['rajdhani-bold.ttf', 'D:\\Fonts', 'font', 'TTF', 'WOFF2 · Latin', 182 * 1024, 14 * 1024, today(15, 12, 5), 'done', 'woff2'],
  ];

  return rows.map(([name, dir, kind, from, to, before, after, when, state, target], i) => ({
    id: `h${i}`, name, when, kind, from, to, before, after, state, target, ms: i === 0 ? 192_000 : 4_000,
    source: `${dir}\\${name}`,
    out: state === 'done' && target ? `D:\\Converted\\${name.replace(/\.[^.]+$/, '')}.${target}` : state === 'done' ? `D:\\Converted\\${name}` : undefined,
    settings: kind === 'fivem' ? undefined : i === 0 ? video : defaultSettings(),
    error: state === 'failed' ? 'pandoc failed (exit 64): could not read the file' : undefined,
  }));
}

const history = demoHistory();

const GB = 1024 * MB;

/** Made-up links for the Download demo: [title, channel, seconds, video sizes by height, audio bytes]. */
const LINKS: Record<string, [string, string, number, [number, number, string, number][], number]> = {
  'https://www.youtube.com/watch?v=sample1': ['Sample Video · City Night Drive 4K', 'Sample Channel', 761, [[2160, 60, 'vp09', 1.9 * GB], [1440, 60, 'vp09', 1.1 * GB], [1080, 60, 'avc1', 480 * MB], [720, 60, 'avc1', 210 * MB]], 6 * MB],
  'https://www.youtube.com/watch?v=sample2': ['Sample Tutorial · Mapping Basics', 'Sample Creator', 1685, [[1080, 30, 'avc1', 600 * MB], [720, 30, 'avc1', 300 * MB]], 12 * MB],
  'https://www.youtube.com/watch?v=sample3': ['Sample Song (Official Audio)', 'Sample Artist', 232, [[1080, 30, 'avc1', 30 * MB]], 3.6 * MB],
  'https://www.youtube.com/watch?v=sample4': ['Sample Clip · Highlights', 'Sample Channel', 58, [[1080, 60, 'avc1', 40 * MB], [720, 60, 'avc1', 20 * MB]], 1 * MB],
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
  version: async () => '0.4.0',
  tools: async () => ({ ffmpeg: '7.1', magick: '7.1', pandoc: '3.8', sevenZip: '24.09', cwhelper: '0.2.0' }),
  getSettings: async () => ({ outFolder: 'D:\\Converted' }),
  pickOutFolder: async () => ({ outFolder: 'D:\\Converted' }),
  pathsOf: (files) => files.map((f) => f.name),
  pickFiles: async () => [],
  clipboardFiles: async () => [],
  clipboardText: async () => '',
  pdfBytes: async () => new Uint8Array(),
  async combinePdfs(job, onEvent) {
    onEvent({ id: job.id, state: 'done', progress: 1, out: `${job.output.folder}\\combined.pdf`, outSize: MB, items: job.sources.length });
  },
  probeLink: async (url) => {
    const [title, channel, duration, videos, audio] = LINKS[url] ?? ['Sample Video', 'Sample Channel', 60, [[720, 30, 'avc1', 20 * MB]], MB];

    return {
      kind: 'video',
      info: {
        url, title, channel, duration, thumbnail: '', site: 'youtube.com', uploaded: '20261102',
        videos: videos.map(([height, fps, vcodec, size]) => ({ height, fps, vcodec, ext: 'mp4', size })),
        audios: [{ abr: 128, acodec: 'mp4a', ext: 'm4a', size: audio }],
      },
    };
  },
  linkThumbnail: async () => '',
  async download(jobs, onEvent) {
    for (const j of jobs) onEvent({ id: j.id, state: 'done', progress: 1, out: `${j.folder}\\${j.title}.${j.settings.format}`, outSize: MB });
  },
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
  pickGtaFolder: async () => ({ outFolder: 'D:\\Converted', gta: 'D:\\Games\\GTAV' }),
  imageInfo: async (paths) => paths.map((path) => {
    const [width, height, alpha] = IMAGES[path.split(/[\\/]/).pop() ?? ''] ?? [1024, 1024, false];

    return { path, width, height, alpha };
  }),
  thumbnail: async (path) => {
    const svg = ICONS[path.split(/[\\/]/).pop() ?? ''];

    return svg ? `data:image/svg+xml;base64,${btoa(svg)}` : '';
  },
  buildYtd: async (b) => ({ file: `${b.folder}\\stream\\${b.name}.ytd`, bytes: 9.4 * MB }),
  exportYtd: async (_p, folder) => ({ folder, files: [] }),
  buildIcons: async (b) => ({ folder: b.folder, files: b.icons.map((i) => `${i.name}.${b.format}`), bytes: 0 }),
  readVehicle: async () => structuredClone(PACK),
  vehiclePart: async (root, part) => `${root}\\${part}`,
  buildVehicle: async (b) => ({ folder: `${b.folder}\\${b.resource}`, files: [], dataFiles: [] }),
  describeGameFiles: async (paths) => paths.map((path) => {
    const name = path.split(/[\\/]/).pop() ?? path;
    const [type, direction, problem] = GAME[name] ?? ['Unknown', 'none' as const, 'Not a game file'];

    return { id: `g${++n}`, path, name, type, direction, problem };
  }),
  async convertXml(jobs, onEvent) {
    for (const j of jobs) onEvent({ id: j.id, state: 'done', progress: 1, out: `${j.file.path}.xml` });
  },
  pickAlchemist: async () => ({ outFolder: 'D:\\Converted', alchemist: 'C:\\Tools\\Alchemist\\AlchemistCli.exe' }),
  scanResources: async (paths) => paths.flatMap((root) => RESOURCES.map(([name, counts, escrowed]) => ({
    id: `e${++n}`, name, path: `${root}\\[sample]\\${name}`, escrowed, enhanced: false,
    counts: { ydr: 0, ytd: 0, yft: 0, ydd: 0, ypt: 0, ...counts },
  }))),
  async convertEnhanced(jobs, onEvent) {
    for (const j of jobs) onEvent({ id: j.id, state: 'done', progress: 1, out: `${j.path}\\stream_enhanced`, items: 1, report: '1 converted' });
  },
  async convertNui(jobs, onEvent) {
    for (const j of jobs) onEvent({ id: j.id, state: 'done', progress: 1, out: `${j.folder}\\${j.path.split(/[\\/]/).pop()}`, outSize: MB });
  },
  fontInfo: async (paths) => paths.map((path): FontInfo => {
    const name = path.split(/[\\/]/).pop() ?? path;
    const style = name.replace(/^.*-|\.[^.]+$/g, '');
    const weight = WEIGHTS[style] ?? 400;

    return { path, name, family: 'Rajdhani', style, weight, italic: false, glyphs: 1084, size: (148 + (weight - 400) / 100) * 1024 };
  }),
  planFonts: async (plan) => plan.fonts.map((f) => ({ path: f.path, file: `${f.family.toLowerCase()}-${f.weight}.${plan.format}`, glyphs: 204, bytes: (f.weight >= 700 ? 15 : 14) * 1024 })),
  previewFont: async () => '',
  buildFonts: async (plan) => ({ folder: plan.folder, fonts: [], files: [], css: '' }),
  history: async () => history,
  removeHistory: async (id) => {
    const i = history.findIndex((e) => e.id === id);

    if (i >= 0) history.splice(i, 1);
  },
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
export const DEMO_TEXTURES = Object.keys(IMAGES).map((f) => `D:\\Liveries\\${f}`);
export const DEMO_ICONS = Object.keys(ICONS).map((f) => `D:\\Pictures\\items\\${f}`);
// Legacy to Enhanced: [name, counts, escrowed]
const RESOURCES: [string, Partial<Record<EnhancedExt, number>>, number][] = [
  ['nxt-props', { ydr: 42, ytd: 9 }, 0],
  ['nxt-vehicles-pack', { yft: 18, ytd: 18 }, 0],
  ['sample-mlo-office', { ydr: 126, ytd: 31 }, 0],
  ['sample-clothing', { ydd: 64, ytd: 64 }, 0],
  ['paid-mlo-pack', { ydr: 88, ytd: 20 }, 88],
  ['sample-drift-car', { yft: 1, ytd: 2 }, 0],
];

export const DEMO_RESOURCES = ['D:\\Server\\resources'];

export const DEMO_GAME = Object.keys(GAME).map((f) => `D:\\Mods\\vinewood\\${f}`);
export const DEMO_NUI = ['D:\\Clips\\Server\\loadscreen_intro.mov', 'D:\\Sounds\\menu_click.wav', 'D:\\Sounds\\notify_pop.mp3', 'D:\\Music\\loading_music.flac', 'D:\\Pictures\\shop_banner.psd', 'D:\\Pictures\\bg_city_8k.png'];
export const DEMO_LINKS = Object.keys(LINKS);
export const DEMO_PDFS = ['rules_part1', 'rules_part2', 'job_handbook', 'appendix_maps'].map((n) => `D:\\Docs\\Server\\${n}.pdf`);
export const DEMO_FONTS = ['Regular', 'Medium', 'SemiBold', 'Bold'].map((w) => `D:\\Fonts\\Rajdhani\\Rajdhani-${w}.otf`);
export const DEMO_SOUNDS = ['D:\\Sounds\\atm_beep.wav', 'D:\\Sounds\\Keypad Press (1).mp3', 'D:\\Sounds\\garage_door.ogg', 'D:\\Sounds\\cash-register.flac', 'D:\\Sounds\\radio_static.wav'];
