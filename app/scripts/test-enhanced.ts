// Legacy to Enhanced: finds resources and their escrowed files, and runs a stand-in for
// AlchemistCli.exe (a node script that copies its input and prints progress). The real Alchemist
// is not bundled, so it is not run here.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { EnhancedJob } from '../src/shared/types';
import { convertEnhanced, reportPath, scanResources } from '../src/main/engine/enhanced';
import type { Ctx } from './test-tools';

const PLAIN = Buffer.concat([Buffer.from('RSC7'), Buffer.alloc(60)]);
const LOCKED = Buffer.from('this is not a plain resource file');

async function put(path: string, data: string | Buffer): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

const FAKE = `
const { cpSync, readdirSync } = require('node:fs');
const [input, output] = process.argv.slice(2);
if (process.argv.includes('--ask')) {
  process.stdout.write('Do you accept the Terms of Service? [y/n] ');
  process.stdin.on('data', () => process.exit(0));
  process.stdin.on('end', () => { console.error('No answer to the terms of service'); process.exit(2); });
} else {
  const files = readdirSync(input, { recursive: true });
  files.forEach((f, i) => console.log('[' + (i + 1) + '/' + files.length + '] ' + f));
  cpSync(input, output, { recursive: true });
  console.log('Done: ' + files.length + ' files');
}
`;

export async function testEnhanced(c: Ctx): Promise<void> {
  try {
    const root = join(c.work, 'enhanced', 'resources');
    const plain = join(root, '[maps]', 'sample-props');
    const paid = join(root, 'paid-pack');

    await put(join(plain, 'fxmanifest.lua'), "fx_version 'cerulean'\ngame 'gta5'\n");
    await put(join(plain, 'stream', 'prop_a.ydr'), PLAIN);
    await put(join(plain, 'stream', 'textures', 'prop_a.ytd'), PLAIN);
    await put(join(plain, 'stream', 'notes.txt'), 'not an asset');
    await put(join(plain, 'stream_enhanced', 'old.ydr'), PLAIN);
    await put(join(paid, '__resource.lua'), '');
    await put(join(paid, 'stream', 'locked.yft'), LOCKED);
    await put(join(paid, 'stream', 'open.ytd'), PLAIN);
    await put(join(root, 'scripts-only', 'fxmanifest.lua'), '');
    await put(join(root, 'scripts-only', 'client.lua'), 'print(1)');
    await put(join(root, 'node_modules', 'x', 'fxmanifest.lua'), '');
    await put(join(root, 'node_modules', 'x', 'stream', 'x.ydr'), PLAIN);

    const found = (await scanResources([root])).sort((a, b) => a.name.localeCompare(b.name));
    const shape = found.map((r) => `${r.name}:${r.counts.ydr}/${r.counts.ytd}/${r.counts.yft}:${r.escrowed}:${r.enhanced}`).join(' ');

    if (shape === 'paid-pack:0/1/1:1:false sample-props:1/1/0:0:true') c.ok('enhanced: finds resources, counts assets, spots escrowed files');
    else c.bad('enhanced: scan', shape);

    const single = await scanResources([plain]);

    if (single.length === 1 && single[0]?.path === plain) c.ok('enhanced: a single resource dropped');
    else c.bad('enhanced: a single resource', JSON.stringify(single));

    const script = join(c.work, 'enhanced', 'fake-alchemist.cjs');

    await writeFile(script, FAKE);

    const folder = join(c.work, 'enhanced', 'out');
    const job: EnhancedJob = { id: 'e1', path: plain, name: 'sample-props', mode: 'convert', writeTo: 'beside', relaxed: true, folder };
    const steps: number[] = [];
    const done = await convertEnhanced([process.execPath, script], job, (f) => steps.push(f), new AbortController().signal);
    const into = join(plain, 'stream_enhanced');

    if (done.out === into && done.items === 2 && existsSync(join(into, 'textures', 'prop_a.ytd')) && !existsSync(join(into, 'old.ydr')) && !existsSync(`${into}.converting`)) {
      c.ok('enhanced: stream/ to stream_enhanced/, the old one replaced');
    } else c.bad('enhanced: beside', JSON.stringify(done));

    if (steps.length >= 2 && done.report.startsWith('2 converted') && (await readFile(reportPath(job), 'utf8')).includes('Done: 4 files')) {
      c.ok('enhanced: progress, report and report file');
    } else c.bad('enhanced: report', `${steps.join(',')} ${done.report}`);

    const copy = await convertEnhanced([process.execPath, script], { ...job, id: 'e2', writeTo: 'folder' }, () => undefined, new AbortController().signal);

    if (copy.out === join(folder, 'sample-props') && existsSync(join(copy.out, 'fxmanifest.lua')) && existsSync(join(copy.out, 'stream', 'prop_a.ydr'))) {
      c.ok('enhanced: a converted copy in a new folder');
    } else c.bad('enhanced: new folder', JSON.stringify(copy));

    try {
      await convertEnhanced([process.execPath, script, '--ask'], { ...job, id: 'e3' }, () => undefined, new AbortController().signal);
      c.bad('enhanced: terms prompt', 'no error');
    } catch (e) {
      if (String(e).includes('open AlchemistCli.exe once yourself') && existsSync(into)) c.ok('enhanced: a terms prompt says what to do, the last output kept');
      else c.bad('enhanced: terms prompt', String(e));
    }
  } catch (e) {
    c.bad('enhanced', e instanceof Error ? e.message : String(e));
  }
}
