// FiveM texture dictionaries: images to a .ytd (each one resized, compressed to DXT1 / DXT5 / BC7
// with mipmaps, then packed by CodeWalker), and a .ytd back to one PNG per texture.
import { copyFile, mkdir, mkdtemp, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import type { Compression, ImageInfo, YtdBuild, YtdExport, YtdResult } from '../../shared/types';
import { TEXTURE_NAME, fitSize, mipCount } from '../../shared/ytd';
import { magick, run, type Tools } from './run';

export async function imageInfo(tools: Tools, path: string): Promise<ImageInfo> {
  const text = await magick(tools, [`${path}[0]`, '-format', '%w %h %[opaque]', 'info:']);
  const [w, h, opaque] = text.trim().split(/\s+/);

  return { path, width: Number(w) || 0, height: Number(h) || 0, alpha: opaque?.toLowerCase() === 'false' };
}

const TEXCONV_FORMAT: Record<Compression, string> = { dxt1: 'BC1_UNORM', dxt5: 'BC3_UNORM', bc7: 'BC7_UNORM' };

/** One image to a .dds at `out`. */
async function toDds(tools: Tools, src: string, out: string, c: Compression, size: { width: number; height: number }, mipmaps: boolean, work: string): Promise<void> {
  const png = join(work, `${basename(out, '.dds')}.png`);

  // ImageMagick reads every image type (PSD, HEIC...) and does the resize; texconv only encodes.
  await magick(tools, [`${src}[0]`, '-auto-orient', '-resize', `${size.width}x${size.height}!`, png]);

  if (tools.texconv) {
    // -dx9 writes the classic DXT header CodeWalker reads for BC1 / BC3; BC7 needs the DX10 one.
    await run(tools.texconv, ['-nologo', '-y', '-f', TEXCONV_FORMAT[c], '-m', mipmaps ? '0' : '1', ...(c === 'bc7' ? [] : ['-dx9']), '-o', work, png]);
    await rename(join(work, `${basename(png, '.png')}.dds`), out);
    return;
  }

  if (c === 'bc7') throw new Error('BC7 needs texconv, which is only in the Windows build');

  await magick(tools, [png, '-define', `dds:compression=${c}`, '-define', `dds:mipmaps=${mipmaps ? mipCount(size.width, size.height) - 1 : 0}`, out]);
}

/** texconv reads BC7; it refuses some DDS files CodeWalker writes ("reached the end of the file"),
 * which ImageMagick reads, so that is the fallback. */
async function ddsToPng(tools: Tools, src: string, folder: string, png: string): Promise<void> {
  if (!tools.texconv) {
    await magick(tools, [`${src}[0]`, png]);
    return;
  }

  try {
    await run(tools.texconv, ['-nologo', '-y', '-ft', 'png', '-f', 'R8G8B8A8_UNORM', '-m', '1', '-o', folder, src]);
  } catch (e) {
    try {
      await magick(tools, [`${src}[0]`, png]);
    } catch {
      throw e;
    }
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function buildYtd(tools: Tools, b: YtdBuild, onProgress: (f: number, text: string) => void): Promise<YtdResult> {
  if (!TEXTURE_NAME.test(b.name)) throw new Error('Dictionary name: lower case letters, digits and _ only');
  if (!b.textures.length) throw new Error('Add at least one image');

  const seen = new Set<string>();

  for (const t of b.textures) {
    if (!TEXTURE_NAME.test(t.name)) throw new Error(`${t.name || '(empty)'}: lower case letters, digits and _ only`);
    if (seen.has(t.name)) throw new Error(`Two textures are called ${t.name}`);

    seen.add(t.name);
  }

  const work = await mkdtemp(join(tmpdir(), 'convertlab-ytd-'));

  try {
    // CodeWalker reads <name>.ytd.xml and the .dds files in the folder <name> beside it.
    const dds = join(work, b.name);

    await mkdir(dds);

    for (const [i, t] of b.textures.entries()) {
      onProgress((i / b.textures.length) * 0.85, `Compressing ${t.name}`);

      const info = await imageInfo(tools, t.path);

      await toDds(tools, t.path, join(dds, `${t.name}.dds`), t.compression, fitSize(info.width, info.height, b.pow2), b.mipmaps, work);
    }

    const items = b.textures.map((t) => `  <Item>
    <Name>${esc(t.name)}</Name>
    <Usage>DEFAULT</Usage>
    <FileName>${esc(t.name)}.dds</FileName>
  </Item>`);
    const xml = join(work, `${b.name}.ytd.xml`);

    await writeFile(xml, `<?xml version="1.0" encoding="UTF-8"?>\n<TextureDictionary>\n${items.join('\n')}\n</TextureDictionary>\n`);

    onProgress(0.9, 'Packing the dictionary');

    const built = join(work, `${b.name}.ytd`);

    await run(tools.cwhelper, ['fromxml', xml, built]);

    const outDir = join(b.folder, 'stream');
    const out = join(outDir, `${b.name}.ytd`);

    await mkdir(outDir, { recursive: true });
    await copyFile(built, out);
    onProgress(1, 'Done');

    return { file: out, bytes: (await stat(out)).size };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** Every texture in a .ytd as a PNG, in "<name> textures" next to the output folder. */
export async function exportYtd(tools: Tools, ytd: string, folder: string): Promise<YtdExport> {
  const work = await mkdtemp(join(tmpdir(), 'convertlab-ytd-'));

  try {
    const reply = JSON.parse(await run(tools.cwhelper, ['toxml', ytd, work])) as { folder?: string | null };

    if (!reply.folder) throw new Error('The dictionary has no textures');

    const out = join(folder, `${basename(ytd, '.ytd')}_textures`);
    const files: string[] = [];

    await mkdir(out, { recursive: true });

    for (const f of (await readdir(reply.folder)).filter((n) => n.toLowerCase().endsWith('.dds'))) {
      const src = join(reply.folder, f);
      const png = join(out, f.replace(/\.dds$/i, '.png'));

      await ddsToPng(tools, src, out, png);

      files.push(png);
    }

    return { folder: out, files };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
