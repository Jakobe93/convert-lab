// Addon vehicles: a car's dlc.rpf (or an already unpacked folder) sorted into a FiveM resource:
// models and textures in stream/, the metas in data/, the engine sound in audio/, and the
// fxmanifest with the data_file lines that load them.
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative } from 'node:path';
import type { VehicleBuild, VehiclePack, VehiclePart, VehicleResult } from '../../shared/types';
import { MARKER, claimFolder } from './folders';
import { expand } from './probe';
import { run, type Tools } from './run';

/** The metas a car can have, what each is, and its data_file type. */
const METAS: { name: string; what: string; type: string }[] = [
  { name: 'vehicles.meta', what: 'Vehicle definition', type: 'VEHICLE_METADATA_FILE' },
  { name: 'carvariations.meta', what: 'Colours and extras', type: 'VEHICLE_VARIATION_FILE' },
  { name: 'carcols.meta', what: 'Mod kits, lights', type: 'CARCOLS_FILE' },
  { name: 'handling.meta', what: 'Handling', type: 'HANDLING_FILE' },
  { name: 'vehiclelayouts.meta', what: 'Seats and entry', type: 'VEHICLE_LAYOUTS_FILE' },
];

const STREAM = new Set(['.yft', '.ytd', '.ydr', '.ydd', '.ybn', '.ymap', '.ytyp']);

function what(name: string): string {
  const n = name.toLowerCase();
  const hi = n.includes('_hi.') || n.includes('+hi.');

  if (n.endsWith('.yft')) return hi ? 'Model · high detail' : 'Model';
  if (n.endsWith('.ytd')) return hi ? 'Textures · high detail' : 'Textures';
  if (n.endsWith('.ydr') || n.endsWith('.ydd')) return 'Model part';
  if (n.endsWith('.ybn')) return 'Collision';
  if (n.endsWith('.dat151.rel')) return 'Engine sound';
  if (n.endsWith('.dat54.rel')) return 'Engine sound data';
  if (n.endsWith('.dat10.rel')) return 'Engine sound synth';
  if (n.endsWith('.awc')) return 'Engine sound bank';

  return 'File';
}

function tags(xml: string, tag: string): string[] {
  return [...xml.matchAll(new RegExp(`<${tag}>\\s*([^<\\s]+)\\s*</${tag}>`, 'gi'))].map((m) => m[1] ?? '').filter(Boolean);
}

/** Reads a dlc.rpf (through cwhelper) or a folder, and lists what the resource will hold. */
export async function readPack(tools: Tools, source: string, gta: string | null): Promise<VehiclePack> {
  const isRpf = (await stat(source)).isFile();
  let root = source;

  if (isRpf) {
    root = await mkdtemp(join(tmpdir(), 'convertlab-car-'));

    try {
      await run(tools.cwhelper, ['rpf', source, root, ...(gta ? [gta] : [])]);
    } catch (e) {
      await rm(root, { recursive: true, force: true });
      throw e;
    }
  }

  const files = (await expand([root])).map((f) => relative(root, f).split('\\').join('/'));
  const parts: VehiclePart[] = [];
  const lower = (p: string) => basename(p).toLowerCase();

  for (const f of files) {
    if (STREAM.has(extname(f).toLowerCase())) parts.push({ path: f, name: basename(f), what: what(f), goes: 'stream/', status: 'found' });
  }

  const vehicles = files.find((f) => lower(f) === 'vehicles.meta');
  const vehiclesXml = vehicles ? await readFile(join(root, vehicles), 'utf8').catch(() => '') : '';

  for (const m of METAS) {
    const f = files.find((x) => lower(x) === m.name);

    parts.push({ path: f ?? '', name: m.name, what: m.what, goes: 'data/', status: f ? 'found' : 'missing' });
  }

  // The engine sound counts as linked when a car's audioNameHash names one of the pack's sound files.
  const audioNames = tags(vehiclesXml, 'audioNameHash').map((s) => s.toLowerCase());

  for (const f of files) {
    const n = lower(f);

    if (!n.endsWith('.rel') && !(n.endsWith('.awc') && f.toLowerCase().includes('audio/'))) continue;

    const linked = audioNames.some((a) => n.startsWith(a));

    parts.push({ path: f, name: basename(f), what: what(f), goes: 'audio/', status: linked || n.endsWith('.awc') ? 'found' : 'not-linked' });
  }

  const spawnNames = [...new Set(tags(vehiclesXml, 'modelName'))];
  const base = spawnNames[0] ?? basename(source).replace(/\.rpf$/i, '').replace(/^dlc$/i, basename(dirname(source)));

  return { source, root, parts, spawnNames, suggested: base.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'vehicle' };
}

export function dataFileLines(pack: VehiclePack, audio: boolean): string[] {
  const lines: string[] = [];

  for (const m of METAS) {
    if (pack.parts.some((p) => p.name === m.name && p.status !== 'missing')) lines.push(`data_file '${m.type}' 'data/${m.name}'`);
  }

  if (!audio) return lines;

  for (const p of pack.parts.filter((x) => x.goes === 'audio/')) {
    const n = p.name.toLowerCase();
    // A .dat151.rel is loaded by its name with .dat: FiveM finds the .rel beside it.
    const dat = `audio/${p.name.replace(/\.dat\d+\.rel$/i, '.dat')}`;

    if (n.endsWith('.dat151.rel')) lines.push(`data_file 'AUDIO_GAMEDATA' '${dat}'`);
    else if (n.endsWith('.dat54.rel')) lines.push(`data_file 'AUDIO_SOUNDDATA' '${dat}'`);
    else if (n.endsWith('.dat10.rel')) lines.push(`data_file 'AUDIO_SYNTHDATA' '${dat}'`);
  }

  const banks = new Set(pack.parts.filter((x) => x.name.toLowerCase().endsWith('.awc')).map((x) => `audio/sfx/${basename(dirname(x.path))}`));

  for (const b of banks) lines.push(`data_file 'AUDIO_WAVEPACK' '${b}'`);

  return lines;
}

export async function buildVehicle(tools: Tools, b: VehicleBuild): Promise<VehicleResult> {
  if (!/^[a-zA-Z0-9_-]+$/.test(b.resource)) throw new Error('Resource name: letters, digits, - and _ only');

  const folder = join(b.folder, b.resource);

  await claimFolder(folder, false);

  const work = await mkdtemp(join(tmpdir(), 'convertlab-car-'));

  try {
    const out = join(work, 'out');
    const files: string[] = [];

    for (const p of b.pack.parts) {
      if (p.status === 'missing' || !p.path) continue;
      if (p.goes === 'audio/' && !b.audio) continue;

      // Sound banks keep their folder (audio/sfx/<pack>/), which AUDIO_WAVEPACK names.
      const rel = p.goes === 'audio/' && p.name.toLowerCase().endsWith('.awc')
        ? `audio/sfx/${basename(dirname(p.path))}/${p.name}`
        : `${p.goes}${p.name}`;
      const target = join(out, rel);

      await mkdir(dirname(target), { recursive: true });
      await cp(join(b.pack.root, p.path), target);
      files.push(rel);
    }

    const lines = dataFileLines(b.pack, b.audio);
    const listed = files.filter((f) => !f.startsWith('stream/'));
    const manifest = `${MARKER} (github.com/Jakobe93/convert-lab)
fx_version 'cerulean'
game 'gta5'
lua54 'yes'

-- spawn: ${b.pack.spawnNames.join(', ') || 'see data/vehicles.meta'}

files {
${listed.map((f) => `    '${f}',`).join('\n')}
}

${lines.join('\n')}
`;

    await writeFile(join(out, 'fxmanifest.lua'), manifest);
    await claimFolder(folder, true);
    await cp(out, folder, { recursive: true });

    return { folder, files: ['fxmanifest.lua', ...files], dataFiles: lines };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** The unpacked copy of a dlc.rpf, once the tool is done with it. */
export async function dropPack(pack: VehiclePack): Promise<void> {
  if (pack.root !== pack.source && pack.root.startsWith(tmpdir()) && existsSync(pack.root)) await rm(pack.root, { recursive: true, force: true });
}
