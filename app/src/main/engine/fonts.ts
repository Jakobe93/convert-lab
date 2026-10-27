// The FiveM tab's font tool: a family's weights to small web fonts for a resource's web/ folder,
// subset to the characters a UI uses, with the licence beside them and the @font-face CSS.
import * as fontkit from 'fontkit';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import subsetFont from 'subset-font';
import fontverter from 'fontverter';
import type { FontInfo, FontOut, FontPlan, FontResult, FontSubset } from '../../shared/types';
import { LATIN } from './font';

/** Printable ASCII. */
export const LATIN_BASIC = Array.from({ length: 0x7f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i)).join('');

export function subsetText(subset: FontSubset, text: string): string {
  if (subset === 'latin-basic') return LATIN_BASIC;
  if (subset === 'latin') return LATIN;
  if (subset === 'custom') return text;

  return '';
}

type Face = {
  familyName: string;
  subfamilyName: string;
  numGlyphs: number;
  italicAngle: number;
  'OS/2'?: { usWeightClass?: number };
  name?: { records?: { preferredFamily?: Record<string, string>; preferredSubfamily?: Record<string, string> } };
};

const WEIGHT_WORDS = /\s+(thin|hairline|extra ?light|ultra ?light|light|book|medium|semi ?bold|demi ?bold|extra ?bold|ultra ?bold|black|heavy)$/i;

/** The family a weight belongs to. Older fonts name each weight its own family ("Rajdhani Medium");
 * the typographic family (name ID 16) is used when there is one, else the weight word is cut off. */
function familyOf(f: Face): string {
  const preferred = f.name?.records?.preferredFamily;
  const typographic = preferred?.en ?? (preferred ? Object.values(preferred)[0] : undefined);

  return typographic ?? f.familyName.replace(WEIGHT_WORDS, '');
}

function styleOf(f: Face): string {
  const preferred = f.name?.records?.preferredSubfamily;
  const typographic = preferred?.en ?? (preferred ? Object.values(preferred)[0] : undefined);
  const cut = WEIGHT_WORDS.exec(f.familyName)?.[1];

  return typographic ?? (cut && /^regular$/i.test(f.subfamilyName) ? cut : f.subfamilyName);
}

function face(data: Buffer): Face {
  const f = fontkit.create(data) as unknown;

  // A collection (.ttc) holds several fonts; the first one is used.
  if (f && typeof f === 'object' && 'fonts' in f && Array.isArray(f.fonts)) return f.fonts[0] as Face;

  return f as Face;
}

export async function fontInfo(path: string): Promise<FontInfo> {
  const data = await readFile(path);
  const f = face(data);

  return {
    path,
    name: basename(path),
    family: familyOf(f),
    style: styleOf(f),
    weight: f['OS/2']?.usWeightClass ?? 400,
    italic: f.italicAngle !== 0 || /italic|oblique/i.test(f.subfamilyName),
    glyphs: f.numGlyphs,
    size: data.length,
  };
}

const FORMAT = { woff2: 'woff2', woff: 'woff', ttf: 'truetype' } as const;

async function convertOne(font: FontInfo, plan: FontPlan): Promise<Buffer> {
  const data = await readFile(font.path);
  const text = subsetText(plan.subset, plan.text);

  if (plan.subset === 'custom' && !text.trim()) throw new Error('Custom text: type the characters to keep');

  return plan.subset === 'all'
    ? fontverter.convert(data, FORMAT[plan.format] === 'truetype' ? 'sfnt' : FORMAT[plan.format])
    : subsetFont(data, text, { targetFormat: FORMAT[plan.format] });
}

export function fileName(font: FontInfo, plan: FontPlan): string {
  const family = font.family.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'font';
  const name = (plan.nameTemplate || '{family}-{weight}')
    .replaceAll('{family}', family)
    .replaceAll('{weight}', String(font.weight))
    .replaceAll('{style}', font.style.toLowerCase().replace(/[^a-z0-9]+/g, '-'));

  return `${name}${font.italic && !plan.nameTemplate.includes('{style}') ? '-italic' : ''}.${plan.format}`;
}

/** What each font becomes, without writing anything: glyphs and bytes after, for the screen. */
export async function planFonts(plan: FontPlan): Promise<FontOut[]> {
  return Promise.all(plan.fonts.map(async (f) => {
    const out = await convertOne(f, plan);

    return { path: f.path, file: fileName(f, plan), glyphs: face(await fontverter.convert(out, 'sfnt')).numGlyphs, bytes: out.length };
  }));
}

/** The subset of one font as WOFF2, for the preview line. */
export async function previewFont(font: FontInfo, plan: FontPlan): Promise<string> {
  return (await convertOne(font, { ...plan, format: 'woff2' })).toString('base64');
}

function css(fonts: FontInfo[], plan: FontPlan): string {
  return fonts.map((f) => `@font-face {
  font-family: '${f.family}';
  font-style: ${f.italic ? 'italic' : 'normal'};
  font-weight: ${f.weight};
  font-display: swap;
  src: url('./${fileName(f, plan)}') format('${plan.format === 'ttf' ? 'truetype' : plan.format}');
}`).join('\n\n') + '\n';
}

/** OFL.txt, LICENSE.txt and the like beside the source fonts. */
async function findLicence(fonts: FontInfo[]): Promise<string | null> {
  for (const dir of new Set(fonts.map((f) => dirname(f.path)))) {
    const hit = (await readdir(dir)).find((n) => /^(ofl|licen[cs]e|copying)[^/\\]*\.(txt|md)$/i.test(n) || /^(ofl|licen[cs]e)$/i.test(n));

    if (hit) return join(dir, hit);
  }

  return null;
}

export async function buildFonts(plan: FontPlan): Promise<FontResult> {
  if (!plan.fonts.length) throw new Error('Add at least one font');

  const names = plan.fonts.map((f) => fileName(f, plan));
  const twin = names.find((n, i) => names.indexOf(n) !== i);

  if (twin) throw new Error(`Two fonts would both be ${twin}: add {style} to the file names`);

  await mkdir(plan.folder, { recursive: true });

  const outs: FontOut[] = [];
  const files: string[] = [];

  for (const f of plan.fonts) {
    const data = await convertOne(f, plan);
    const file = join(plan.folder, fileName(f, plan));

    await writeFile(file, data);
    outs.push({ path: f.path, file: basename(file), glyphs: face(await fontverter.convert(data, 'sfnt')).numGlyphs, bytes: data.length });
    files.push(file);
  }

  const sheet = css(plan.fonts, plan);

  if (plan.css) {
    await writeFile(join(plan.folder, 'fonts.css'), sheet);
    files.push(join(plan.folder, 'fonts.css'));
  }

  if (plan.licence) {
    const licence = await findLicence(plan.fonts);

    if (licence) {
      const target = join(plan.folder, `${(plan.fonts[0]?.family ?? 'Font').replace(/[^A-Za-z0-9]+/g, '')}-LICENSE.txt`);

      await copyFile(licence, target);
      files.push(target);
    }
  }

  return { folder: plan.folder, fonts: outs, files, css: sheet };
}
