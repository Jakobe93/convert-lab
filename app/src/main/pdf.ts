// The engine's PDF hooks, done with the app's own Chromium in hidden windows: printing an HTML
// page to PDF, and reading a PDF with pdf.js (renderer/pdf.html) for page images and text.
import { BrowserWindow } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Hooks } from './engine/doc';
import { stem } from './engine/outpath';

/** Serves the renderer's files; set by main.ts (app://local/...). */
let pageUrl = (page: string) => `app://local/${page}`;

export function setPageUrl(fn: (page: string) => string): void {
  pageUrl = fn;
}

function hidden(): BrowserWindow {
  return new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
}

async function htmlToPdf(html: string, out: string, page: 'a4' | 'letter'): Promise<void> {
  const win = hidden();

  try {
    await win.loadFile(html);

    const data = await win.webContents.printToPDF({ pageSize: page === 'a4' ? 'A4' : 'Letter', printBackground: true });

    await writeFile(out, data);
  } finally {
    win.destroy();
  }
}

/** Opens the PDF in a pdf.js window and returns a function to run its page helpers. */
async function withPdf<T>(path: string, fn: (call: (code: string) => Promise<unknown>) => Promise<T>): Promise<T> {
  const win = hidden();

  try {
    await win.loadURL(pageUrl('pdf.html'));

    const call = (code: string) => win.webContents.executeJavaScript(code, true) as Promise<unknown>;
    const base64 = (await readFile(path)).toString('base64');

    await call(`window.pdfOpen(${JSON.stringify(base64)})`);

    return await fn(call);
  } finally {
    win.destroy();
  }
}

async function pdfPages(pdf: string, outDir: string, format: 'png' | 'jpg', dpi: number, onProgress: (f: number) => void): Promise<number> {
  await mkdir(outDir, { recursive: true });

  return withPdf(pdf, async (call) => {
    const pages = Number(await call('window.pdfPageCount()'));
    const digits = String(pages).length;

    for (let i = 1; i <= pages; i++) {
      const url = String(await call(`window.pdfPage(${i}, ${dpi / 72}, ${JSON.stringify(format === 'png' ? 'image/png' : 'image/jpeg')})`));
      const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');

      await writeFile(join(outDir, `${stem(pdf)}_${String(i).padStart(Math.max(3, digits), '0')}.${format}`), data);
      onProgress(i / pages);
    }

    return pages;
  });
}

async function pdfText(pdf: string): Promise<string> {
  return withPdf(pdf, async (call) => String(await call('window.pdfText()')));
}

export const pdfHooks: Hooks = { htmlToPdf, pdfPages, pdfText };
