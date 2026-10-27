// Tests for the FiveM tools and History, run by test-engine.ts with the same tools and fixtures.
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defaultImage, defaultSound, defaultVideo } from '../src/shared/nui';
import type { FontPlan, NuiJob } from '../src/shared/types';
import { History } from '../src/main/engine/history';
import { buildIcons, thumbnail } from '../src/main/engine/icons';
import { probeMedia } from '../src/main/engine/probe';
import { buildFonts, fontInfo, planFonts } from '../src/main/engine/fonts';
import { convertNui } from '../src/main/engine/nui';
import { magick, run, type Tools } from '../src/main/engine/run';
import { buildVehicle, readPack } from '../src/main/engine/vehicle';
import { convertXml, describe } from '../src/main/engine/xml';
import { buildYtd, exportYtd, imageInfo } from '../src/main/engine/ytd';
import { fitSize } from '../src/shared/ytd';

export type Ctx = {
  tools: Tools;
  strict: boolean;
  work: string;
  f: Record<string, string>;
  ok: (name: string) => void;
  bad: (name: string, why: string) => void;
  skip: (why: string) => void;
};

const text = (e: unknown) => (e instanceof Error ? e.message : String(e));
const hasCw = (c: Ctx) => Boolean(c.tools.cwhelper) && existsSync(c.tools.cwhelper);

async function testIcons(c: Ctx): Promise<void> {
  const folder = join(c.work, 'icons');

  try {
    const thumb = await thumbnail(c.tools, c.f.alpha ?? '');

    if (thumb.startsWith('data:image/png;base64,') && thumb.length > 200) c.ok('icons: thumbnail');
    else c.bad('icons: thumbnail', thumb.slice(0, 60));

    const r = await buildIcons(c.tools, {
      folder, size: 128, format: 'png', trim: true, padding: 0.06, background: 'transparent',
      icons: [{ path: c.f.alpha ?? '', name: 'water_bottle' }, { path: c.f.image ?? '', name: 'burger' }],
    }, () => undefined);
    const dims = await magick(c.tools, [join(folder, 'water_bottle.png'), '-format', '%w %h', 'info:']);

    if (r.files.length === 2 && dims.trim() === '128 128') c.ok('icons: square 128 px PNGs named by item');
    else c.bad('icons: build', `${r.files.length} files, ${dims}`);

    await buildIcons(c.tools, { folder, size: 64, format: 'webp', trim: false, padding: 0, background: 'white', icons: [{ path: c.f.image ?? '', name: 'burger' }] }, () => undefined);

    if (existsSync(join(folder, 'burger.webp'))) c.ok('icons: WEBP on white');
    else c.bad('icons: WEBP', 'no file');
  } catch (e) {
    c.bad('icons', text(e));
  }
}

async function testNui(c: Ctx): Promise<void> {
  const folder = join(c.work, 'nui');
  const job = (path: string, preset: NuiJob['preset'], info: NuiJob['info']): NuiJob => ({
    id: preset, path, info, preset, video: { ...defaultVideo(), size: 720, targetMB: 1 }, sound: defaultSound(info.duration), image: defaultImage(), folder,
  });

  try {
    const info = await probeMedia(c.tools, c.f.video ?? '');
    const v = await convertNui(c.tools, job(c.f.video ?? '', 'video', info), () => undefined);
    const out = await probeMedia(c.tools, v.out);

    // The 3 s clip, looped: 0.5 s shorter, VP9, no audio, near the 1 MB target.
    if (out.vcodec === 'vp9' && !out.acodec && Math.abs((out.duration ?? 0) - 2.5) < 0.3 && v.bytes < 1.2 * 1024 * 1024) c.ok(`nui: loading screen video (${Math.round(v.bytes / 1024)} KB of 1 MB, looped)`);
    else c.bad('nui: loading screen video', JSON.stringify({ ...out, bytes: v.bytes }));

    const quality = await convertNui(c.tools, { ...job(c.f.video ?? '', 'video', info), video: { ...defaultVideo(), mode: 'quality', loop: false, audio: true } }, () => undefined);
    const q = await probeMedia(c.tools, quality.out);

    if (q.vcodec === 'vp9' && q.acodec === 'opus') c.ok('nui: video by quality, with audio');
    else c.bad('nui: video by quality', JSON.stringify(q));

    const s = await convertNui(c.tools, job(c.f.audio ?? '', 'sound', await probeMedia(c.tools, c.f.audio ?? '')), () => undefined);
    const si = await probeMedia(c.tools, s.out);

    if (si.acodec === 'vorbis' && si.channels === 1) c.ok('nui: UI sound, mono OGG');
    else c.bad('nui: UI sound', JSON.stringify(si));

    const i = await convertNui(c.tools, job(c.f.image ?? '', 'image', {}), () => undefined);

    if (i.out.endsWith('.webp') && i.bytes > 0) c.ok('nui: UI image, WEBP');
    else c.bad('nui: UI image', i.out);
  } catch (e) {
    c.bad('nui', text(e));
  }
}

async function testFonts(c: Ctx): Promise<void> {
  try {
    const info = await fontInfo(c.f.font ?? '');

    if (info.family === 'Rajdhani' && info.weight === 500 && info.glyphs > 100) c.ok(`fonts: reads Rajdhani 500, ${info.glyphs} glyphs`);
    else c.bad('fonts: info', JSON.stringify(info));

    const folder = join(c.work, 'fonts');

    await writeFile(join(c.work, 'in', 'OFL.txt'), 'SIL Open Font License');

    const plan: FontPlan = { fonts: [{ ...info, path: c.f.font ?? '' }], format: 'woff2', subset: 'latin-basic', text: '', nameTemplate: '{family}-{weight}', licence: true, css: true, folder };
    const [planned] = await planFonts(plan);

    if (planned && planned.glyphs < info.glyphs && planned.file === 'rajdhani-500.woff2') c.ok(`fonts: plan, ${info.glyphs} to ${planned.glyphs} glyphs`);
    else c.bad('fonts: plan', JSON.stringify(planned));

    // The kit's Rajdhani is already a subset beside no licence; copy it next to one to test the copy.
    const src = join(c.work, 'in', 'Rajdhani-Medium.woff2');

    await writeFile(src, await readFile(c.f.font ?? ''));

    const r = await buildFonts({ ...plan, fonts: [{ ...info, path: src }] });
    const names = readdirSync(folder).sort().join(',');

    if (names === 'Rajdhani-LICENSE.txt,fonts.css,rajdhani-500.woff2' && r.css.includes("font-weight: 500")) c.ok('fonts: woff2, licence and @font-face CSS');
    else c.bad('fonts: build', names);
  } catch (e) {
    c.bad('fonts', text(e));
  }
}

async function testHistory(c: Ctx): Promise<void> {
  const h = new History(join(c.work, 'history.jsonl'));
  const a = await h.add({ name: 'a.mov', source: 'a.mov', kind: 'video', from: 'MOV', to: 'MP4 · H.264', state: 'done', before: 10, after: 5, ms: 1 });

  await h.add({ name: 'b.png', source: 'b.png', kind: 'image', from: 'PNG', to: 'WEBP · 85', state: 'failed', before: 3, ms: 1 });
  // An old line is dropped when the list is read.
  await writeFile(join(c.work, 'history.jsonl'), JSON.stringify({ ...a, id: 'old', when: '2020-01-01T00:00:00Z' }) + '\n' + (await readFile(join(c.work, 'history.jsonl'), 'utf8')));

  const list = await h.list();

  if (list.length === 2 && list[0]?.name === 'b.png') c.ok('history: newest first, old entries dropped');
  else c.bad('history: list', JSON.stringify(list.map((e) => e.name)));

  await h.remove(a.id);

  if ((await h.list()).map((e) => e.name).join() === 'b.png') c.ok('history: remove');
  else c.bad('history: remove', 'still there');
}

async function testYtd(c: Ctx): Promise<void> {
  if (fitSize(1000, 260, true).width === 1024 && fitSize(1920, 1080, true).height === 1024 && fitSize(30, 30, false).width === 32) c.ok('ytd: power of two and block sizes');
  else c.bad('ytd: sizes', JSON.stringify([fitSize(1000, 260, true), fitSize(1920, 1080, true)]));

  const alpha = await imageInfo(c.tools, c.f.alpha ?? '');
  const solid = await imageInfo(c.tools, c.f.image ?? '');

  if (alpha.alpha && !solid.alpha && solid.width === 320) c.ok('ytd: reads size and transparency');
  else c.bad('ytd: image info', JSON.stringify([alpha, solid]));

  if (!hasCw(c)) {
    c.skip('ytd: build needs cwhelper (.NET), built on Windows CI');
    return;
  }

  try {
    const folder = join(c.work, 'ytd');
    const textures = [
      { path: c.f.image ?? '', name: 'photo', compression: 'dxt1' as const },
      { path: c.f.alpha ?? '', name: 'badge', compression: 'dxt5' as const },
      ...(c.tools.texconv ? [{ path: c.f.image ?? '', name: 'banner', compression: 'bc7' as const }] : []),
    ];
    const r = await buildYtd(c.tools, { name: 'nxt_test_textures', folder, textures, mipmaps: true, pow2: true }, () => undefined);

    if (r.bytes > 1000) c.ok(`ytd: built with ${textures.length} textures (${textures.map((t) => t.compression).join(', ')})`);
    else c.bad('ytd: build', JSON.stringify(r));

    const back = await exportYtd(c.tools, r.file, folder);
    const names = back.files.map((f) => f.split(/[\\/]/).pop()).sort().join(',');
    const want = textures.map((t) => `${t.name}.png`).sort().join(',');

    if (names === want) c.ok('ytd: exports back to PNG');
    else c.bad('ytd: export', `${names} (wanted ${want})`);
  } catch (e) {
    c.bad('ytd', text(e));
  }
}

async function testXml(c: Ctx): Promise<void> {
  await writeFile(join(c.work, 'broken.ytyp.xml'), '<CMapTypes>\n<archetypes>\n</CMapTypes>\n');

  const broken = await describe(join(c.work, 'broken.ytyp.xml'));
  const ymap = await describe(join(c.work, 'shop.ymap'));

  if (broken.problem?.startsWith('Bad XML · line') && broken.direction === 'to-binary' && ymap.direction === 'to-xml' && ymap.type === 'Map placement') c.ok(`xml: types and directions, "${broken.problem}"`);
  else c.bad('xml: describe', JSON.stringify([broken, ymap]));

  const bank = join(c.work, 'resources', 'nxt-sounds-test', 'audiodirectory', 'nxt_test.awc');
  const rel = join(c.work, 'resources', 'nxt-sounds-test', 'data', 'nxt_test.dat54.rel');

  if (!hasCw(c) || !existsSync(bank)) {
    c.skip('xml: round trips need cwhelper and the sound test\'s files (Windows CI)');
    return;
  }

  try {
    const folder = join(c.work, 'xml');
    const job = async (path: string, wav = true) => convertXml(c.tools, { file: await describe(path), saveTo: 'folder', folder, exists: 'rename', wav });
    const a = await job(bank);
    const r = await job(rel);

    // The bank keeps name hashes, so CodeWalker names each WAV by the hash unless it knows the name.
    const wavs = existsSync(join(folder, 'nxt_test')) ? readdirSync(join(folder, 'nxt_test')).filter((n) => n.endsWith('.wav')) : [];

    if ('out' in a && wavs.length === 2 && 'out' in r) c.ok('xml: .awc and .dat54.rel to XML, with the WAV files');
    else c.bad('xml: to XML', JSON.stringify([a, r, wavs]));

    if ('out' in a && 'out' in r) {
      const a2 = await job(a.out);
      const r2 = await job(r.out);
      const report = 'out' in a2 ? JSON.parse(await run(c.tools.cwhelper, ['inspect', a2.out, 'tone,tone_loud'])) as { streams?: { name: string }[] } : {};

      if ((report.streams ?? []).length === 2 && 'out' in r2) c.ok('xml: and back to binary, both sounds still in the bank');
      else c.bad('xml: back to binary', JSON.stringify([a2, r2, report]));
    }
  } catch (e) {
    c.bad('xml', text(e));
  }
}

/** A dlc.rpf shaped like a real addon car's: metas in common/data, the model in x64/vehicles.rpf. */
async function carFolder(c: Ctx): Promise<string> {
  const root = join(c.work, 'car');

  await mkdir(join(root, 'common', 'data'), { recursive: true });
  await mkdir(join(root, 'x64', 'vehicles.rpf'), { recursive: true });
  await writeFile(join(root, 'content.xml'), '<CDataFileMgr__ContentsOfDataFileXml />');
  await writeFile(join(root, 'common', 'data', 'vehicles.meta'), '<CVehicleModelInfo__InitDataList><InitDatas><Item><modelName>nxtsultan</modelName><audioNameHash>sultan</audioNameHash></Item></InitDatas></CVehicleModelInfo__InitDataList>');
  await writeFile(join(root, 'common', 'data', 'handling.meta'), '<CHandlingDataMgr />');
  await writeFile(join(root, 'common', 'data', 'carvariations.meta'), '<CVehicleModelInfoVariation />');
  await writeFile(join(root, 'x64', 'vehicles.rpf', 'nxtsultan.yft'), 'model');
  await writeFile(join(root, 'x64', 'vehicles.rpf', 'nxtsultan.ytd'), 'textures');

  return root;
}

async function testVehicle(c: Ctx): Promise<void> {
  try {
    const folder = await carFolder(c);
    const pack = await readPack(c.tools, folder, null);
    const status = (n: string) => pack.parts.find((p) => p.name === n)?.status;

    if (pack.spawnNames.join() === 'nxtsultan' && status('nxtsultan.yft') === 'found' && status('carcols.meta') === 'missing') c.ok('vehicle: reads a car folder');
    else c.bad('vehicle: read', JSON.stringify(pack));

    const r = await buildVehicle(c.tools, { pack, resource: 'nxt-sultan', folder: join(c.work, 'resources'), audio: true });
    const fx = await readFile(join(r.folder, 'fxmanifest.lua'), 'utf8');

    if (existsSync(join(r.folder, 'stream', 'nxtsultan.yft')) && fx.includes("data_file 'HANDLING_FILE' 'data/handling.meta'") && !fx.includes('CARCOLS')) c.ok('vehicle: resource with stream/, data/ and data_file lines');
    else c.bad('vehicle: build', fx);

    if (!hasCw(c)) {
      c.skip('vehicle: dlc.rpf needs cwhelper (.NET), built on Windows CI');
      return;
    }

    const rpf = join(c.work, 'dlc.rpf');

    await run(c.tools.cwhelper, ['mkrpf', folder, rpf]);

    const fromRpf = await readPack(c.tools, rpf, null);

    if (fromRpf.spawnNames.join() === 'nxtsultan' && fromRpf.parts.some((p) => p.name === 'nxtsultan.yft' && p.path.includes('vehicles.rpf'))) c.ok('vehicle: unpacks a dlc.rpf with an RPF inside');
    else c.bad('vehicle: dlc.rpf', JSON.stringify(fromRpf.parts));
  } catch (e) {
    c.bad('vehicle', text(e));
  }
}

export async function testTools(c: Ctx): Promise<void> {
  await testHistory(c);
  await testIcons(c);
  await testNui(c);
  await testFonts(c);
  await testYtd(c);
  await testXml(c);
  await testVehicle(c);
}
