// Resource folders the FiveM tools write: each one is replaced on every build, so it must be
// empty or one this tool made (its fxmanifest starts with the marker).
import { existsSync } from 'node:fs';
import { readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

export const MARKER = '-- Built by Convert Lab';

/** Throws when the folder holds something else; with `remove`, clears one of ours. */
export async function claimFolder(folder: string, remove: boolean): Promise<void> {
  if (!existsSync(folder)) return;

  const entries = await readdir(folder);

  if (!entries.length) return;

  const fx = join(folder, 'fxmanifest.lua');
  const ours = existsSync(fx) && (await readFile(fx, 'utf8')).startsWith(MARKER);

  if (!ours) throw new Error(`${folder} already exists and was not made by Convert Lab. Pick another resource name.`);

  if (remove) await rm(folder, { recursive: true, force: true });
}
