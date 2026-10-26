// pdf.js in a hidden window: the main process opens a PDF here, then asks for each page as an
// image, or for all of its text (src/main/pdf.ts).
import { GlobalWorkerOptions, getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

let doc: PDFDocumentProxy | null = null;

function open(): PDFDocumentProxy {
  if (!doc) throw new Error('no PDF open');

  return doc;
}

declare global {
  interface Window {
    pdfOpen(base64: string): Promise<number>;
    pdfPageCount(): number;
    pdfPage(n: number, scale: number, mime: string): Promise<string>;
    pdfText(): Promise<string>;
  }
}

window.pdfOpen = async (base64) => {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

  doc = await getDocument({ data: bytes }).promise;

  return doc.numPages;
};

window.pdfPageCount = () => open().numPages;

window.pdfPage = async (n, scale, mime) => {
  const page = await open().getPage(n);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');

  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  const context = canvas.getContext('2d');

  if (!context) throw new Error('no canvas');

  // Pages are drawn on white: a JPEG has no transparency, and a PNG of a page should look like paper.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  page.cleanup();

  return canvas.toDataURL(mime, 0.92);
};

window.pdfText = async () => {
  const d = open();
  const pages: string[] = [];

  for (let n = 1; n <= d.numPages; n++) {
    const content = await (await d.getPage(n)).getTextContent();
    let text = '';

    for (const item of content.items) {
      if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
    }

    pages.push(text.trim());
  }

  return pages.join('\n\n');
};
