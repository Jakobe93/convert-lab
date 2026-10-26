// Documents with pandoc. PDF output goes through a self-contained HTML page that the app prints
// with its own Chromium (hooks.htmlToPdf), so no LaTeX or Office install is needed.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import type { DocSettings } from '../../shared/formats';
import { stem } from './outpath';
import { run, type Tools } from './run';

export type Hooks = {
  htmlToPdf(html: string, out: string, page: DocSettings['page']): Promise<void>;
  /** Writes one image per page into outDir and returns how many */
  pdfPages(pdf: string, outDir: string, format: 'png' | 'jpg', dpi: number, onProgress: (f: number) => void): Promise<number>;
  pdfText(pdf: string): Promise<string>;
};

const READER: Record<string, string> = {
  docx: 'docx', odt: 'odt', rtf: 'rtf', md: 'markdown', markdown: 'markdown', html: 'html', htm: 'html', txt: 'markdown', epub: 'epub',
};

const WRITER: Record<string, string> = {
  docx: 'docx', odt: 'odt', rtf: 'rtf', epub: 'epub3', md: 'gfm', html: 'html5', txt: 'plain',
};

/** The page style for HTML and PDF output: readable type, print margins, images that fit. */
const PAGE_CSS = `
html { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11pt; line-height: 1.45; color: #111; }
body { max-width: 46rem; margin: 2rem auto; padding: 0 1rem; }
img, svg, video { max-width: 100%; height: auto; }
table { border-collapse: collapse; } td, th { border: 1px solid #bbb; padding: .25rem .5rem; }
pre, code { font-family: Consolas, monospace; font-size: .92em; }
pre { white-space: pre-wrap; background: #f4f4f4; padding: .5rem; }
@media print { body { max-width: none; margin: 0; padding: 0; } }
`;

async function pandoc(tools: Tools, args: string[], signal?: AbortSignal, cwd?: string): Promise<void> {
  await run(tools.pandoc, args, { signal, cwd });
}

export async function convertDoc(
  tools: Tools,
  hooks: Hooks | null,
  path: string,
  ext: string,
  target: string,
  out: string,
  /** Where the file ends up (out is a temp name beside it); Markdown's pictures go next to it */
  final: string,
  s: DocSettings,
  signal?: AbortSignal,
): Promise<void> {
  const from = READER[ext];

  if (!from) throw new Error(`pandoc cannot read .${ext}`);

  // pagetitle names the HTML page without printing a title heading on it; an ePub needs a real
  // title (readers show it), so it gets the file name.
  const pageTitle = ['--metadata', `pagetitle=${stem(path)}`];
  const title = ['--metadata', `title=${stem(path)}`];

  if (target === 'pdf') {
    if (!hooks) throw new Error('PDF output needs the app window (not available here)');

    // A page that is already HTML prints as it is, with its own styles and pictures.
    if (from === 'html') {
      await hooks.htmlToPdf(path, out, s.page);
      return;
    }

    const work = await mkdtemp(join(tmpdir(), 'convertlab-'));

    try {
      const css = join(work, 'page.css');
      const html = join(work, 'page.html');

      await writeFile(css, PAGE_CSS);
      await pandoc(tools, [path, '-f', from, '-t', 'html5', '--standalone', '--embed-resources', '--css', css, ...pageTitle, '-o', html], signal);
      await hooks.htmlToPdf(html, out, s.page);
    } finally {
      await rm(work, { recursive: true, force: true });
    }

    return;
  }

  const to = WRITER[target];

  if (!to) throw new Error(`pandoc cannot write ${target}`);

  const args = [path, '-f', from, '-t', to, '-o', out];

  if (to === 'html5') {
    const work = await mkdtemp(join(tmpdir(), 'convertlab-'));

    try {
      const css = join(work, 'page.css');

      await writeFile(css, PAGE_CSS);
      await pandoc(tools, [...args, '--standalone', '--embed-resources', '--css', css, ...pageTitle], signal);
    } finally {
      await rm(work, { recursive: true, force: true });
    }

    return;
  }

  if (to === 'rtf') args.push('--standalone', ...pageTitle);
  if (to === 'epub3') args.push('--standalone', ...title);
  if (to === 'plain') args.push('--wrap=none');

  // Markdown keeps the pictures of a Word or ePub file in "<name>_media" beside it, linked by a
  // relative path (pandoc writes the path as given, so it runs in the output folder).
  if (to === 'gfm' && (from === 'docx' || from === 'odt' || from === 'epub')) {
    args.push('--extract-media', `${basename(final).replace(/\.md$/i, '')}_media`);
    await pandoc(tools, args, signal, dirname(final));
    return;
  }

  await pandoc(tools, args, signal);
}

export async function convertPdf(
  hooks: Hooks | null,
  path: string,
  target: string,
  out: string,
  s: DocSettings,
  onProgress: (f: number) => void,
): Promise<void> {
  if (!hooks) throw new Error('PDF reading needs the app window (not available here)');

  if (target === 'txt') {
    await writeFile(out, await hooks.pdfText(path));
    return;
  }

  const format = target === 'pages-jpg' ? 'jpg' : 'png';

  await hooks.pdfPages(path, out, format, Number(s.dpi), onProgress);
}
