// The Convert tab's "Estimated output" and the trim maths, shared by the window and the engine.
import { crfFor, parseTime, type AudioSettings, type VideoSettings } from './formats';
import type { FileInfo } from './types';

export const AUDIO_TARGETS = new Set(['mp3', 'ogg', 'opus', 'm4a', 'aac', 'flac', 'wav', 'aiff', 'wma']);

export type Trim = { start: number | null; length: number | null };

export function trim(startText: string, endText: string, duration: number | undefined): Trim {
  const start = parseTime(startText);
  const end = parseTime(endText);
  const from = start ?? 0;
  const to = end !== null && (duration === undefined || end < duration) ? end : null;

  return { start: start && start > 0 ? start : null, length: to !== null && to > from ? to - from : null };
}

/** The part of the file that is converted, for the progress fraction. */
export function span(duration: number | undefined, t: Trim): number {
  if (t.length !== null) return t.length;

  return Math.max(0.001, (duration ?? 0) - (t.start ?? 0));
}

/** A rough output size for the Convert tab's "Estimated output", in bytes; null when there is no
 * sensible guess (images, documents, lossless video). */
export function estimate(kind: 'video' | 'audio', target: string, info: FileInfo, v: VideoSettings, a: AudioSettings): number | null {
  const t = trim(kind === 'video' ? v.trimStart : a.trimStart, kind === 'video' ? v.trimEnd : a.trimEnd, info.duration);
  const seconds = info.duration ? span(info.duration, t) : 0;

  if (!seconds) return null;

  const rate = a.sampleRate === 'same' ? info.sampleRate ?? 44100 : Number(a.sampleRate);
  const channels = a.channels === 'mono' ? 1 : a.channels === 'stereo' ? 2 : info.channels ?? 2;

  const audioBits = (target: string): number | null => {
    // FLAC is about 55 % of the PCM it holds; WAV and AIFF are the PCM itself.
    if (target === 'flac') return rate * channels * 16 * 0.55;
    if (target === 'wav' || target === 'aiff') return rate * channels * 16;
    if (AUDIO_TARGETS.has(target)) return Number(a.bitrate) * 1000;

    return null;
  };

  const direct = audioBits(target);

  if (direct !== null) return (direct * seconds) / 8;
  if (kind !== 'video' || !info.width || !info.height) return null;
  if (!['mp4-h264', 'mp4-h265', 'webm-vp9', 'webm-av1', 'mkv', 'mov', 'flv'].includes(target)) return null;

  const h = v.size === 'same' ? info.height : Math.min(info.height, v.size === 'custom' ? v.customHeight : Number(v.size));
  const w = (info.width / info.height) * h;
  const fps = v.fps === 'same' ? info.fps ?? 30 : Number(v.fps);
  // Bits per pixel at CRF 23 on H.264, halving every 6 CRF; the newer codecs need about 60 %.
  const crf = crfFor(target === 'mp4-h264' || target === 'mkv' || target === 'mov' || target === 'flv' ? 'mp4-h264' : target, v.quality);
  const base = target === 'mp4-h265' || target === 'webm-av1' ? 0.6 : target === 'webm-vp9' ? 0.7 : 1;
  const ref = target === 'mp4-h265' ? 28 : target === 'webm-vp9' || target === 'webm-av1' ? 32 : 23;
  const bpp = 0.1 * base * Math.pow(2, (ref - crf) / 6);
  const audio = v.audio && info.acodec ? 160_000 : 0;

  return ((w * h * fps * bpp + audio) * seconds) / 8;
}
