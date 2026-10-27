// NUI media presets: what each one makes, its budget, and a size estimate before converting.
// Shared by the FiveM tab and the engine.
import type { Kind } from './formats';
import type { FileInfo, NuiImage, NuiPreset, NuiSound, NuiVideo } from './types';

/** Sounds longer than this are loading screen music: stereo, a higher bitrate, a bigger budget. */
export const MUSIC_SECONDS = 30;
/** Everything a loading screen ships, together [VERIFY] a good ceiling for players' first join. */
export const LOADSCREEN_BUDGET = 60 * 1024 * 1024;

const MB = 1024 * 1024;

export function defaultVideo(): NuiVideo {
  return { size: 1080, mode: 'size', targetMB: 40, audio: false, loop: true };
}

export function defaultSound(duration = 0): NuiSound {
  return duration > MUSIC_SECONDS ? { format: 'ogg', channels: 'stereo', bitrate: 128 } : { format: 'ogg', channels: 'mono', bitrate: 96 };
}

export function defaultImage(): NuiImage {
  return { format: 'webp', quality: 85, longest: 1920 };
}

export function presetFor(kind: Kind): NuiPreset | null {
  if (kind === 'video') return 'video';
  if (kind === 'audio') return 'sound';
  if (kind === 'image') return 'image';

  return null;
}

export function presetName(preset: NuiPreset, duration = 0): string {
  if (preset === 'video') return 'Loading screen video';
  if (preset === 'image') return 'UI image';

  return duration > MUSIC_SECONDS ? 'Loading screen music' : 'UI sound';
}

export function videoLine(v: NuiVideo): string {
  return `WEBM · VP9 · ${v.size}p · 30 fps · ${v.audio ? 'with audio' : 'no audio'}`;
}

export function soundLine(s: NuiSound): string {
  return `${s.format.toUpperCase()} · ${s.format === 'ogg' ? 'Vorbis' : 'MP3'} · ${s.channels} · ${s.bitrate} kbps`;
}

export function imageLine(i: NuiImage): string {
  return `${i.format.toUpperCase()}${i.format === 'png' ? '' : ` · ${i.quality}`} · ${i.longest ? `longest side ${i.longest}` : 'same size'}`;
}

/** A file's budget: what it should stay under. */
export function budgetFor(preset: NuiPreset, v: NuiVideo, duration = 0): number {
  if (preset === 'video') return v.mode === 'size' ? v.targetMB * MB : 40 * MB;
  if (preset === 'image') return MB;

  return duration > MUSIC_SECONDS ? 10 * MB : 256 * 1024;
}

/** Bytes it will roughly come out at; null when there is no sensible guess (images). */
export function estimateNui(preset: NuiPreset, info: FileInfo, v: NuiVideo, s: NuiSound): number | null {
  const seconds = info.duration ?? 0;

  if (!seconds) return null;
  if (preset === 'sound') return (s.bitrate * 1000 * seconds) / 8;
  if (preset !== 'video') return null;
  if (v.mode === 'size') return v.targetMB * MB * 0.97;

  // VP9 at CRF 33: about 0.05 bits per pixel at 30 fps.
  const h = Math.min(info.height ?? v.size, v.size);
  const w = info.width && info.height ? (info.width / info.height) * h : (16 / 9) * h;

  return ((w * h * 30 * 0.05 + (v.audio ? 96_000 : 0)) * (v.loop ? Math.max(0, seconds - 0.5) : seconds)) / 8;
}
