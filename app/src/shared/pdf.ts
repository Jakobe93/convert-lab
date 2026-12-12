// Combining PDFs: which pages of each file go in, shared by the Convert tab and the engine.

/** The target that combines every PDF given it into one file. */
export const ONE_PDF = 'one-pdf';

/**
 * Pages to use, 1-based, from "1-3, 5, 10-end" ("8-" also runs to the end, "5-3" runs back).
 * Empty means every page. null when the text is not a range of pages this file has.
 */
export function parsePages(text: string, count: number): number[] | null {
  const t = text.trim().toLowerCase();

  if (!t) return Array.from({ length: count }, (_, i) => i + 1);

  const out: number[] = [];

  for (const part of t.split(/[,;]+/)) {
    const p = part.trim();

    if (!p) continue;

    const m = /^(\d+|end)\s*(?:-\s*(\d+|end)?)?$/.exec(p);

    if (!m?.[1]) return null;

    const num = (s: string) => (s === 'end' ? count : Number(s));
    const a = num(m[1]);
    const b = m[2] === undefined ? (p.includes('-') ? count : a) : num(m[2]);

    if (a < 1 || b < 1 || a > count || b > count) return null;

    const step = a <= b ? 1 : -1;

    for (let i = a; i !== b + step; i += step) out.push(i);
  }

  return out.length ? out : null;
}
