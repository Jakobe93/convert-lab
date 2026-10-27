// Video, audio and subtitle conversions: the ffmpeg command for each target.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { crfFor, type AudioSettings, type VideoSettings } from '../../shared/formats';
import { span, trim, type Trim } from '../../shared/estimate';
import type { FileInfo } from '../../shared/types';
import { run, type Tools } from './run';
import { stem } from './outpath';

export type Progress = (fraction: number) => void;

/** Input arguments with the trim: -ss before -i (fast, and exact when re-encoding), -t after. */
function input(path: string, t: Trim): string[] {
  return [...(t.start !== null ? ['-ss', String(t.start)] : []), '-i', path, ...(t.length !== null ? ['-t', String(t.length)] : [])];
}

const AUDIO_CODEC: Record<string, string[]> = {
  mp3: ['-c:a', 'libmp3lame'],
  ogg: ['-c:a', 'libvorbis'],
  opus: ['-c:a', 'libopus'],
  m4a: ['-c:a', 'aac'],
  aac: ['-c:a', 'aac', '-f', 'adts'],
  flac: ['-c:a', 'flac'],
  wav: ['-c:a', 'pcm_s16le'],
  aiff: ['-c:a', 'pcm_s16be'],
  wma: ['-c:a', 'wmav2'],
};

const LOSSLESS = new Set(['flac', 'wav', 'aiff']);

function audioArgs(target: string, s: AudioSettings): string[] {
  const codec = AUDIO_CODEC[target];

  if (!codec) throw new Error(`no audio codec for ${target}`);

  return [
    '-vn',
    ...codec,
    ...(LOSSLESS.has(target) ? [] : ['-b:a', `${target === 'opus' ? Math.min(Number(s.bitrate), 256) : s.bitrate}k`]),
    ...(s.sampleRate !== 'same' ? ['-ar', s.sampleRate] : target === 'opus' ? ['-ar', '48000'] : []),
    ...(s.channels === 'mono' ? ['-ac', '1'] : s.channels === 'stereo' ? ['-ac', '2'] : []),
  ];
}

/** Scale and frame-rate filters. Never scales up. */
function videoFilters(s: VideoSettings, extra: string[] = []): string[] {
  const height = s.size === 'custom' ? s.customHeight : s.size === 'same' ? 0 : Number(s.size);
  const f: string[] = [];

  if (height > 0) f.push(`scale=-2:'min(${height},ih)'`);
  if (s.fps !== 'same') f.push(`fps=${s.fps}`);

  f.push(...extra);

  return f.length ? ['-vf', f.join(',')] : [];
}

const X264_PRESET = { fast: 'veryfast', balanced: 'medium', small: 'slow' } as const;
const VPX_CPU = { fast: '5', balanced: '3', small: '1' } as const;
const SVT_PRESET = { fast: '10', balanced: '7', small: '4' } as const;

function videoCodec(target: string, s: VideoSettings): { v: string[]; a: string[] } {
  const crf = String(crfFor(target, s.quality));
  const aac = ['-c:a', 'aac', '-b:a', '160k'];

  switch (target) {
    case 'mp4-h264':
      return { v: ['-c:v', 'libx264', '-crf', crf, '-preset', X264_PRESET[s.speed], '-pix_fmt', 'yuv420p', '-movflags', '+faststart'], a: aac };
    case 'mp4-h265':
      return { v: ['-c:v', 'libx265', '-crf', crf, '-preset', X264_PRESET[s.speed], '-pix_fmt', 'yuv420p', '-tag:v', 'hvc1', '-movflags', '+faststart'], a: aac };
    case 'webm-vp9':
      return {
        v: ['-c:v', 'libvpx-vp9', '-crf', crf, '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', VPX_CPU[s.speed]],
        a: ['-c:a', 'libopus', '-b:a', '128k'],
      };
    case 'webm-av1':
      return { v: ['-c:v', 'libsvtav1', '-crf', crf, '-preset', SVT_PRESET[s.speed], '-pix_fmt', 'yuv420p'], a: ['-c:a', 'libopus', '-b:a', '128k'] };
    case 'mkv':
    case 'mov':
    case 'flv':
      return { v: ['-c:v', 'libx264', '-crf', crf, '-preset', X264_PRESET[s.speed], '-pix_fmt', 'yuv420p'], a: aac };
    case 'avi':
      return { v: ['-c:v', 'mpeg4', '-q:v', String(Math.round(2 + (1 - s.quality / 100) * 10))], a: ['-c:a', 'libmp3lame', '-b:a', '192k'] };
    case 'wmv':
      return { v: ['-c:v', 'wmv2', '-q:v', String(Math.round(2 + (1 - s.quality / 100) * 10))], a: ['-c:a', 'wmav2', '-b:a', '192k'] };
    default:
      throw new Error(`no video codec for ${target}`);
  }
}

/** Runs ffmpeg with progress on stdout. */
export async function ffmpeg(tools: Tools, args: string[], seconds: number, onProgress: Progress, signal?: AbortSignal): Promise<void> {
  await run(tools.ffmpeg, ['-hide_banner', '-nostdin', '-y', '-progress', 'pipe:1', '-nostats', ...args], {
    signal,
    onLine: (line) => {
      const m = /^out_time_(?:us|ms)=(\d+)/.exec(line);

      if (m?.[1]) onProgress(Math.min(0.99, Number(m[1]) / 1e6 / seconds));
    },
  });
}

export type MediaJob = {
  path: string;
  info: FileInfo;
  target: string;
  out: string;
  keepMetadata: boolean;
  signal?: AbortSignal;
  onProgress: Progress;
};

function meta(keep: boolean): string[] {
  return keep ? [] : ['-map_metadata', '-1'];
}

export async function convertVideo(tools: Tools, job: MediaJob, s: VideoSettings, a: AudioSettings): Promise<void> {
  const t = trim(s.trimStart, s.trimEnd, job.info.duration);
  const seconds = span(job.info.duration, t);
  const go = (args: string[]) => ffmpeg(tools, [...input(job.path, t), ...args, ...meta(job.keepMetadata)], seconds, job.onProgress, job.signal);
  const target = job.target;

  if (AUDIO_CODEC[target]) {
    await go([...audioArgs(target, a), job.out]);
    return;
  }

  switch (target) {
    case 'gif': {
      // One pass with a palette made from the clip itself; 15 fps and 480 px unless asked otherwise.
      const fps = s.fps === 'same' ? '15' : s.fps;
      const height = s.size === 'same' ? 480 : s.size === 'custom' ? s.customHeight : Number(s.size);
      const graph = `fps=${fps},scale=-2:'min(${height},ih)':flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a`;

      await go(['-filter_complex', graph, '-loop', '0', job.out]);
      return;
    }
    case 'webp-anim':
      await go([
        ...videoFilters({ ...s, fps: s.fps === 'same' ? '24' : s.fps }),
        '-an', '-c:v', 'libwebp_anim', '-quality', String(Math.round(s.quality)), '-loop', '0', job.out,
      ]);
      return;
    case 'apng':
      await go([...videoFilters({ ...s, fps: s.fps === 'same' ? '24' : s.fps }), '-an', '-c:v', 'apng', '-plays', '0', '-f', 'apng', job.out]);
      return;
    case 'frames-png':
    case 'frames-jpg': {
      await mkdir(job.out, { recursive: true });
      const ext = target === 'frames-png' ? 'png' : 'jpg';

      await go([...videoFilters(s), '-an', ...(ext === 'jpg' ? ['-q:v', '2'] : []), join(job.out, `${stem(job.path)}_%05d.${ext}`)]);
      return;
    }
    case 'thumb': {
      // A frame a tenth of the way in, which skips black lead-ins.
      const at = (job.info.duration ?? 0) * 0.1;

      await ffmpeg(tools, ['-ss', String(at), '-i', job.path, ...videoFilters({ ...s, fps: 'same' }), '-frames:v', '1', '-an', job.out], 1, job.onProgress, job.signal);
      return;
    }
    default: {
      const c = videoCodec(target, s);

      await go([...videoFilters(s), ...c.v, ...(s.audio ? c.a : ['-an']), job.out]);
    }
  }
}

export async function convertAudio(tools: Tools, job: MediaJob, a: AudioSettings): Promise<void> {
  const t = trim(a.trimStart, a.trimEnd, job.info.duration);

  await ffmpeg(tools, [...input(job.path, t), ...audioArgs(job.target, a), ...meta(job.keepMetadata), job.out], span(job.info.duration, t), job.onProgress, job.signal);
}

export async function convertSubtitle(tools: Tools, job: MediaJob): Promise<void> {
  await ffmpeg(tools, ['-i', job.path, job.out], 1, job.onProgress, job.signal);
}
