// A PDF's pages in the Convert tab: page counts, small page pictures and the big one for reading,
// drawn with pdf.js from the file's bytes.
import { GlobalWorkerOptions, getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api, isMock } from './api';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Pages per file, by path; -1 when the file cannot be read here (a password, a broken file). */
export const pageCounts = $state<Record<string, number>>({});

const docs = new Map<string, Promise<PDFDocumentLoadingTask>>();
const thumbs = new Map<string, string>();

async function open(path: string): Promise<PDFDocumentProxy> {
  let task = docs.get(path);

  if (!task) {
    task = api.pdfBytes(path).then((data) => getDocument({ data }));
    docs.set(path, task);
  }

  try {
    return await (await task).promise;
  } catch (e) {
    docs.delete(path);
    throw e;
  }
}

/** Fills pageCounts for the file; the mock (renders) makes up a count from the name. */
export async function countPages(path: string): Promise<void> {
  if (path in pageCounts) return;

  if (isMock) {
    pageCounts[path] = mockPages(path);
    return;
  }

  try {
    pageCounts[path] = (await open(path)).numPages;
  } catch {
    pageCounts[path] = -1;
  }
}

function mockPages(path: string): number {
  const counts: Record<string, number> = { rules_part1: 12, rules_part2: 8, job_handbook: 24, appendix_maps: 6 };
  const name = path.split(/[\\/]/).pop()?.replace(/\.pdf$/i, '') ?? '';

  return counts[name] ?? 4;
}

async function draw(path: string, n: number, width: number): Promise<string> {
  const page = await (await open(path)).getPage(n);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / base.width });
  const canvas = document.createElement('canvas');

  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  const context = canvas.getContext('2d');

  if (!context) return '';

  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  page.cleanup();

  return canvas.toDataURL('image/jpeg', 0.82);
}

/** The mock's page (renders): a heading and lines of grey text, like the mockup. */
function mockPage(n: number): string {
  const lines = Array.from({ length: 13 }, (_, i) => {
    const w = [100, 96, 92, 100, 88, 70, 100, 45, 96, 100, 92, 60, 84][(i + n) % 13] ?? 100;

    return `<rect x="22" y="${62 + i * 18}" width="${(w / 100) * 166}" height="5" fill="#9aa4b2"/>`;
  }).join('');
  const head = n === 1 || n % 4 === 0 ? '<rect x="22" y="34" width="110" height="10" fill="#4a5568"/>' : '';

  return `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297"><rect width="210" height="297" fill="#fff"/>${head}${lines}</svg>`)}`;
}

/** A page picture about `width` pixels wide, kept for the session. */
export async function thumbnail(path: string, n: number, width = 200): Promise<string> {
  if (isMock) return mockPage(n);

  const key = `${path}|${n}|${width}`;
  const known = thumbs.get(key);

  if (known) return known;

  const url = await draw(path, n, width);

  thumbs.set(key, url);

  return url;
}

/** Forgets a file that left the queue. */
export function dropPdf(path: string): void {
  void docs.get(path)?.then((task) => task.destroy());
  docs.delete(path);

  for (const key of thumbs.keys()) if (key.startsWith(`${path}|`)) thumbs.delete(key);
}
