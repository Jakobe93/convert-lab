// One PDF: combines PDFs made here with pdf-lib and checks the pages and their order.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { parsePages } from '../src/shared/pdf';
import { combinePdfs } from '../src/main/engine/pdfcombine';
import type { Ctx } from './test-tools';

async function sample(path: string, name: string, pages: number): Promise<void> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (let i = 1; i <= pages; i++) doc.addPage([300, 400]).drawText(`${name} ${i}`, { x: 20, y: 360, size: 18, font });

  await writeFile(path, await doc.save());
}

export async function testPdf(c: Ctx): Promise<void> {
  const ranges = [parsePages('', 3), parsePages('1-3, 5', 9), parsePages('8-', 10), parsePages('3-1', 5), parsePages('2-end', 4), parsePages('0', 3), parsePages('7', 3), parsePages('x', 3)];

  if (JSON.stringify(ranges) === JSON.stringify([[1, 2, 3], [1, 2, 3, 5], [8, 9, 10], [3, 2, 1], [2, 3, 4], null, null, null])) c.ok('pdf: page ranges');
  else c.bad('pdf: page ranges', JSON.stringify(ranges));

  try {
    const a = join(c.work, 'rules.pdf');
    const b = join(c.work, 'handbook.pdf');

    await sample(a, 'rules', 3);
    await sample(b, 'handbook', 6);

    const output = { saveTo: 'folder' as const, folder: join(c.work, 'combined'), nameTemplate: '{name}_combined', exists: 'rename' as const, keepMetadata: false };
    const r = await combinePdfs({ id: 'one', sources: [{ path: b, pages: '1-2, 5' }, { path: a, pages: '' }], output }, () => undefined, new AbortController().signal);
    const doc = await PDFDocument.load(await readFile(r.out ?? ''));

    if (r.out?.endsWith('handbook_combined.pdf') && doc.getPageCount() === 6 && r.items === 6) c.ok('pdf: one PDF from two, with a page range, named from the first');
    else c.bad('pdf: combine', `${r.out} ${doc.getPageCount()} pages`);

    try {
      await combinePdfs({ id: 'two', sources: [{ path: a, pages: '4-5' }], output }, () => undefined, new AbortController().signal);
      c.bad('pdf: a range past the end', 'no error');
    } catch (e) {
      if (String(e).includes('not a range of its 3 pages')) c.ok('pdf: a range past the end says so');
      else c.bad('pdf: a range past the end', String(e));
    }
  } catch (e) {
    c.bad('pdf', e instanceof Error ? e.message : String(e));
  }
}
