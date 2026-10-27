// FiveM tab, Font: a family's weights, the characters kept, and the files made.
import type { FontInfo, FontOut, FontPlan, FontResult, FontSubset } from '../../shared/types';
import { api } from './api';
import { errorText, flash } from './shell.svelte';
import { joinPath, ui } from './ui.svelte';

export const font = $state({
  fonts: [] as FontInfo[],
  selected: '',
  format: 'woff2' as FontPlan['format'],
  subset: 'latin' as FontSubset,
  text: '',
  nameTemplate: '{family}-{weight}',
  licence: true,
  css: true,
  /** What each font becomes, worked out without writing (glyphs and size after) */
  outs: [] as FontOut[],
  planning: false,
  /** The selected font's subset as a FontFace family name, for the preview line */
  preview: '',
  building: false,
  result: null as FontResult | null,
});

/** What the characters box shows for a preset (the custom one is the text itself). */
export const SUBSET_TEXT: Record<Exclude<FontSubset, 'custom'>, string> = {
  'latin-basic': "A–Z a–z 0–9 . , : ; ! ? ' \" ( ) [ ] { } / \\ - + = % $ & @ # * _ ~ ^ < > |",
  latin: "A–Z a–z 0–9 À–ÿ . , : ; ! ? ' \" ( ) [ ] / - + = % $ € £ · — › ‹ × ← ↑ → ↓",
  all: 'Every character in the font',
};

const fontExts = new Set(['ttf', 'otf', 'woff', 'woff2']);

export function fontsFolder(): string {
  return joinPath(ui.outFolder, 'fonts');
}

export function plan(): FontPlan {
  return {
    fonts: $state.snapshot(font.fonts),
    format: font.format,
    subset: font.subset,
    text: font.text,
    nameTemplate: font.nameTemplate,
    licence: font.licence,
    css: font.css,
    folder: fontsFolder(),
  };
}

export function selectedFont(): FontInfo | undefined {
  return font.fonts.find((f) => f.path === font.selected);
}

let timer: ReturnType<typeof setTimeout> | undefined;
let previews = 0;

/** Works out the outputs and the preview again, a moment after the last change. */
export function replan(): void {
  clearTimeout(timer);
  timer = setTimeout(() => void doReplan(), 250);
}

async function doReplan(): Promise<void> {
  if (!font.fonts.length || (font.subset === 'custom' && !font.text.trim())) {
    font.outs = [];
    return;
  }

  font.planning = true;

  try {
    const p = plan();

    font.outs = await api.planFonts(p);

    const sel = selectedFont();

    if (sel && typeof FontFace !== 'undefined') {
      const data = await api.previewFont($state.snapshot(sel), p);

      if (!data) return;

      const family = `cl-preview-${++previews}`;
      const face = new FontFace(family, `url(data:font/woff2;base64,${data})`, { weight: String(sel.weight), style: sel.italic ? 'italic' : 'normal' });

      await face.load();
      document.fonts.add(face);
      font.preview = family;
    }
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    font.planning = false;
  }
}

export async function addFonts(paths: string[]): Promise<void> {
  const files = paths.filter((p) => fontExts.has(p.split('.').pop()?.toLowerCase() ?? ''));

  if (!files.length) {
    flash('Drop TTF or OTF files');
    return;
  }

  try {
    const known = new Set(font.fonts.map((f) => f.path.toLowerCase()));
    const infos = await api.fontInfo(files.filter((f) => !known.has(f.toLowerCase())));

    font.fonts.push(...infos);
    font.fonts.sort((a, b) => a.family.localeCompare(b.family) || a.weight - b.weight || Number(a.italic) - Number(b.italic));

    if (!font.selected && font.fonts[0]) font.selected = font.fonts[0].path;

    replan();
  } catch (e) {
    flash(errorText(e), true);
  }
}

export function removeFont(path: string): void {
  const i = font.fonts.findIndex((f) => f.path === path);

  if (i < 0) return;

  font.fonts.splice(i, 1);

  if (font.selected === path) font.selected = (font.fonts[i] ?? font.fonts[i - 1])?.path ?? '';

  replan();
}

export async function buildFonts(): Promise<void> {
  if (font.building || !font.fonts.length) return;

  font.building = true;

  try {
    font.result = await api.buildFonts(plan());
    flash(`${font.result.fonts.length} font file${font.result.fonts.length === 1 ? '' : 's'} built`);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    font.building = false;
  }
}

export async function copyCss(): Promise<void> {
  const css = font.result?.css ?? font.fonts.map((f) => {
    const out = font.outs.find((o) => o.path === f.path);

    return `@font-face {\n  font-family: '${f.family}';\n  font-style: ${f.italic ? 'italic' : 'normal'};\n  font-weight: ${f.weight};\n  font-display: swap;\n  src: url('./${out?.file ?? ''}') format('${font.format === 'ttf' ? 'truetype' : font.format}');\n}`;
  }).join('\n\n');

  await api.copy(css);
  flash('CSS copied');
}
