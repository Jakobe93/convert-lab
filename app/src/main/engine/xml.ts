// Game files to CodeWalker XML and back, through cwhelper (CodeWalker.Core's own MetaXml and
// XmlMeta, the same code as CodeWalker's Export XML and Import XML).
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { XMLValidator } from 'fast-xml-parser';
import type { GameFile, XmlJob, XmlResult } from '../../shared/types';
import { run, type Tools } from './run';

const TYPES: Record<string, string> = {
  ymap: 'Map placement', ytyp: 'Archetypes', ymt: 'Meta (ymt)', ymf: 'Manifest', ycd: 'Clip dictionary', ynd: 'Path nodes',
  ynv: 'Nav mesh', ybn: 'Collision', ytd: 'Texture dictionary', ydr: 'Drawable', ydd: 'Drawable dictionary', yft: 'Fragment',
  ypt: 'Particles', yld: 'Cloth', yed: 'Expressions', ywr: 'Waypoints', yvr: 'Vehicle recording', awc: 'Audio bank', cut: 'Cutscene',
  pso: 'Meta (pso)', rbf: 'Meta (rbf)',
};

function relType(name: string): string {
  if (/\.dat54\.rel/i.test(name)) return 'Sound data';
  if (/\.dat151\.rel/i.test(name)) return 'Game audio data';
  if (/\.dat\d+\.rel/i.test(name)) return 'Audio data';

  return 'Audio data';
}

/** The type and direction of a dropped file, from its name; a broken XML is caught here. */
export async function describe(path: string): Promise<GameFile> {
  const name = basename(path);
  const lower = name.toLowerCase();
  const base = { id: randomUUID(), path, name };

  if (lower.endsWith('.xml')) {
    const inner = lower.slice(0, -4);
    const ext = inner.split('.').pop() ?? '';
    const type = ext === 'rel' ? relType(inner) : TYPES[ext];

    if (!type || inner.indexOf('.') < 0) return { ...base, type: 'XML', direction: 'none', problem: 'Unknown game type: name it like vinewood.ymap.xml' };

    const check = XMLValidator.validate(await readFile(path, 'utf8'));

    return { ...base, type: `${type} · XML`, direction: 'to-binary', problem: check === true ? undefined : `Bad XML · line ${check.err.line}` };
  }

  const ext = lower.split('.').pop() ?? '';
  const type = ext === 'rel' ? relType(lower) : TYPES[ext];

  if (!type) return { ...base, type: ext.toUpperCase() || 'File', direction: 'none', problem: 'Not a game file CodeWalker reads' };

  return { ...base, type, direction: 'to-xml' };
}

function pickName(dir: string, name: string, exists: XmlJob['exists']): string | null {
  let path = join(dir, name);

  if (!existsSync(path)) return path;
  if (exists === 'skip') return null;
  if (exists === 'replace') return path;

  // "vinewood.ymap.xml" -> "vinewood (1).ymap.xml": the counter goes before the first dot so the type still reads.
  const dot = name.indexOf('.');

  for (let i = 1; existsSync(path); i++) path = join(dir, `${name.slice(0, dot)} (${i})${name.slice(dot)}`);

  return path;
}

export async function convertXml(tools: Tools, job: XmlJob): Promise<XmlResult> {
  const f = job.file;

  if (f.direction === 'none' || f.problem) throw new Error(f.problem ?? 'Cannot convert this file');

  const dir = job.saveTo === 'source' || !job.folder ? dirname(f.path) : job.folder;

  await mkdir(dir, { recursive: true });

  if (f.direction === 'to-binary') {
    const out = pickName(dir, f.name.replace(/\.xml$/i, ''), job.exists);

    if (!out) return { skipped: true };

    await run(tools.cwhelper, ['fromxml', f.path, out]);

    return { out };
  }

  const work = await mkdtemp(join(tmpdir(), 'convertlab-xml-'));

  try {
    const reply = JSON.parse(await run(tools.cwhelper, ['toxml', f.path, work, ...(job.wav ? [] : ['nowav'])])) as { xml: string; folder?: string | null; items?: number };
    const out = pickName(dir, basename(reply.xml), job.exists);

    if (!out) return { skipped: true };

    await cp(reply.xml, out);

    // The .dds / .wav files go in a folder named like the game file, beside the xml, as CodeWalker
    // expects when the xml is turned back.
    if (reply.folder && (await readdir(reply.folder)).length) {
      const side = join(dirname(out), basename(out).replace(/\.[^.]+\.xml$/i, ''));

      await rm(side, { recursive: true, force: true });
      await cp(reply.folder, side, { recursive: true });
    }

    return { out, items: reply.items };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
