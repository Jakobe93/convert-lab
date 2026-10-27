// NUI media: video, sound and images sized for the game's built-in browser (CEF). A loading screen
// video is VP9 WEBM hitting a target size with two passes, and can loop without a jump.
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NuiJob } from '../../shared/types';
import { ffmpeg } from './ffmpeg';
import { planOutput } from './outpath';
import { magick, type Tools } from './run';

/** The fade from the end back into the start, for a seamless loop. */
const LOOP_FADE = 0.5;

export type NuiDone = { out: string; bytes: number };

function outExt(job: NuiJob): string {
  if (job.preset === 'video') return 'webm';
  if (job.preset === 'sound') return job.sound.format;

  return job.image.format;
}

export async function convertNui(tools: Tools, job: NuiJob, onProgress: (f: number) => void, signal?: AbortSignal): Promise<NuiDone> {
  const plan = await planOutput(job.path, job.preset, outExt(job), { saveTo: 'folder', folder: job.folder, nameTemplate: '{name}', exists: 'rename', keepMetadata: false });

  if (!plan) throw new Error('No output name');

  const out = plan.path;

  await mkdir(job.folder, { recursive: true });

  if (job.preset === 'image') {
    const i = job.image;

    await magick(tools, [
      `${job.path}[0]`, '-auto-orient',
      ...(i.longest ? ['-resize', `${i.longest}x${i.longest}>`] : []),
      ...(i.format === 'jpg' ? ['-background', 'white', '-alpha', 'remove', '-alpha', 'off'] : []),
      ...(i.format === 'png' ? [] : ['-quality', String(i.quality)]),
      '-strip', out,
    ], { signal });
  } else if (job.preset === 'sound') {
    const s = job.sound;

    await ffmpeg(tools, [
      '-i', job.path, '-vn', '-map_metadata', '-1',
      '-c:a', s.format === 'ogg' ? 'libvorbis' : 'libmp3lame', '-b:a', `${s.bitrate}k`, '-ac', s.channels === 'mono' ? '1' : '2', out,
    ], job.info.duration ?? 1, onProgress, signal);
  } else {
    await video(tools, job, out, onProgress, signal);
  }

  return { out, bytes: (await stat(out)).size };
}

async function video(tools: Tools, job: NuiJob, out: string, onProgress: (f: number) => void, signal?: AbortSignal): Promise<void> {
  const v = job.video;
  const duration = job.info.duration ?? 0;
  const fade = v.loop && duration > LOOP_FADE * 4 ? LOOP_FADE : 0;
  const length = Math.max(0.1, duration - fade);
  const fps = Math.min(30, job.info.fps ?? 30);
  const scale = `scale=-2:'min(${v.size},ih)',fps=${fps}`;
  // A seamless loop: the clip from `fade` on, crossfading over its last `fade` seconds into its own
  // start, so the last frame leads into the first.
  const graph = fade
    ? `[0:v]${scale},split[a][b];[a]trim=start=${fade},setpts=PTS-STARTPTS[main];[b]trim=0:${fade},setpts=PTS-STARTPTS[head];[main][head]xfade=transition=fade:duration=${fade}:offset=${Math.max(0, length - fade)}[v]`
    : `[0:v]${scale}[v]`;
  const audio = v.audio && job.info.acodec ? ['-map', '0:a:0?', '-c:a', 'libopus', '-b:a', '96k', '-t', String(length)] : ['-an'];
  const base = ['-i', job.path, '-filter_complex', graph, '-map', '[v]', '-c:v', 'libvpx-vp9', '-row-mt', '1', '-pix_fmt', 'yuv420p', '-map_metadata', '-1'];

  if (v.mode === 'quality') {
    const args = [...base, '-crf', '33', '-b:v', '0', '-deadline', 'good', '-cpu-used', '2', ...audio, out];

    await ffmpeg(tools, args, length, onProgress, signal);
    return;
  }

  // Two passes to land on the size: the first measures, the second writes.
  const audioBits = v.audio && job.info.acodec ? 96_000 : 0;
  const bitrate = Math.max(100_000, Math.floor((v.targetMB * 1024 * 1024 * 8 * 0.97) / length - audioBits));
  const work = await mkdtemp(join(tmpdir(), 'convertlab-nui-'));
  const log = join(work, 'pass');
  const nul = process.platform === 'win32' ? 'NUL' : '/dev/null';

  try {
    const pass = [...base, '-b:v', String(bitrate), '-passlogfile', log, '-deadline', 'good'];

    await ffmpeg(tools, [...pass, '-pass', '1', '-cpu-used', '4', '-an', '-f', 'webm', nul], length, (f) => onProgress(f / 2), signal);
    await ffmpeg(tools, [...pass, '-pass', '2', '-cpu-used', '2', ...audio, out], length, (f) => onProgress(0.5 + f / 2), signal);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
