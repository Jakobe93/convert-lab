// Data files: JSON, YAML, TOML and XML as trees; CSV and XLSX as tables (an array of rows).
import ExcelJS from 'exceljs';
import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import { readFile, writeFile } from 'node:fs/promises';
import Papa from 'papaparse';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import YAML from 'yaml';
import type { DataSettings } from '../../shared/formats';

type Row = Record<string, unknown>;

async function readXlsx(path: string): Promise<Row[]> {
  const book = new ExcelJS.Workbook();

  await book.xlsx.readFile(path);

  const sheet = book.worksheets[0];

  if (!sheet) return [];

  const header: string[] = [];
  const rows: Row[] = [];

  sheet.eachRow({ includeEmpty: false }, (row, n) => {
    const values = (row.values as unknown[]).slice(1);

    if (n === 1) {
      values.forEach((v, i) => (header[i] = cellText(v) || `column${i + 1}`));
      return;
    }

    const r: Row = {};

    header.forEach((h, i) => (r[h] = cellValue(values[i])));
    rows.push(r);
  });

  return rows;
}

/** A cell as plain data: formulas give their result, rich text its text. */
function cellValue(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();

  if (typeof v === 'object') {
    if ('result' in v) return cellValue(v.result);
    if ('text' in v) return v.text;
    if ('richText' in v && Array.isArray(v.richText)) return v.richText.map((p: { text?: string }) => p.text ?? '').join('');
    if ('hyperlink' in v) return v.hyperlink;
  }

  return v;
}

function cellText(v: unknown): string {
  const c = cellValue(v);

  return c === null ? '' : String(c);
}

const xmlOptions = { ignoreAttributes: false, attributeNamePrefix: '@_', format: true, suppressEmptyNode: true };

async function read(path: string, ext: string): Promise<unknown> {
  if (ext === 'xlsx') return readXlsx(path);

  const text = (await readFile(path, 'utf8')).replace(/^﻿/, '');

  switch (ext) {
    case 'json': return JSON.parse(text);
    case 'yaml': case 'yml': return YAML.parse(text);
    case 'toml': return parseToml(text);
    case 'xml': return new XMLParser(xmlOptions).parse(text);
    case 'csv': {
      const result = Papa.parse<Row>(text, { header: true, skipEmptyLines: true, dynamicTyping: true });

      if (result.errors.length && !result.data.length) throw new Error(`CSV: ${result.errors[0]?.message ?? 'cannot read'}`);

      return result.data;
    }
    default: throw new Error(`cannot read .${ext}`);
  }
}

/** Rows for a table: an array of objects, or an object holding exactly one such array. */
function asRows(data: unknown): Row[] {
  const rows = Array.isArray(data)
    ? data
    : typeof data === 'object' && data !== null
      ? Object.values(data).find(Array.isArray) ?? [data]
      : [];

  if (!rows.every((r) => typeof r === 'object' && r !== null && !Array.isArray(r))) {
    throw new Error('A table needs a list of records (objects with the same keys)');
  }

  return (rows as Row[]).map((r) => {
    const flat: Row = {};

    for (const [k, v] of Object.entries(r)) flat[k] = typeof v === 'object' && v !== null ? JSON.stringify(v) : v;

    return flat;
  });
}

function columns(rows: Row[]): string[] {
  const set = new Set<string>();

  for (const r of rows) for (const k of Object.keys(r)) set.add(k);

  return [...set];
}

export async function convertData(path: string, ext: string, target: string, out: string, s: DataSettings): Promise<void> {
  const data = await read(path, ext);
  const indent = s.pretty ? 2 : 0;

  switch (target) {
    case 'json':
      await writeFile(out, JSON.stringify(data, null, indent) + '\n');
      return;
    case 'yaml':
      await writeFile(out, YAML.stringify(data, { indent: 2 }));
      return;
    case 'toml': {
      if (typeof data !== 'object' || data === null || Array.isArray(data)) {
        await writeFile(out, stringifyToml({ rows: data as unknown[] }));
      } else {
        await writeFile(out, stringifyToml(data as Record<string, unknown>));
      }
      return;
    }
    case 'xml': {
      const root = Array.isArray(data) ? { root: { item: data } } : typeof data === 'object' && data !== null && Object.keys(data).length === 1 ? data : { root: data };

      await writeFile(out, '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLBuilder({ ...xmlOptions, format: s.pretty }).build(root));
      return;
    }
    case 'csv': {
      const rows = asRows(data);

      await writeFile(out, '﻿' + Papa.unparse(rows, { columns: columns(rows) }));
      return;
    }
    case 'xlsx': {
      const rows = asRows(data);
      const cols = columns(rows);
      const book = new ExcelJS.Workbook();
      const sheet = book.addWorksheet('Sheet1');

      sheet.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(10, c.length + 2)) }));
      sheet.addRows(rows);
      sheet.getRow(1).font = { bold: true };
      await book.xlsx.writeFile(out);
      return;
    }
    default:
      throw new Error(`cannot write ${target}`);
  }
}
