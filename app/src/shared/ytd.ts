// Texture dictionary rules shared by the FiveM tab and the engine: names, sizes, compression.
import type { Compression } from './types';

export const TEXTURE_NAME = /^[a-z0-9_]+$/;

/** A file name as a texture name: what scripts and the game look the texture up by. */
export function textureName(file: string): string {
  const name = file.split(/[\\/]/).pop() ?? file;

  return name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'texture';
}

/** The nearest power of two on a log scale (1000 -> 1024, 260 -> 256, 1080 -> 1024), 4 to 8192. */
export function pow2(n: number): number {
  return Math.min(8192, Math.max(4, 2 ** Math.round(Math.log2(Math.max(1, n)))));
}

/** Block compression works on 4x4 blocks: a side that is not a power of two is rounded up to 4. */
export function fitSize(w: number, h: number, toPow2: boolean): { width: number; height: number } {
  if (toPow2) return { width: pow2(w), height: pow2(h) };

  return { width: Math.max(4, Math.ceil(w / 4) * 4), height: Math.max(4, Math.ceil(h / 4) * 4) };
}

export function mipCount(w: number, h: number): number {
  return Math.floor(Math.log2(Math.max(w, h))) + 1;
}

export function autoCompression(alpha: boolean): Compression {
  return alpha ? 'dxt5' : 'dxt1';
}

/** Bytes in the dictionary for one texture: DXT1 is half a byte a pixel, DXT5 and BC7 one; mipmaps add a third. */
export function textureBytes(w: number, h: number, c: Compression, mipmaps: boolean): number {
  return w * h * (c === 'dxt1' ? 0.5 : 1) * (mipmaps ? 4 / 3 : 1);
}
