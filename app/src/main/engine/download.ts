// The Download tab: reads a link and downloads it with yt-dlp, joining video and audio with the
// bundled ffmpeg. YouTube makes yt-dlp run JavaScript; this process's own runtime does that
// (Electron runs as Node with ELECTRON_RUN_AS_NODE, and the tests run on Node).
import { readdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { downloadName, isAudio, sectionOf } from '../../shared/download';
import type { AudioStream, DownloadJob, LinkInfo, LinkProbe, VideoStream } from '../../shared/types';
import { planOutput } from './outpath';
import { run, ToolError, type Tools } from './run';

/** Arguments every yt-dlp run gets. */
function common(tools: Tools): string[] {
  // ffmpeg on PATH (development on Linux) is found by yt-dlp itself
  const ffmpeg = isAbsolute(tools.ffmpeg) ? ['--ffmpeg-location', dirname(tools.ffmpeg)] : [];

  return ['--ignore-config', '--no-warnings', '--encoding', 'utf-8', '--js-runtimes', `node:${process.execPath}`, ...ffmpeg];
}

const ENV = { ELECTRON_RUN_AS_NODE: '1', PYTHONIOENCODING: 'utf-8' };

/** yt-dlp's error, said plainly, with its own line after it. */
export function downloadError(e: unknown): Error {
  const text = e instanceof Error ? e.message : String(e);

  if (text === 'Cancelled') return new ToolError('Cancelled');

  const line = text.split(/\r?\n/).find((l) => l.startsWith('ERROR:'))?.replace(/^ERROR:\s*/, '') ?? text.split(/\r?\n/).pop() ?? text;
  const plain: [RegExp, string][] = [
    [/Private video/i, 'Private video'],
    [/members?-only|Join this channel/i, 'Members only'],
    [/confirm your age|age.restricted|inappropriate for some users/i, 'Age-restricted: needs a signed-in account'],
    [/not a bot/i, 'The site wants a sign-in to prove this is not a bot'],
    [/Sign in|login required|requires authentication/i, 'Needs a signed-in account'],
    [/removed|no longer available|Video unavailable|does not exist|HTTP Error 404/i, 'Removed or unavailable'],
    [/not available in your country|geo.?restrict/i, 'Not available in this country'],
    [/live event will begin|Premieres in|is_upcoming/i, 'Not out yet'],
    [/Unsupported URL|is not a valid URL/i, 'Not a link this can download'],
    [/getaddrinfo|Unable to download webpage|timed out|Connection refused|Network is unreachable/i, 'Could not reach the site'],
  ];
  const reason = plain.find(([re]) => re.test(line))?.[1];

  return new ToolError(reason ? `${reason}\n${line}` : line);
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function record(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function site(info: Record<string, unknown>): string {
  const domain = str(info.webpage_url_domain);

  if (domain) return domain.replace(/^www\./, '');

  try {
    return new URL(str(info.webpage_url)).hostname.replace(/^www\./, '');
  } catch {
    return str(info.extractor_key).toLowerCase();
  }
}

/** One video's info from yt-dlp's JSON. */
export function toLinkInfo(json: unknown, url: string): LinkInfo {
  const info = record(json);
  const formats = Array.isArray(info.formats) ? info.formats.map(record) : [];
  const duration = num(info.duration);
  const size = (f: Record<string, unknown>) => num(f.filesize) || num(f.filesize_approx) || Math.round((num(f.tbr) * 1000 * duration) / 8);
  const videos: VideoStream[] = formats
    .filter((f) => str(f.vcodec) && str(f.vcodec) !== 'none' && num(f.height) > 0)
    .map((f) => ({ height: num(f.height), fps: num(f.fps), vcodec: str(f.vcodec), ext: str(f.ext), size: size(f) }));
  const audios: AudioStream[] = formats
    .filter((f) => str(f.acodec) && str(f.acodec) !== 'none' && (!str(f.vcodec) || str(f.vcodec) === 'none'))
    .map((f) => ({ abr: num(f.abr) || num(f.tbr), acodec: str(f.acodec), ext: str(f.ext), size: size(f) }));

  // A site with one combined file (no separate streams) still has a picture and a sound
  if (!videos.length && !audios.length && num(info.height) > 0) {
    videos.push({ height: num(info.height), fps: num(info.fps), vcodec: str(info.vcodec), ext: str(info.ext), size: size(info) });
  }

  return {
    url: str(info.webpage_url) || url,
    title: str(info.title) || str(info.id) || url,
    channel: str(info.channel) || str(info.uploader) || str(info.uploader_id),
    duration,
    thumbnail: str(info.thumbnail),
    site: site(info),
    uploaded: str(info.upload_date),
    videos,
    audios,
  };
}

/** Reads a link: one video, or the list of videos in a playlist or channel. */
export async function probeLink(tools: Tools, url: string, signal?: AbortSignal): Promise<LinkProbe> {
  let out: string;

  try {
    out = await run(tools.ytdlp, [...common(tools), '--flat-playlist', '-J', '--', url], { env: ENV, signal });
  } catch (e) {
    throw downloadError(e);
  }

  const json: unknown = JSON.parse(out);
  const info = record(json);

  if (info._type === 'playlist' || Array.isArray(info.entries)) {
    const entries = (Array.isArray(info.entries) ? info.entries.map(record) : [])
      .map((e) => ({ url: str(e.url) || str(e.webpage_url), title: str(e.title) || str(e.id), duration: num(e.duration) }))
      .filter((e) => e.url);

    return { kind: 'playlist', title: str(info.title), entries };
  }

  return { kind: 'video', info: toLinkInfo(json, url) };
}

/** yt-dlp's format choice for the settings. */
export function formatArgs(job: DownloadJob): string[] {
  const s = job.settings;

  if (isAudio(s.format)) {
    const quality = s.audio === 'best' ? '0' : `${s.audio}K`;
    const pick = s.format === 'm4a' ? 'ba[ext=m4a]/ba/b' : 'ba/b';

    return ['-f', pick, '-x', '--audio-format', s.format, '--audio-quality', quality];
  }

  const res = s.video === 'best' ? 'res' : `res:${s.video}`;
  // MP4 plays everywhere with H.264 and AAC (YouTube has H.264 up to 1080p); WEBM wants VP9 and Opus
  const codecs = s.format === 'mp4' ? 'vcodec:h264,acodec:m4a' : 'vcodec:vp9,acodec:opus';
  const cap = s.video === 'best' ? '' : `[height<=${s.video}]`;

  // --recode-video only re-encodes when the site has nothing that fits the container
  return ['-f', `bv*${cap}+ba/b${cap}/bv*+ba/b`, '-S', `${res},${codecs}`, '--merge-output-format', s.format, '--recode-video', s.format];
}

function sectionArgs(job: DownloadJob): string[] {
  const section = sectionOf(job.settings, job.duration);

  if (section === 'bad') throw new ToolError('Start and End do not make a part of this video');
  if (!section) return [];

  return ['--download-sections', `*${section.start}-${section.end}`, '--force-keyframes-at-cuts'];
}

const PROGRESS = 'CLPROG';
const FIELDS = ['downloaded_bytes', 'total_bytes', 'total_bytes_estimate', 'speed', 'eta'].map((f) => `%(progress.${f})s`).join(' ');

/** Downloads one link into the job's folder. */
export async function downloadLink(
  tools: Tools,
  job: DownloadJob,
  onProgress: (fraction: number, detail?: { speed?: number; eta?: number }) => void,
  signal: AbortSignal,
): Promise<{ out?: string; outSize?: number; skipped?: boolean }> {
  const ext = job.settings.format;
  const name = downloadName(job.settings.nameTemplate, job.title, job.channel);
  const plan = await planOutput(join(job.folder, `${name}.link`), 'download', ext, {
    saveTo: 'folder', folder: job.folder, nameTemplate: '{name}', exists: job.exists, keepMetadata: false,
  });

  if (!plan) return { skipped: true };

  // yt-dlp writes under a name of its own, then it is renamed: a title can hold anything
  const temp = `.cl-${job.id.replace(/[^\w-]/g, '')}`;
  let streams = 1;
  let stream = 0;
  let written = '';

  const args = [
    ...common(tools),
    '--no-playlist',
    '--newline',
    '--progress-template', `download:${PROGRESS} ${FIELDS}`,
    '--print', 'after_move:filepath',
    '--no-simulate',
    '--no-mtime',
    ...formatArgs(job),
    ...sectionArgs(job),
    '-P', job.folder,
    '-o', `${temp}.%(ext)s`,
    '--', job.url,
  ];

  try {
    await run(tools.ytdlp, args, {
      env: ENV,
      signal,
      onLine: (line) => {
        const picked = /Downloading \d+ format\(s\): (\S+)/.exec(line);

        if (picked?.[1]) streams = picked[1].split('+').length;
        if (line.startsWith('[download] Destination:')) stream = Math.min(stream + 1, streams);

        if (line.startsWith(PROGRESS)) {
          const [, done, total, estimate, speed, eta] = line.split(' ').map(Number);
          const whole = total || estimate;

          if (whole && done !== undefined && Number.isFinite(done)) {
            const part = Math.min(1, done / whole);

            onProgress(Math.min(0.95, ((Math.max(stream, 1) - 1 + part) / streams) * 0.95), {
              speed: Number.isFinite(speed) ? speed : undefined,
              eta: Number.isFinite(eta) ? eta : undefined,
            });
          }
        } else if (/^\[(Merger|ExtractAudio|VideoConvertor|FixupM3u8|FixupM4a)\]/.test(line)) {
          onProgress(0.96);
        } else if (line.trim() && !line.startsWith('[') && line.includes(temp)) {
          written = line.trim();
        }
      },
    });
  } catch (e) {
    await clean(job.folder, temp);
    throw downloadError(e);
  }

  if (!written) {
    await clean(job.folder, temp);
    throw new ToolError('yt-dlp finished without saying which file it wrote');
  }

  if (job.exists === 'replace') await rm(plan.path, { force: true });
  await rename(written, plan.path);
  await clean(job.folder, temp);

  return { out: plan.path, outSize: (await stat(plan.path)).size };
}

/** Removes what a stopped download left behind (.part files, the streams before joining). */
async function clean(folder: string, temp: string): Promise<void> {
  const names = await readdir(folder).catch(() => []);

  await Promise.all(names.filter((n) => n.startsWith(temp)).map((n) => rm(join(folder, n), { force: true, recursive: true })));
}

/** A thumbnail as a data URL, so the window shows it without loading anything itself. */
export async function fetchThumbnail(url: string): Promise<string> {
  if (!/^https?:\/\//i.test(url)) return '';

  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });

  if (!res.ok) return '';

  const type = res.headers.get('content-type') ?? 'image/jpeg';

  if (!type.startsWith('image/')) return '';

  const bytes = Buffer.from(await res.arrayBuffer());

  if (bytes.length > 3_000_000) return '';

  return `data:${type.split(';')[0]};base64,${bytes.toString('base64')}`;
}
