// Engine tests: makes small sample files with the tools themselves, converts each into every
// target the app offers, and checks what comes out. No Electron (PDF printing and reading need
// the window and are not covered here).
//
//   node dist/test/engine.cjs [helpers folder]
//
// With a helpers folder (the CI, on Windows) every tool is the bundled one and every target must
// pass. Without one it uses the tools on PATH (`convert` for ImageMagick 6 on Linux) and a target
// the local tool cannot do is reported and skipped.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { defaultSettings, targetGroups, type Kind } from '../src/shared/formats';
import { estimate } from '../src/shared/estimate';
import type { JobRequest, Output } from '../src/shared/types';
import { convertJob } from '../src/main/engine/convert';
import { planOutput } from '../src/main/engine/outpath';
import { probe, probeMedia } from '../src/main/engine/probe';
import { magick, run, type Tools } from '../src/main/engine/run';
import { buildSound, testLua } from '../src/main/engine/sound';
import { checkBuild, soundName } from '../src/shared/sound';
import { testDownload } from './test-download';
import { testEnhanced } from './test-enhanced';
import { testPdf } from './test-pdf';
import { testTools } from './test-tools';

const helpers = process.argv[2] ? resolve(process.argv[2]) : null;
const exe = process.platform === 'win32' ? '.exe' : '';
const tools: Tools = helpers
  ? {
      ffmpeg: join(helpers, 'ffmpeg', `ffmpeg${exe}`),
      ffprobe: join(helpers, 'ffmpeg', `ffprobe${exe}`),
      magick: [join(helpers, 'magick', `magick${exe}`)],
      pandoc: join(helpers, 'pandoc', `pandoc${exe}`),
      sevenZip: join(helpers, '7zip', `7z${exe}`),
      cwhelper: join(helpers, 'cwhelper', `cwhelper${exe}`),
      texconv: join(helpers, 'texconv', 'texconv.exe'),
      ytdlp: join(helpers, 'yt-dlp', `yt-dlp${exe}`),
    }
  : { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe', magick: ['convert'], pandoc: 'pandoc', sevenZip: '7z', cwhelper: '', texconv: '', ytdlp: 'yt-dlp' };
const strict = helpers !== null;

let failed = 0;
let passed = 0;
const skipped: string[] = [];

function ok(name: string): void {
  passed++;
  console.log(`  ok   ${name}`);
}

/** On GitHub Actions a failure is also an annotation, which the run's API shows without the log. */
const annotate = (kind: 'error' | 'notice', title: string, text: string) => {
  if (process.env.GITHUB_ACTIONS) console.log(`::${kind} title=${title.replace(/[:,]/g, ' ')}::${text.replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);
};

function bad(name: string, why: string): void {
  failed++;
  console.log(`  FAIL ${name}\n       ${why.split('\n').join('\n       ')}`);
  annotate('error', name, why);
}

const output = (folder: string): Output => ({ saveTo: 'folder', folder, nameTemplate: '{name}', exists: 'rename', keepMetadata: false });

/** Targets the local (non-bundled) tools may not have, and the reason. */
function localGap(kind: Kind, target: string, error: string): string | null {
  if (strict) return null;
  if (kind === 'image' && /no encode delegate|delegate library|delegate failed|NoEncodeDelegate|unable to open module/i.test(error)) return `ImageMagick here has no ${target} support`;
  if (/Unknown encoder|Encoder not found/i.test(error)) return `ffmpeg here has no encoder for ${target}`;

  return null;
}

async function fixtures(dir: string): Promise<Record<string, string>> {
  const f = (n: string) => join(dir, n);
  const ff = (args: string[]) => run(tools.ffmpeg, ['-hide_banner', '-nostdin', '-y', '-loglevel', 'error', ...args]);

  await ff(['-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', f('clip.mp4')]);
  await ff(['-f', 'lavfi', '-i', 'sine=frequency=660:duration=2', '-ac', '2', f('tone.wav')]);
  await ff(['-i', f('tone.wav'), '-c:a', 'libmp3lame', '-b:a', '128k', f('tone.mp3')]);
  await ff(['-i', f('clip.mp4'), '-t', '1', '-vf', 'scale=160:-2,fps=10', f('anim.gif')]);
  await magick(tools, ['-size', '320x200', 'gradient:red-blue', f('photo.png')]);
  await magick(tools, ['-size', '64x64', 'xc:none', '-fill', 'lime', '-draw', 'circle 32,32 32,8', f('alpha.png')]);
  await writeFile(f('logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#34c9e8"/></svg>');
  await writeFile(f('notes.md'), '# Notes\n\nSome **bold** text and a list:\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n');
  await run(tools.pandoc, [f('notes.md'), '-o', f('report.docx')]);
  await writeFile(f('items.json'), JSON.stringify([{ name: 'water', label: 'Water', weight: 500 }, { name: 'bread', label: 'Bread', weight: 250 }], null, 2));
  await writeFile(f('items.csv'), 'name,label,weight\nwater,Water,500\nbread,Bread,250\n');
  await writeFile(f('config.toml'), 'title = "server"\n[limits]\nslots = 48\n');
  await writeFile(f('subs.srt'), '1\n00:00:01,000 --> 00:00:02,500\nHello there\n\n2\n00:00:03,000 --> 00:00:04,000\nSecond line\n');
  await mkdir(f('pack'));
  await writeFile(f('pack/a.txt'), 'a');
  await writeFile(f('pack/b.txt'), 'b');
  await run(tools.sevenZip, ['a', '-tzip', f('pack.zip'), join(f('pack'), '*')]);

  const font = resolve(__dirname, '..', '..', 'src', 'renderer', 'nxt-ui', 'fonts', 'rajdhani-500.woff2');

  return {
    video: f('clip.mp4'), audio: f('tone.wav'), audioMp3: f('tone.mp3'), gif: f('anim.gif'), image: f('photo.png'), alpha: f('alpha.png'),
    svg: f('logo.svg'), md: f('notes.md'), docx: f('report.docx'), json: f('items.json'), csv: f('items.csv'), toml: f('config.toml'),
    srt: f('subs.srt'), zip: f('pack.zip'), font,
  };
}

async function checkOutput(kind: Kind, target: string, out: string, source: { duration?: number }): Promise<string | null> {
  const s = statSync(out);

  if (s.isDirectory()) return readdirSync(out).length ? null : 'empty folder';
  if (!s.size) return 'empty file';

  const media = kind === 'video' || kind === 'audio';
  const timed = media && !['thumb', 'gif', 'webp-anim', 'apng'].includes(target);

  if (timed && source.duration) {
    const info = await probeMedia(tools, out);

    if (!info.duration || Math.abs(info.duration - source.duration) > 0.6) return `duration ${info.duration} (source ${source.duration})`;
  }

  if (kind === 'data' && ['json', 'yaml', 'toml', 'xml', 'csv'].includes(target)) {
    const text = await readFile(out, 'utf8');

    if (!/water|server|slots/.test(text)) return `content lost:\n${text.slice(0, 200)}`;
  }

  return null;
}

async function convertAll(name: string, path: string, work: string, only?: string[]): Promise<void> {
  const added = await probe(tools, path);

  if (!added) {
    bad(name, 'not recognised');
    return;
  }

  const out = join(work, `out-${name}`);

  for (const group of targetGroups(added.kind)) {
    for (const target of group.targets) {
      if (only && !only.includes(target.id)) continue;
      // Printing to PDF needs Electron: the self test in the app covers it (src/main/selftest.ts).
      if (added.kind === 'doc' && target.id === 'pdf') continue;

      const label = `${name} → ${target.id}`;
      const job: JobRequest = {
        id: label, path, kind: added.kind, ext: added.ext, info: added.info, target: target.id, settings: defaultSettings(), output: output(out),
      };

      // Keep the slow encoders quick: a tenth of a second is enough to prove the command works.
      if (target.id === 'webm-av1' || target.id === 'mp4-h265') job.settings.video.trimEnd = '1';

      try {
        const done = await convertJob(tools, null, job, () => undefined);

        if ('skipped' in done) {
          bad(label, 'skipped');
          continue;
        }

        const expect = job.settings.video.trimEnd ? { duration: 1 } : added.info;
        const problem = await checkOutput(added.kind, target.id, done.out, expect);

        if (problem) bad(label, problem);
        else ok(label);
      } catch (e) {
        const text = e instanceof Error ? e.message : String(e);
        const gap = localGap(added.kind, target.id, text);

        if (gap) skipped.push(`${label}: ${gap}`);
        else bad(label, text);
      }
    }
  }
}

async function testPlan(work: string): Promise<void> {
  const src = join(work, 'plan.png');

  await writeFile(src, 'x');

  const same = await planOutput(src, 'png', 'png', { ...output(work), saveTo: 'source' });

  if (same?.path === join(work, 'plan (1).png')) ok('plan: never writes over the source');
  else bad('plan: never writes over the source', String(same?.path));

  await writeFile(join(work, 'plan.jpg'), 'x');

  const skip = await planOutput(src, 'jpg', 'jpg', { ...output(work), exists: 'skip' });

  if (skip === null) ok('plan: skip when it exists');
  else bad('plan: skip when it exists', String(skip.path));

  const named = await planOutput(src, 'jpg', 'jpg', { ...output(work), nameTemplate: '{name}_small' });

  if (named?.path === join(work, 'plan_small.jpg')) ok('plan: name template');
  else bad('plan: name template', String(named?.path));
}

function testEstimate(): void {
  const s = defaultSettings();
  const info = { duration: 134, width: 3840, height: 2160, fps: 60, acodec: 'aac' };
  const mb = (estimate('video', 'mp4-h264', info, { ...s.video, size: '1080', fps: '30' }, s.audio) ?? 0) / 1e6;

  // The mockup's 2:14 4K clip to 1080p30 at CRF 23 said ~118 MB.
  if (mb > 60 && mb < 200) ok(`estimate: 4K to 1080p30 is ${Math.round(mb)} MB`);
  else bad('estimate: 4K to 1080p30', `${mb} MB`);

  const mp3 = (estimate('audio', 'mp3', { duration: 60 }, s.video, { ...s.audio, bitrate: '128' }) ?? 0) / 1e6;

  if (Math.abs(mp3 - 0.96) < 0.01) ok('estimate: a minute of 128k mp3 is 0.96 MB');
  else bad('estimate: mp3', `${mp3} MB`);
}

async function testSound(work: string, f: Record<string, string>): Promise<void> {
  if (soundName('Keypad Press (1).mp3') === 'keypad_press_1') ok('sound: names from files');
  else bad('sound: names from files', soundName('Keypad Press (1).mp3'));

  const build = {
    resource: 'nxt-sounds-test', bank: 'nxt_test', soundset: 'nxt_test_set', sampleRate: 32000 as const, testCommand: true, folder: join(work, 'resources'),
    sounds: [
      { id: '1', path: f.audio ?? '', name: 'tone', duration: 2, channels: 2, volume: 200 },
      { id: '2', path: f.audioMp3 ?? '', name: 'tone_loud', duration: 2, channels: 2, volume: 250 },
    ],
  };

  if (checkBuild({ ...build, sounds: [build.sounds[0]!, build.sounds[0]!] })?.includes('Two sounds')) ok('sound: duplicate names refused');
  else bad('sound: duplicate names refused', 'accepted');

  const lua = join(work, 'test.lua');

  await writeFile(lua, testLua(build));

  try {
    execFileSync(process.platform === 'win32' ? 'luac' : 'luac5.4', ['-p', lua], { stdio: 'pipe' });
    ok('sound: test.lua parses (luac -p)');
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: Buffer };

    if (err.code === 'ENOENT') skipped.push('sound: luac not installed here');
    else bad('sound: test.lua parses', err.stderr?.toString() ?? String(e));
  }

  if (!tools.cwhelper || !existsSync(tools.cwhelper)) {
    if (strict) bad('sound: build', 'no cwhelper in the helpers');
    else skipped.push('sound: build needs cwhelper (.NET), built on Windows CI');

    return;
  }

  try {
    const result = await buildSound(tools, build, () => undefined);
    const awc = join(result.folder, 'audiodirectory', 'nxt_test.awc');
    const report = JSON.parse(await run(tools.cwhelper, ['inspect', awc, 'tone,tone_loud'])) as { streams?: { name: string; samples: number; bytes: number }[] };
    const names = (report.streams ?? []).map((s) => s.name).sort();

    if (names.join(',') === 'tone,tone_loud' && report.streams?.every((s) => s.bytes > 0)) ok(`sound: .awc reads back with ${names.length} sounds`);
    else bad('sound: .awc reads back', JSON.stringify(report));

    const rel = JSON.parse(await run(tools.cwhelper, ['inspect', join(result.folder, 'data', 'nxt_test.dat54.rel'), 'nxt_test_set,tone_sp,tone_loud_sp'])) as { items?: string[] };

    if ((rel.items ?? []).includes('nxt_test_set')) ok('sound: .dat54.rel reads back with the soundset');
    else bad('sound: .dat54.rel reads back', JSON.stringify(rel));

    // A second build replaces the folder; a folder the tool did not make is refused.
    await buildSound(tools, build, () => undefined);
    ok('sound: rebuild replaces its own folder');

    await mkdir(join(build.folder, 'someone-elses'), { recursive: true });
    await writeFile(join(build.folder, 'someone-elses', 'fxmanifest.lua'), "fx_version 'cerulean'");

    try {
      await buildSound(tools, { ...build, resource: 'someone-elses' }, () => undefined);
      bad('sound: refuses a folder it did not make', 'built over it');
    } catch {
      ok('sound: refuses a folder it did not make');
    }
  } catch (e) {
    bad('sound: build', e instanceof Error ? e.message : String(e));
  }
}

async function main(): Promise<void> {
  const work = await mkdtemp(join(tmpdir(), 'convertlab-test-'));

  console.log(`engine tests in ${work} (${strict ? 'bundled tools, strict' : 'tools on PATH'})`);

  try {
    await mkdir(join(work, 'in'));

    const f = await fixtures(join(work, 'in'));

    await testPlan(work);
    testEstimate();
    await convertAll('video', f.video!, work);
    await convertAll('audio', f.audio!, work);
    await convertAll('mp3', f.audioMp3!, work, ['wav', 'ogg']);
    await convertAll('image', f.image!, work);
    await convertAll('alpha', f.alpha!, work, ['jpg', 'webp', 'ico']);
    await convertAll('gif', f.gif!, work, ['png', 'webp']);
    await convertAll('svg', f.svg!, work, ['png']);
    await convertAll('md', f.md!, work);
    await convertAll('docx', f.docx!, work, ['md', 'html', 'txt', 'odt']);
    await convertAll('json', f.json!, work);
    await convertAll('csv', f.csv!, work);
    await convertAll('toml', f.toml!, work, ['json', 'yaml']);
    await convertAll('srt', f.srt!, work);
    await convertAll('zip', f.zip!, work);
    await convertAll('font', f.font!, work);
    await testSound(work, f);

    const ctx = { tools, strict, work, f, ok, bad, skip: (why: string) => skipped.push(why) };

    await testTools(ctx);
    await testDownload(ctx);
    await testPdf(ctx);
    await testEnhanced(ctx);
  } finally {
    await rm(work, { recursive: true, force: true });
  }

  for (const s of skipped) console.log(`  skip ${s}`);
  console.log(`\n${passed} passed, ${failed} failed, ${skipped.length} skipped`);
  annotate('notice', 'engine tests', `${passed} passed, ${failed} failed, ${skipped.length} skipped${skipped.length ? `\n${skipped.join('\n')}` : ''}`);

  process.exit(failed ? 1 : 0);
}

void main();
