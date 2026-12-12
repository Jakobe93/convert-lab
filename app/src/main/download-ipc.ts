// The Download tab's channels. Each download is written to History when it finishes.
import { type BrowserWindow } from 'electron';
import { AUDIO_QUALITIES, downloadSummary, VIDEO_QUALITIES } from '../shared/download';
import type { AudioQuality, DownloadFormat, DownloadJob, DownloadSettings, JobEvent, VideoQuality } from '../shared/types';
import { downloadLink, fetchThumbnail, probeLink } from './engine/download';
import type { Tools } from './engine/run';
import { history, runQueue, type Progress } from './jobs';
import { ytdlpPath } from './ytdlp';

type Handle = (channel: string, fn: (...args: unknown[]) => unknown) => void;

const FORMATS: DownloadFormat[] = ['mp4', 'webm', 'mp3', 'm4a'];
const EXISTS: DownloadJob['exists'][] = ['rename', 'replace', 'skip'];

const field = (v: object, key: string): unknown => Reflect.get(v, key);

function toSettings(v: unknown): DownloadSettings | null {
  if (typeof v !== 'object' || v === null) return null;

  const format = FORMATS.find((f) => f === field(v, 'format'));
  const video = VIDEO_QUALITIES.find((q): q is VideoQuality => q === field(v, 'video'));
  const audio = AUDIO_QUALITIES.find((q): q is AudioQuality => q === field(v, 'audio'));
  const nameTemplate = field(v, 'nameTemplate');
  const start = field(v, 'start');
  const end = field(v, 'end');

  if (!format || video === undefined || audio === undefined) return null;
  if (typeof nameTemplate !== 'string' || typeof start !== 'string' || typeof end !== 'string') return null;

  return { format, video, audio, nameTemplate, start, end };
}

function toJob(v: unknown): DownloadJob | null {
  if (typeof v !== 'object' || v === null) return null;

  const settings = toSettings(field(v, 'settings'));
  const exists = EXISTS.find((e) => e === field(v, 'exists'));
  const [id, url, title, channel, folder] = ['id', 'url', 'title', 'channel', 'folder'].map((k) => field(v, k));
  const duration = field(v, 'duration');

  if (!settings || !exists) return null;
  if (typeof id !== 'string' || typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
  if (typeof title !== 'string' || typeof channel !== 'string' || typeof folder !== 'string' || !folder) return null;
  if (typeof duration !== 'number') return null;

  return { id, url, title, channel, folder, duration, settings, exists };
}

export function registerDownloadIpc(window: BrowserWindow, tools: Tools, handle: Handle): void {
  const withYtdlp = async (): Promise<Tools> => ({ ...tools, ytdlp: await ytdlpPath(tools.ytdlp) });

  handle('download:probe', async (url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) throw new Error('Not a link');

    return probeLink(await withYtdlp(), url.trim());
  });

  handle('download:thumb', (url) => (typeof url === 'string' ? fetchThumbnail(url).catch(() => '') : ''));

  handle('download:run', async (jobs) => {
    const list = (Array.isArray(jobs) ? jobs : []).map(toJob).filter((j): j is DownloadJob => j !== null);
    const run = await withYtdlp();
    const work = (job: DownloadJob, onProgress: Progress, signal: AbortSignal) => downloadLink(run, job, onProgress, signal);
    const send = (e: JobEvent) => window.webContents.send('download:event', e);

    return runQueue(list, work, send, (job, state, ms, done, error) => {
      void history.add({
        kind: 'download',
        name: job.title,
        source: job.url,
        from: 'LINK',
        to: downloadSummary(job.settings),
        download: job.settings,
        state,
        out: done?.out,
        before: 0,
        after: done?.outSize,
        ms,
        error,
      });
    });
  });
}
