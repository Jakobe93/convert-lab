// What a file is: its kind from the extension, then details from ffprobe or ImageMagick.
import { randomUUID } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { kindOf } from '../../shared/formats';
import type { AddedFile, FileInfo } from '../../shared/types';
import { magick, run, type Tools } from './run';

/** Walking a dropped folder stops here, so dropping a drive by mistake does not hang the app. */
const MAX_FILES = 2000;

export async function expand(paths: string[]): Promise<string[]> {
  const files: string[] = [];

  async function walk(path: string): Promise<void> {
    if (files.length >= MAX_FILES) return;

    const s = await stat(path);

    if (s.isDirectory()) {
      const entries = await readdir(path, { withFileTypes: true });

      entries.sort((a, b) => a.name.localeCompare(b.name));

      for (const e of entries) await walk(join(path, e.name));
    } else if (s.isFile()) {
      files.push(path);
    }
  }

  for (const p of paths) await walk(p);

  return files;
}

function num(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;

  return Number.isFinite(n) ? n : undefined;
}

function rate(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;

  const [a, b] = value.split('/').map(Number);

  if (!a || !b) return undefined;

  return Math.round((a / b) * 100) / 100;
}

type Stream = Record<string, unknown>;

export async function probeMedia(tools: Tools, path: string): Promise<FileInfo> {
  const text = await run(tools.ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', path]);
  const data: unknown = JSON.parse(text);

  if (typeof data !== 'object' || data === null) return {};

  const streams = ('streams' in data && Array.isArray(data.streams) ? data.streams : []) as Stream[];
  const format = ('format' in data && typeof data.format === 'object' ? data.format : {}) as Stream;
  // Cover art in an mp3 shows up as a video stream; it is not a picture track.
  const video = streams.find((s) => s.codec_type === 'video' && !(s.disposition as Stream | undefined)?.attached_pic);
  const audio = streams.find((s) => s.codec_type === 'audio');

  return {
    format: typeof format.format_long_name === 'string' ? format.format_long_name : undefined,
    duration: num(format.duration),
    bitrate: num(format.bit_rate),
    width: num(video?.width),
    height: num(video?.height),
    fps: rate(video?.avg_frame_rate) ?? rate(video?.r_frame_rate),
    vcodec: typeof video?.codec_name === 'string' ? video.codec_name : undefined,
    acodec: typeof audio?.codec_name === 'string' ? audio.codec_name : undefined,
    channels: num(audio?.channels),
    sampleRate: num(audio?.sample_rate),
  };
}

export async function probeImage(tools: Tools, path: string): Promise<FileInfo> {
  const text = await magick(tools, ['-ping', path, '-format', '%w %h %m\\n', 'info:']);
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  const [w, h, m] = (lines[0] ?? '').split(' ');

  return { width: num(w), height: num(h), format: m, frames: lines.length || undefined };
}

export async function probe(tools: Tools, path: string): Promise<AddedFile | null> {
  const ext = extname(path).slice(1).toLowerCase();
  const kind = kindOf(ext);

  if (!kind) return null;

  const s = await stat(path);
  let info: FileInfo = {};
  let found = kind;

  try {
    if (kind === 'video' || kind === 'audio') info = await probeMedia(tools, path);
    else if (kind === 'image') info = await probeImage(tools, path);
  } catch {
    // A file the tools cannot read still goes in the queue; converting it gives the real error.
  }

  // An .mp4 or .webm with sound and no picture is an audio file.
  if (kind === 'video' && !info.vcodec && info.acodec) found = 'audio';

  return {
    id: randomUUID(),
    path,
    name: basename(path),
    ext,
    kind: found,
    size: s.size,
    modified: s.mtimeMs,
    info,
  };
}
