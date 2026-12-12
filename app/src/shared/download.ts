// The Download tab's choices and estimates, shared by the UI and the engine.
import type { AudioQuality, DownloadFormat, DownloadSettings, LinkInfo, VideoQuality } from './types';

export const VIDEO_QUALITIES: VideoQuality[] = ['best', 1440, 1080, 720, 480];
export const AUDIO_QUALITIES: AudioQuality[] = ['best', 320, 192, 128];

export const defaultDownload = (): DownloadSettings => ({ format: 'mp4', video: 1080, audio: 'best', nameTemplate: '{title}', start: '', end: '' });

export const isAudio = (format: DownloadFormat): boolean => format === 'mp3' || format === 'm4a';

/** "1:20", "01:02:03" or "80" to seconds; null when it is not a time. "" is null too. */
export function parseTime(text: string): number | null {
  const t = text.trim();

  if (!/^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(t)) return null;

  return t.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
}

export function formatTime(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');

  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

export type Section = { start: number; end: number };

/** The part to download: null for the whole video, 'bad' when the boxes do not make a range. */
export function sectionOf(settings: DownloadSettings, duration: number): Section | null | 'bad' {
  if (!settings.start.trim() && !settings.end.trim()) return null;

  const start = settings.start.trim() ? parseTime(settings.start) : 0;
  const end = settings.end.trim() ? parseTime(settings.end) : duration || null;

  if (start === null || end === null || end <= start) return 'bad';
  if (duration && (start >= duration || end > duration + 1)) return 'bad';

  return { start, end };
}

/** The heights a video has, for greying out the sizes it does not. */
export function heightsOf(info: LinkInfo): number[] {
  return [...new Set(info.videos.map((v) => v.height))].sort((a, b) => b - a);
}

/** A direct file link lists no streams: every size stays open and yt-dlp takes what there is. */
export function qualityAvailable(info: LinkInfo, q: VideoQuality): boolean {
  if (q === 'best' || !info.videos.length) return true;

  const top = heightsOf(info)[0] ?? 0;

  return top >= q;
}

/** Bytes for a stream the site gave no size for: bitrate (kbit/s) × length. */
const sized = (size: number, kbps: number, duration: number) => size || Math.round((kbps * 1000 * duration) / 8);

/** A rough size for the file, before downloading. 0 when there is nothing to go on. */
export function estimateDownload(info: LinkInfo, settings: DownloadSettings): number {
  const section = sectionOf(settings, info.duration);
  const part = section && section !== 'bad' && info.duration ? (section.end - section.start) / info.duration : 1;
  const length = info.duration * part;

  if (isAudio(settings.format) && settings.audio !== 'best') return Math.round((settings.audio * 1000 * length) / 8);

  const audio = [...info.audios].sort((a, b) => b.abr - a.abr)[0];
  const audioBytes = audio ? sized(audio.size, audio.abr, info.duration) * part : 0;

  if (isAudio(settings.format)) return Math.round(audioBytes);

  const cap = settings.video === 'best' ? Infinity : settings.video;
  const want = settings.format === 'webm' ? /^(vp0?9|av01)/ : /^(avc1|h264)/;
  const fit = info.videos.filter((v) => v.height <= cap).sort((a, b) => b.height - a.height || Number(want.test(b.vcodec)) - Number(want.test(a.vcodec)));
  const video = fit[0];

  if (!video) return 0;

  return Math.round(video.size * part + audioBytes);
}

export function qualityName(settings: DownloadSettings): string {
  if (isAudio(settings.format)) return settings.audio === 'best' ? 'best' : `${settings.audio} kbps`;

  return settings.video === 'best' ? 'best' : `${settings.video}p`;
}

/** "MP4 · 1080p", "MP3 · 192 kbps · 1:20 to 2:05", for the table and History. */
export function downloadSummary(settings: DownloadSettings): string {
  const parts = [settings.format.toUpperCase(), qualityName(settings)];

  if (settings.start.trim() || settings.end.trim()) parts.push(`${settings.start.trim() || '0:00'} to ${settings.end.trim() || 'end'}`);

  return parts.join(' · ');
}

/** The file name from the template, before cleaning: {title} and {channel}. */
export function downloadName(template: string, title: string, channel: string): string {
  return (template.trim() || '{title}').replaceAll('{title}', title).replaceAll('{channel}', channel);
}
