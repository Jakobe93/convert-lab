// One PDF: copies the chosen pages of each PDF, in order, into a new file with pdf-lib. The pages
// are copied as they are (text stays text), not printed again.
import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { parsePages, ONE_PDF } from '../../shared/pdf';
import type { CombineJob } from '../../shared/types';
import { planOutput } from './outpath';

export async function combinePdfs(
  job: CombineJob,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<{ out?: string; outSize?: number; items?: number; skipped?: boolean }> {
  const first = job.sources[0];

  if (!first) throw new Error('No PDFs to combine');

  const plan = await planOutput(first.path, ONE_PDF, 'pdf', job.output);

  if (!plan) return { skipped: true };

  const out = await PDFDocument.create();

  for (const [n, source] of job.sources.entries()) {
    if (signal.aborted) throw new Error('Cancelled');

    let doc: PDFDocument;

    try {
      doc = await PDFDocument.load(await readFile(source.path), { updateMetadata: false });
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);

      // pdf-lib cannot copy from an encrypted PDF, even one that opens without a password
      throw new Error(/encrypt/i.test(why) ? `${basename(source.path)} is locked against changes, so its pages cannot be copied` : `${basename(source.path)}: ${why}`);
    }

    const pages = parsePages(source.pages, doc.getPageCount());

    if (!pages) throw new Error(`${basename(source.path)}: "${source.pages}" is not a range of its ${doc.getPageCount()} pages`);

    for (const page of await out.copyPages(doc, pages.map((p) => p - 1))) out.addPage(page);

    onProgress(((n + 1) / job.sources.length) * 0.9);
  }

  const temp = `${plan.path}.part`;

  try {
    await writeFile(temp, await out.save());
    await rm(plan.path, { force: true });
    await rename(temp, plan.path);
  } catch (e) {
    await rm(temp, { force: true });
    throw e;
  }

  return { out: plan.path, outSize: (await stat(plan.path)).size, items: out.getPageCount() };
}
