// Image conversions with ImageMagick.
import type { ImageSettings } from '../../shared/formats';
import { magick, type Tools } from './run';

/** Formats that keep every frame of an animated source; the rest take the first frame (for a
 * layered PSD that is the flattened image). */
const ANIMATED = new Set(['gif', 'webp']);
const NO_ALPHA = new Set(['jpg', 'bmp']);
const QUALITY = new Set(['jpg', 'webp', 'avif']);

export async function convertImage(
  tools: Tools,
  path: string,
  target: string,
  out: string,
  s: ImageSettings,
  keepMetadata: boolean,
  signal?: AbortSignal,
): Promise<void> {
  const source = ANIMATED.has(target) ? path : `${path}[0]`;
  // A drawing (SVG) is read at twice the default density so it is not blurry, on transparency.
  const vector = /\.svg$/i.test(path) ? ['-background', 'none', '-density', '192'] : [];
  // Animated frames are often stored as changed regions only; -coalesce makes them whole frames,
  // which WebP needs.
  const args: string[] = [...vector, source, ...(ANIMATED.has(target) ? ['-coalesce'] : []), '-auto-orient'];

  if (s.size === 'custom' && s.customWidth > 0) args.push('-resize', `${Math.round(s.customWidth)}x>`);
  else if (s.size !== 'same') args.push('-resize', `${s.size}%`);

  if (NO_ALPHA.has(target)) args.push('-background', 'white', '-alpha', 'remove', '-alpha', 'off');
  if (QUALITY.has(target)) args.push('-quality', String(Math.round(s.quality)));
  if (target === 'ico') args.push('-define', 'icon:auto-resize=256,128,64,48,32,16');
  if (!keepMetadata) args.push('-strip');

  args.push(out);

  await magick(tools, args, { signal });
}
