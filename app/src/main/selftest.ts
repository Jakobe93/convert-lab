// The parts of the engine that need Electron (PDF printing and reading), run without a window:
//   CONVERTLAB_SELFTEST=<empty folder> electron .
// Prints one line per check and exits 0 when all pass. The CI runs it on Windows.
import { app } from 'electron';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defaultSettings, type Kind } from '../shared/formats';
import type { JobRequest } from '../shared/types';
import { convertJob } from './engine/convert';
import type { Tools } from './engine/run';
import { pdfHooks } from './pdf';

export async function selfTest(tools: Tools, folder: string): Promise<void> {
  let failed = 0;
  const check = (name: string, ok: boolean, why = '') => {
    if (!ok) failed++;
    console.log(`${ok ? '  ok  ' : '  FAIL'} ${name}${ok ? '' : `: ${why}`}`);
    // An annotation on GitHub Actions, readable from the run's API without the log.
    if (!ok && process.env.GITHUB_ACTIONS) console.log(`::error title=self test::${name}: ${why.replace(/\r?\n/g, '%0A')}`);
  };
  const job = (path: string, kind: Kind, ext: string, target: string): JobRequest => ({
    id: target, path, kind, ext, info: {}, target, settings: defaultSettings(),
    output: { saveTo: 'folder', folder: join(folder, 'out'), nameTemplate: '{name}', exists: 'rename', keepMetadata: false },
  });

  try {
    const md = join(folder, 'notes.md');

    await writeFile(md, '# Self test\n\nA page with **bold** text, a list and a table.\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n');

    const pdf = await convertJob(tools, pdfHooks, job(md, 'doc', 'md', 'pdf'), () => undefined);
    const pdfPath = 'out' in pdf ? pdf.out : '';
    const head = pdfPath ? (await readFile(pdfPath)).subarray(0, 5).toString('latin1') : '';

    check('markdown to PDF (pandoc + printToPDF)', head === '%PDF-', `starts with ${JSON.stringify(head)}`);

    if (pdfPath) {
      const pages = await convertJob(tools, pdfHooks, job(pdfPath, 'pdf', 'pdf', 'pages-png'), () => undefined);
      const dir = 'out' in pages ? pages.out : '';
      const files = dir && existsSync(dir) ? readdirSync(dir) : [];

      check('PDF to PNG pages (pdf.js)', files.length >= 1 && files.every((f) => statSync(join(dir, f)).size > 1000), files.join(', ') || 'no pages');

      const text = await convertJob(tools, pdfHooks, job(pdfPath, 'pdf', 'pdf', 'txt'), () => undefined);
      const words = 'out' in text ? await readFile(text.out, 'utf8') : '';

      check('PDF to text (pdf.js)', words.includes('Self test') && words.includes('bold'), JSON.stringify(words.slice(0, 120)));
    }

    // YouTube makes yt-dlp run JavaScript, and the app's own exe does that as Node
    if (existsSync(tools.ytdlp)) {
      const said = spawnSync(tools.ytdlp, ['-v', '--ignore-config', '--js-runtimes', `node:${process.execPath}`], {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8', windowsHide: true,
      });
      const line = said.stderr.split(/\r?\n/).find((l) => l.includes('JS runtimes')) ?? said.stderr.slice(0, 300);

      check('yt-dlp runs JavaScript with the app as Node', /JS runtimes: .*node-\d+/.test(line), line);
    }
  } catch (e) {
    check('self test', false, e instanceof Error ? e.stack ?? e.message : String(e));
  }

  console.log(failed ? `${failed} failed` : 'all passed');
  app.exit(failed ? 1 : 0);
}
