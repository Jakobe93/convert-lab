// Fonts: TTF / OTF / WOFF / WOFF2 between each other, optionally cut down to the characters a UI
// uses (as the kit's Rajdhani files are). harfbuzz does the subsetting, inside the app.
import fontverter from 'fontverter';
import { open, readFile, writeFile } from 'node:fs/promises';
import subsetFont from 'subset-font';
import type { FontSettings } from '../../shared/formats';

/** Basic Latin, Latin-1 and the punctuation UI text uses. */
export const LATIN =
  Array.from({ length: 0x7f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i)).join('') +
  Array.from({ length: 0x100 - 0xa0 }, (_, i) => String.fromCharCode(0xa0 + i)).join('') +
  '‘’‚“”„†‡•…‰‹›€™−–—←↑→↓×';

/** "ttf" or "otf" for the desktop font a file holds (CFF outlines are OTF). */
export async function sfntExt(path: string): Promise<'ttf' | 'otf'> {
  const file = await open(path, 'r');

  try {
    const head = Buffer.alloc(8);

    await file.read(head, 0, 8, 0);

    const tag = head.toString('latin1', 0, 4);
    // A WOFF / WOFF2 header carries the original flavour in bytes 4-8.
    const flavour = tag === 'wOFF' || tag === 'wOF2' ? head.toString('latin1', 4, 8) : tag;

    return flavour === 'OTTO' ? 'otf' : 'ttf';
  } finally {
    await file.close();
  }
}

export async function convertFont(path: string, target: string, out: string, s: FontSettings): Promise<void> {
  const input = await readFile(path);
  const format = target === 'woff2' ? 'woff2' : target === 'woff' ? 'woff' : 'truetype';
  const text = s.subset === 'latin' ? LATIN : s.subset === 'custom' ? s.text : '';

  if (s.subset !== 'all' && !text) throw new Error('Custom subset: type the characters to keep');

  const output: Buffer = s.subset === 'all'
    ? await fontverter.convert(input, format === 'truetype' ? 'sfnt' : format)
    : await subsetFont(input, text, { targetFormat: format });

  await writeFile(out, output);
}
