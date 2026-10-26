// How file details read on screen.
import type { Kind } from '../../shared/formats';

const CODEC: Record<string, string> = {
  prores: 'ProRes', h264: 'H.264', hevc: 'H.265', vp8: 'VP8', vp9: 'VP9', av1: 'AV1', mpeg4: 'MPEG-4', mpeg2video: 'MPEG-2',
  wmv2: 'WMV', wmv3: 'WMV', mjpeg: 'MJPEG', gif: 'GIF', png: 'PNG',
  aac: 'AAC', mp3: 'MP3', flac: 'FLAC', opus: 'Opus', vorbis: 'Vorbis', ac3: 'AC-3', eac3: 'E-AC-3', wmav2: 'WMA', alac: 'ALAC',
};

export function codecName(codec: string | undefined): string {
  if (!codec) return '—';
  if (codec.startsWith('pcm_')) return 'PCM';

  return CODEC[codec] ?? codec.toUpperCase();
}

const FORMAT: Record<string, string> = {
  mov: 'QuickTime', mp4: 'MP4', m4v: 'MP4', mkv: 'Matroska', webm: 'WebM', avi: 'AVI', wmv: 'Windows Media', flv: 'Flash video',
  ts: 'MPEG-TS', mts: 'AVCHD', m2ts: 'AVCHD', '3gp': '3GP', mpg: 'MPEG', mpeg: 'MPEG', ogv: 'Ogg video',
  mp3: 'MP3', wav: 'WAVE', ogg: 'Ogg', oga: 'Ogg', opus: 'Opus', flac: 'FLAC', m4a: 'MPEG-4 audio', aac: 'AAC', wma: 'Windows Media',
  aif: 'AIFF', aiff: 'AIFF', amr: 'AMR', ac3: 'Dolby AC-3', mka: 'Matroska audio',
  png: 'PNG', jpg: 'JPEG', jpeg: 'JPEG', jfif: 'JPEG', webp: 'WebP', avif: 'AVIF', heic: 'HEIC', heif: 'HEIF', gif: 'GIF', bmp: 'Bitmap',
  tif: 'TIFF', tiff: 'TIFF', tga: 'Targa', psd: 'Photoshop', svg: 'SVG drawing', ico: 'Icon', dds: 'DirectDraw', jxl: 'JPEG XL',
  docx: 'Word', odt: 'OpenDocument', rtf: 'Rich text', md: 'Markdown', markdown: 'Markdown', html: 'Web page', htm: 'Web page',
  txt: 'Plain text', epub: 'ePub', pdf: 'PDF',
  json: 'JSON', yaml: 'YAML', yml: 'YAML', toml: 'TOML', xml: 'XML', csv: 'CSV', xlsx: 'Excel',
  zip: 'ZIP', '7z': '7-Zip', rar: 'RAR', tar: 'Tar', gz: 'Gzip', tgz: 'Tar + Gzip', bz2: 'Bzip2', xz: 'XZ',
  ttf: 'TrueType', otf: 'OpenType', woff: 'WOFF', woff2: 'WOFF2',
  srt: 'SubRip', vtt: 'WebVTT', ass: 'Advanced SSA', ssa: 'SubStation',
};

export function formatName(ext: string): string {
  return FORMAT[ext] ?? ext.toUpperCase();
}

export const KIND_NAME: Record<Kind, string> = {
  image: 'Image', video: 'Video', audio: 'Audio', doc: 'Document', pdf: 'PDF', data: 'Data', archive: 'Archive', font: 'Font', subtitle: 'Subtitles',
};

/** "for a video", for the Convert to heading. */
export const KIND_FOR: Record<Kind, string> = {
  image: 'for an image', video: 'for a video', audio: 'for audio', doc: 'for a document', pdf: 'for a PDF', data: 'for data', archive: 'for an archive', font: 'for a font', subtitle: 'for subtitles',
};

export function folderOf(path: string): string {
  const i = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));

  return i > 0 ? path.slice(0, i) : path;
}

export function channelsName(n: number | undefined): string {
  if (!n) return '—';
  if (n === 1) return 'Mono';
  if (n === 2) return 'Stereo';

  return `${n} ch`;
}

/** 0.6 -> "0:00.6", 134 -> "2:14" */
export function shortLength(seconds: number): string {
  if (seconds >= 10) {
    const s = Math.round(seconds);

    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  return `0:${seconds.toFixed(1).padStart(4, '0')}`;
}
