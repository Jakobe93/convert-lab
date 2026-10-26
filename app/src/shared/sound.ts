// Sound resource rules shared by the FiveM tab and the engine: names, checks, the "Play it" lines.
import type { SoundBuild } from './types';

export const SOUND_NAME = /^[a-z0-9_]+$/;
export const RESOURCE_NAME = /^[a-zA-Z0-9_-]+$/;

/** A file name as a sound name: lower case, letters, digits and underscores. */
export function soundName(file: string): string {
  return file
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'sound';
}

/** The lines a script needs to play one of the sounds (the "Play it" box). */
export function playSnippet(bank: string, soundset: string, name: string): string {
  return `RequestScriptAudioBank('audiodirectory/${bank}', false)\nPlaySoundFromEntity(-1, '${name}', cache.ped, '${soundset}', false, 0)`;
}

export function checkBuild(b: SoundBuild): string | null {
  if (!RESOURCE_NAME.test(b.resource)) return 'Resource name: letters, digits, - and _ only';
  if (!SOUND_NAME.test(b.bank)) return 'Sound bank: lower case letters, digits and _ only';
  if (!SOUND_NAME.test(b.soundset)) return 'Soundset: lower case letters, digits and _ only';
  if (!b.sounds.length) return 'Add at least one sound';

  const seen = new Set<string>();

  for (const s of b.sounds) {
    if (!SOUND_NAME.test(s.name)) return `${s.name || '(empty)'}: lower case letters, digits and _ only`;
    if (seen.has(s.name)) return `Two sounds are called ${s.name}`;

    seen.add(s.name);
  }

  return null;
}
