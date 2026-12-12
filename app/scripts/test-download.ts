// Download tests: yt-dlp reads a video from a small local web server (its generic extractor), so
// they need no outside site. YouTube itself is not tested here: GitHub's runners are often asked
// to sign in, so a YouTube check would fail for reasons that are not the app's.
import { existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { defaultDownload, estimateDownload, parseTime, sectionOf } from '../src/shared/download';
import type { DownloadJob, DownloadSettings } from '../src/shared/types';
import { downloadError, downloadLink, probeLink, toLinkInfo } from '../src/main/engine/download';
import { probeMedia } from '../src/main/engine/probe';
import { run } from '../src/main/engine/run';
import type { Ctx } from './test-tools';

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));

function testPlain(c: Ctx): void {
  const times = [parseTime('1:20'), parseTime('80'), parseTime('1:02:03'), parseTime('1:2:3:4'), parseTime('abc')];

  if (JSON.stringify(times) === JSON.stringify([80, 80, 3723, null, null])) c.ok('download: times');
  else c.bad('download: times', JSON.stringify(times));

  const s = (start: string, end: string): DownloadSettings => ({ ...defaultDownload(), start, end });
  const sections = [sectionOf(s('', ''), 100), sectionOf(s('1:00', ''), 100), sectionOf(s('2:00', '1:00'), 300), sectionOf(s('', '3:00'), 100)];

  if (JSON.stringify(sections) === JSON.stringify([null, { start: 60, end: 100 }, 'bad', 'bad'])) c.ok('download: Start / End');
  else c.bad('download: Start / End', JSON.stringify(sections));

  const reasons = [
    'ERROR: [youtube] abc: Private video. Sign in if you\'ve been granted access to this video',
    'ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate for some users.',
    'ERROR: [youtube] abc: Video unavailable. This video has been removed by the uploader',
    'ERROR: Unsupported URL: https://example.com/',
  ].map((e) => downloadError(new Error(`yt-dlp failed (exit 1):\n${e}`)).message.split('\n')[0]);

  // yt-dlp's JSON for a site with separate streams, cut down to what is read
  const info = toLinkInfo({
    title: 'Sample Video', channel: 'Sample Channel', duration: 100, webpage_url: 'https://www.example.com/watch?v=1', webpage_url_domain: 'example.com',
    formats: [
      { vcodec: 'avc1.640028', acodec: 'none', height: 1080, fps: 30, ext: 'mp4', filesize: 50_000_000 },
      { vcodec: 'vp09.00.40.08', acodec: 'none', height: 1440, fps: 60, ext: 'webm', filesize_approx: 90_000_000 },
      { vcodec: 'none', acodec: 'mp4a.40.2', abr: 128, ext: 'm4a', filesize: 1_600_000 },
    ],
  }, 'https://www.example.com/watch?v=1');
  const sizes = [estimateDownload(info, defaultDownload()), estimateDownload(info, { ...defaultDownload(), format: 'mp3', audio: 192 }), estimateDownload(info, { ...defaultDownload(), start: '0:50' })];

  if (info.site === 'example.com' && info.videos.length === 2 && info.audios.length === 1 && sizes.join() === '51600000,2400000,25800000') c.ok('download: reads streams and estimates sizes');
  else c.bad('download: streams', `${JSON.stringify(info)} ${sizes.join()}`);

  if (reasons.join('|') === 'Private video|Age-restricted: needs a signed-in account|Removed or unavailable|Not a link this can download') {
    c.ok('download: plain reasons for errors');
  } else {
    c.bad('download: reasons', reasons.join(' | '));
  }
}

export async function testDownload(c: Ctx): Promise<void> {
  testPlain(c);

  const have = await run(c.tools.ytdlp, ['--version']).then(() => true, () => false);

  if (!have) {
    if (c.strict) c.bad('download', `no yt-dlp at ${c.tools.ytdlp}`);
    else c.skip('download: no yt-dlp here');

    return;
  }

  const clip = await readFile(c.f.video ?? '');
  const server = createServer((req, res) => {
    if (req.url === '/clip.mp4') {
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': clip.length });
      res.end(clip);
    } else {
      res.writeHead(404).end();
    }
  });

  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));

  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/clip.mp4`;
  const folder = join(c.work, 'downloads');
  const job = (id: string, settings: Partial<DownloadSettings>): DownloadJob => ({
    id, url, title: 'Sample Clip', channel: 'Sample Channel', duration: 3, folder, exists: 'rename', settings: { ...defaultDownload(), ...settings },
  });
  const length = async (path: string) => (await probeMedia(c.tools, path)).duration ?? 0;

  try {
    const probe = await probeLink(c.tools, url);

    // A direct file link: yt-dlp knows its name, not its streams
    if (probe.kind === 'video' && probe.info.title === 'clip') c.ok('download: reads a link');
    else c.bad('download: probe', JSON.stringify(probe).slice(0, 400));

    const mp4 = await downloadLink(c.tools, job('a', {}), () => undefined, new AbortController().signal);

    if (mp4.out?.endsWith('Sample Clip.mp4') && existsSync(mp4.out) && (await length(mp4.out)) > 2.5) c.ok('download: MP4, named from the title');
    else c.bad('download: MP4', JSON.stringify(mp4));

    const again = await downloadLink(c.tools, job('b', {}), () => undefined, new AbortController().signal);

    if (again.out?.endsWith('Sample Clip (1).mp4')) c.ok('download: a second copy is renamed');
    else c.bad('download: rename', JSON.stringify(again));

    const mp3 = await downloadLink(c.tools, job('c', { format: 'mp3', audio: 192, nameTemplate: '{channel} - {title}' }), () => undefined, new AbortController().signal);

    if (mp3.out?.endsWith('Sample Channel - Sample Clip.mp3') && (await probeMedia(c.tools, mp3.out)).acodec === 'mp3') c.ok('download: MP3 at 192 kbps');
    else c.bad('download: MP3', JSON.stringify(mp3));

    const part = await downloadLink(c.tools, job('d', { start: '0:01', end: '0:02', nameTemplate: '{title} part' }), () => undefined, new AbortController().signal);
    const partLength = part.out ? await length(part.out) : 0;

    if (partLength > 0.5 && partLength < 1.6) c.ok('download: Start / End downloads only that part');
    else c.bad('download: part', `${JSON.stringify(part)} ${partLength} s`);

    const left = readdirSync(folder).filter((n) => n.startsWith('.cl-'));

    if (!left.length) c.ok('download: leaves no temporary files');
    else c.bad('download: temporary files', left.join(', '));

    try {
      await downloadLink(c.tools, { ...job('e', {}), url: url.replace('clip.mp4', 'gone.mp4') }, () => undefined, new AbortController().signal);
      c.bad('download: missing video', 'no error');
    } catch (e) {
      if (text(e).startsWith('Removed or unavailable')) c.ok('download: a missing video says so');
      else c.bad('download: missing video', text(e));
    }
  } catch (e) {
    c.bad('download', text(e));
  } finally {
    server.close();
  }
}
