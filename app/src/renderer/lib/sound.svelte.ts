// FiveM tab, Sound resource: the sounds and the resource they are built into.
import { KIND_EXTS } from '../../shared/formats';
import { checkBuild, soundName } from '../../shared/sound';
import type { SoundBuild, SoundEntry, SoundResult } from '../../shared/types';
import { api } from './api';
import { errorText, flash } from './shell.svelte';

/** Renewed Audiotool's default: 200 plays as the "scripted" category, above it "scripted_louder". */
export const DEFAULT_VOLUME = 200;

export const sound = $state({
  sounds: [] as SoundEntry[],
  /** The source file name of each sound, for the From column */
  from: {} as Record<string, string>,
  selected: '',
  resource: 'nxt-sounds',
  bank: 'nxt_sounds',
  soundset: 'nxt_soundset',
  sampleRate: 32000 as SoundBuild['sampleRate'],
  testCommand: true,
  building: false,
  progress: 0,
  step: '',
  result: null as SoundResult | null,
});

const playable = new Set([...KIND_EXTS.audio, ...KIND_EXTS.video]);

function unique(name: string): string {
  const taken = new Set(sound.sounds.map((s) => s.name));

  if (!taken.has(name)) return name;

  for (let i = 2; ; i++) if (!taken.has(`${name}_${i}`)) return `${name}_${i}`;
}

export async function addSounds(paths: string[]): Promise<void> {
  try {
    const { files } = await api.addPaths(paths);
    const known = new Set(sound.sounds.map((s) => s.path.toLowerCase()));
    let left = 0;

    for (const f of files) {
      if (!playable.has(f.ext) || (!f.info.acodec && f.kind !== 'audio')) {
        left++;
        continue;
      }

      if (known.has(f.path.toLowerCase())) continue;

      const entry: SoundEntry = {
        id: f.id,
        path: f.path,
        name: unique(soundName(f.name)),
        duration: f.info.duration ?? 0,
        channels: f.info.channels ?? 1,
        volume: DEFAULT_VOLUME,
      };

      sound.sounds.push(entry);
      sound.from[entry.id] = f.name;

      if (!sound.selected) sound.selected = entry.id;
    }

    if (left) flash(`Left out: ${left} file${left === 1 ? '' : 's'} with no sound in ${left === 1 ? 'it' : 'them'}`);
  } catch (e) {
    flash(errorText(e), true);
  }
}

export function removeSound(id: string): void {
  const index = sound.sounds.findIndex((s) => s.id === id);

  if (index < 0) return;

  sound.sounds.splice(index, 1);

  if (sound.selected === id) sound.selected = (sound.sounds[index] ?? sound.sounds[index - 1])?.id ?? '';
}

export function selectedSound(): SoundEntry | undefined {
  return sound.sounds.find((s) => s.id === sound.selected);
}

export function buildRequest(folder: string): SoundBuild {
  return {
    resource: sound.resource.trim(),
    bank: sound.bank.trim(),
    soundset: sound.soundset.trim(),
    sampleRate: sound.sampleRate,
    testCommand: sound.testCommand,
    folder,
    sounds: $state.snapshot(sound.sounds),
  };
}

export function problem(folder: string): string | null {
  return checkBuild(buildRequest(folder));
}

export async function build(folder: string): Promise<void> {
  if (sound.building) return;

  const req = buildRequest(folder);
  const bad = checkBuild(req);

  if (bad) {
    flash(bad, true);
    return;
  }

  sound.building = true;
  sound.progress = 0;
  sound.result = null;

  try {
    sound.result = await api.buildSound(req, (p, text) => {
      sound.progress = p;
      sound.step = text;
    });
    flash(`Built ${req.resource}: drop the folder into your resources`);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    sound.building = false;
  }
}
