// What can be converted into what: the kinds of file the app knows, the targets each one offers
// (grouped as the Convert tab shows them) and the settings each kind takes. The main process
// builds its commands from the same ids, so the two cannot drift apart.

export type Kind = 'image' | 'video' | 'audio' | 'doc' | 'pdf' | 'data' | 'archive' | 'font' | 'subtitle';

export const KIND_EXTS: Record<Kind, string[]> = {
  image: ['png', 'jpg', 'jpeg', 'jfif', 'webp', 'avif', 'heic', 'heif', 'gif', 'bmp', 'tif', 'tiff', 'tga', 'psd', 'svg', 'ico', 'dds', 'jxl'],
  video: ['mp4', 'm4v', 'mov', 'mkv', 'avi', 'webm', 'wmv', 'flv', 'ts', 'mts', 'm2ts', '3gp', 'mpg', 'mpeg', 'ogv'],
  audio: ['mp3', 'wav', 'ogg', 'oga', 'opus', 'flac', 'm4a', 'aac', 'wma', 'aif', 'aiff', 'amr', 'ac3', 'mka'],
  doc: ['docx', 'odt', 'rtf', 'md', 'markdown', 'html', 'htm', 'txt', 'epub'],
  pdf: ['pdf'],
  data: ['json', 'yaml', 'yml', 'toml', 'xml', 'csv', 'xlsx'],
  archive: ['zip', '7z', 'rar', 'tar', 'gz', 'tgz', 'bz2', 'xz'],
  font: ['ttf', 'otf', 'woff', 'woff2'],
  subtitle: ['srt', 'vtt', 'ass', 'ssa'],
};

/** Short type label on the queue row. */
export const KIND_TAG: Record<Kind, string> = {
  image: 'IMG', video: 'VID', audio: 'AUD', doc: 'DOC', pdf: 'PDF', data: 'DAT', archive: 'ZIP', font: 'FNT', subtitle: 'SUB',
};

/** Filter chip names. The PDF kind is filed under Doc. */
export const KIND_CHIP: Record<Kind, string> = {
  image: 'Image', video: 'Video', audio: 'Audio', doc: 'Doc', pdf: 'Doc', data: 'Data', archive: 'Archive', font: 'Font', subtitle: 'Subtitle',
};

/** Plural for "Apply these settings to: All videos". */
export const KIND_PLURAL: Record<Kind, string> = {
  image: 'images', video: 'videos', audio: 'audio files', doc: 'documents', pdf: 'PDFs', data: 'data files', archive: 'archives', font: 'fonts', subtitle: 'subtitles',
};

export function kindOf(ext: string): Kind | null {
  const e = ext.toLowerCase().replace(/^\./, '');

  for (const [kind, exts] of Object.entries(KIND_EXTS) as [Kind, string[]][]) {
    if (exts.includes(e)) return kind;
  }

  return null;
}

export type Target = {
  id: string;
  /** Chip text, e.g. MP4 */
  label: string;
  /** Small text on the chip, e.g. H.264 */
  sub?: string;
  /** File extension written ('' for a folder) */
  ext: string;
};

export type TargetGroup = { name: string; targets: Target[] };

const t = (id: string, label: string, ext: string, sub?: string): Target => ({ id, label, ext, sub });

const VIDEO_GROUPS: TargetGroup[] = [
  {
    name: 'Video',
    targets: [
      t('mp4-h264', 'MP4', 'mp4', 'H.264'), t('mp4-h265', 'MP4', 'mp4', 'H.265'), t('webm-vp9', 'WEBM', 'webm', 'VP9'),
      t('webm-av1', 'WEBM', 'webm', 'AV1'), t('mkv', 'MKV', 'mkv'), t('mov', 'MOV', 'mov'),
      t('avi', 'AVI', 'avi'), t('wmv', 'WMV', 'wmv'), t('flv', 'FLV', 'flv'),
    ],
  },
  { name: 'Animated image', targets: [t('gif', 'GIF', 'gif'), t('webp-anim', 'WEBP', 'webp'), t('apng', 'APNG', 'png')] },
  {
    name: 'Audio only',
    targets: [t('mp3', 'MP3', 'mp3'), t('wav', 'WAV', 'wav'), t('ogg', 'OGG', 'ogg'), t('m4a', 'M4A', 'm4a'), t('flac', 'FLAC', 'flac'), t('opus', 'OPUS', 'opus')],
  },
  { name: 'Frames', targets: [t('frames-png', 'PNG', '', 'each frame'), t('frames-jpg', 'JPG', '', 'each frame'), t('thumb', 'Thumbnail', 'png')] },
];

const AUDIO_GROUPS: TargetGroup[] = [
  {
    name: 'Audio',
    targets: [
      t('mp3', 'MP3', 'mp3'), t('wav', 'WAV', 'wav'), t('ogg', 'OGG', 'ogg'), t('m4a', 'M4A', 'm4a'), t('flac', 'FLAC', 'flac'),
      t('opus', 'OPUS', 'opus'), t('aac', 'AAC', 'aac'), t('aiff', 'AIFF', 'aiff'), t('wma', 'WMA', 'wma'),
    ],
  },
];

const IMAGE_GROUPS: TargetGroup[] = [
  {
    name: 'Image',
    targets: [
      t('png', 'PNG', 'png'), t('jpg', 'JPG', 'jpg'), t('webp', 'WEBP', 'webp'), t('avif', 'AVIF', 'avif'), t('gif', 'GIF', 'gif'),
      t('bmp', 'BMP', 'bmp'), t('tiff', 'TIFF', 'tiff'), t('tga', 'TGA', 'tga'), t('ico', 'ICO', 'ico'),
    ],
  },
  { name: 'Document', targets: [t('pdf', 'PDF', 'pdf')] },
];

const DOC_GROUPS: TargetGroup[] = [
  { name: 'Document', targets: [t('pdf', 'PDF', 'pdf'), t('docx', 'DOCX', 'docx'), t('odt', 'ODT', 'odt'), t('rtf', 'RTF', 'rtf'), t('epub', 'EPUB', 'epub')] },
  { name: 'Text', targets: [t('md', 'MD', 'md', 'markdown'), t('html', 'HTML', 'html'), t('txt', 'TXT', 'txt')] },
];

const PDF_GROUPS: TargetGroup[] = [
  { name: 'Pages', targets: [t('pages-png', 'PNG', '', 'each page'), t('pages-jpg', 'JPG', '', 'each page')] },
  { name: 'Text', targets: [t('txt', 'TXT', 'txt')] },
  // Every PDF given this target becomes one file (shared/pdf.ts); the sub line is the Convert tab's
  { name: 'Combine', targets: [t('one-pdf', 'One PDF', 'pdf')] },
];

const DATA_GROUPS: TargetGroup[] = [
  { name: 'Structured', targets: [t('json', 'JSON', 'json'), t('yaml', 'YAML', 'yaml'), t('toml', 'TOML', 'toml'), t('xml', 'XML', 'xml')] },
  { name: 'Table', targets: [t('csv', 'CSV', 'csv'), t('xlsx', 'XLSX', 'xlsx', 'first sheet')] },
];

const ARCHIVE_GROUPS: TargetGroup[] = [
  { name: 'Archive', targets: [t('zip', 'ZIP', 'zip'), t('7z', '7Z', '7z'), t('tar', 'TAR', 'tar'), t('tar.gz', 'TAR.GZ', 'tar.gz')] },
  { name: 'Unpack', targets: [t('extract', 'Folder', '', 'extract')] },
];

const FONT_GROUPS: TargetGroup[] = [
  { name: 'Web', targets: [t('woff2', 'WOFF2', 'woff2'), t('woff', 'WOFF', 'woff')] },
  { name: 'Desktop', targets: [t('sfnt', 'TTF / OTF', '', 'same outlines')] },
];

const SUB_GROUPS: TargetGroup[] = [{ name: 'Subtitles', targets: [t('srt', 'SRT', 'srt'), t('vtt', 'VTT', 'vtt'), t('ass', 'ASS', 'ass')] }];

const GROUPS: Record<Kind, TargetGroup[]> = {
  image: IMAGE_GROUPS, video: VIDEO_GROUPS, audio: AUDIO_GROUPS, doc: DOC_GROUPS, pdf: PDF_GROUPS,
  data: DATA_GROUPS, archive: ARCHIVE_GROUPS, font: FONT_GROUPS, subtitle: SUB_GROUPS,
};

/** The targets for a file of this kind and extension. A target that is the file's own format is
 * left in (re-encoding to the same format is a normal ask: smaller, trimmed, resized). */
export function targetGroups(kind: Kind): TargetGroup[] {
  return GROUPS[kind];
}

export function findTarget(kind: Kind, id: string): Target | null {
  for (const g of GROUPS[kind]) {
    const found = g.targets.find((x) => x.id === id);

    if (found) return found;
  }

  return null;
}

/** The target picked when a file is added. */
export function defaultTarget(kind: Kind, ext: string): string {
  const e = ext.toLowerCase();

  switch (kind) {
    case 'image': return ['png'].includes(e) ? 'webp' : 'png';
    case 'video': return 'mp4-h264';
    case 'audio': return e === 'mp3' ? 'ogg' : 'mp3';
    case 'doc': return e === 'md' || e === 'markdown' ? 'html' : 'pdf';
    case 'pdf': return 'pages-png';
    case 'data': return e === 'json' ? 'yaml' : 'json';
    case 'archive': return e === 'zip' ? 'extract' : 'zip';
    case 'font': return e === 'woff2' ? 'sfnt' : 'woff2';
    case 'subtitle': return e === 'srt' ? 'vtt' : 'srt';
  }
}

/** The target and its main setting, "MP4 · H.264", "WEBP · 85", "OGG · 160 kbps": History shows it
 * as it is, the queue rows in lower case. */
export function targetSummary(kind: Kind, id: string, s: Settings): string {
  const t = findTarget(kind, id);
  const base = t ? (t.sub ? `${t.label} · ${t.sub}` : t.label) : id;
  const lossy = ['mp3', 'ogg', 'opus', 'm4a', 'aac', 'wma'].includes(id) && (kind === 'audio' || kind === 'video');

  if (kind === 'image' && ['jpg', 'webp', 'avif'].includes(id)) return `${base} · ${Math.round(s.image.quality)}`;
  if (lossy) return `${base} · ${s.audio.bitrate} kbps`;
  if (kind === 'font' && s.font.subset !== 'all') return `${base} · ${s.font.subset === 'latin' ? 'Latin' : 'custom'}`;

  return base;
}

/** Lower-case text after the arrow on a queue row: "mp4 · h.264". */
export function targetLine(target: Target): string {
  return (target.sub ? `${target.label} · ${target.sub}` : target.label).toLowerCase();
}

// ---- settings --------------------------------------------------------------------------------

export type VideoSettings = {
  size: 'same' | '1080' | '720' | '480' | 'custom';
  /** Height in pixels when size is custom */
  customHeight: number;
  fps: 'same' | '60' | '30' | '24';
  /** 0 smallest file .. 100 best picture */
  quality: number;
  trimStart: string;
  trimEnd: string;
  audio: boolean;
  speed: 'fast' | 'balanced' | 'small';
};

export type AudioSettings = {
  bitrate: '96' | '128' | '160' | '192' | '256' | '320';
  sampleRate: 'same' | '32000' | '44100' | '48000';
  channels: 'same' | 'mono' | 'stereo';
  trimStart: string;
  trimEnd: string;
};

export type ImageSettings = {
  size: 'same' | '75' | '50' | '25' | 'custom';
  /** Width in pixels when size is custom */
  customWidth: number;
  quality: number;
};

export type DocSettings = { page: 'a4' | 'letter'; dpi: '96' | '150' | '300' };
export type DataSettings = { pretty: boolean };
export type ArchiveSettings = { level: 'store' | 'normal' | 'max' };
export type FontSettings = { subset: 'all' | 'latin' | 'custom'; text: string };

/** How long the History tab keeps an entry. */
export const KEEP_DAYS = 30;

export type Settings = {
  video: VideoSettings;
  audio: AudioSettings;
  image: ImageSettings;
  doc: DocSettings;
  data: DataSettings;
  archive: ArchiveSettings;
  font: FontSettings;
};

export function defaultSettings(): Settings {
  return {
    video: { size: 'same', customHeight: 720, fps: 'same', quality: 58, trimStart: '', trimEnd: '', audio: true, speed: 'balanced' },
    audio: { bitrate: '192', sampleRate: 'same', channels: 'same', trimStart: '', trimEnd: '' },
    image: { size: 'same', customWidth: 1024, quality: 85 },
    doc: { page: 'a4', dpi: '150' },
    data: { pretty: true },
    archive: { level: 'normal' },
    font: { subset: 'all', text: '' },
  };
}

/** Which settings block a kind uses (none for subtitles). */
export function settingsKey(kind: Kind): keyof Settings | null {
  switch (kind) {
    case 'video': return 'video';
    case 'audio': return 'audio';
    case 'image': return 'image';
    case 'doc': case 'pdf': return 'doc';
    case 'data': return 'data';
    case 'archive': return 'archive';
    case 'font': return 'font';
    case 'subtitle': return null;
  }
}

/** Video quality slider to CRF, per encoder. 58 is "High · CRF 23" on H.264. */
export function crfFor(target: string, quality: number): number {
  const q = Math.max(0, Math.min(100, quality)) / 100;

  switch (target) {
    case 'mp4-h265': return Math.round(40 - q * 20);
    case 'webm-vp9': return Math.round(50 - q * 30);
    case 'webm-av1': return Math.round(50 - q * 30);
    default: return Math.round(35 - q * 20);
  }
}

export function qualityName(quality: number): string {
  if (quality >= 80) return 'Best';
  if (quality >= 55) return 'High';
  if (quality >= 35) return 'Medium';

  return 'Low';
}

/** "1:23", "1:02:03", "12.5", "75" (seconds) to seconds; '' or bad text is null. */
export function parseTime(text: string): number | null {
  const s = text.trim();

  if (!s) return null;
  if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(s)) return null;

  return s.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';

  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');

  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;

  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;

  while (v >= 1000 && i < units.length - 1) {
    v /= 1024;
    i++;
  }

  // 2.1 MB, not 2.10 MB
  return `${v >= 100 ? Math.round(v) : Number(v.toFixed(v >= 10 ? 1 : 2))} ${units[i]}`;
}
