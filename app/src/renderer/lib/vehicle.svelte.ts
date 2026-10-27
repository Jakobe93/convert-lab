// FiveM tab, Addon vehicle: the opened dlc.rpf or folder and the resource made from it.
import type { VehiclePack, VehicleResult } from '../../shared/types';
import { api } from './api';
import { errorText, flash } from './shell.svelte';
import { ui } from './ui.svelte';

export const vehicle = $state({
  pack: null as VehiclePack | null,
  selected: -1,
  resource: '',
  audio: true,
  opening: false,
  building: false,
  /** A dlc.rpf that needs the game's keys: opened again once the GTA V folder is chosen */
  needsKeys: '',
  result: null as VehicleResult | null,
});

export async function openPack(path?: string): Promise<void> {
  const file = path ?? (await api.pickFiles('rpf'))[0];

  if (!file) return;

  vehicle.opening = true;
  vehicle.needsKeys = '';

  try {
    const pack = await api.readVehicle(file);

    vehicle.pack = pack;
    vehicle.result = null;
    vehicle.resource = pack.suggested.startsWith('nxt-') ? pack.suggested : `nxt-${pack.suggested}`;
    vehicle.selected = pack.parts.findIndex((p) => p.name === 'vehicles.meta');
  } catch (e) {
    const text = errorText(e);

    if (text.includes('NEEDS_KEYS')) vehicle.needsKeys = file;
    else flash(text, true);
  } finally {
    vehicle.opening = false;
  }
}

/** Picks the GTA V folder for an encrypted dlc.rpf's keys, then opens it again. */
export async function chooseGta(): Promise<void> {
  try {
    const s = await api.pickGtaFolder();

    ui.gta = s.gta ?? '';

    if (s.gta && vehicle.needsKeys) await openPack(vehicle.needsKeys);
  } catch (e) {
    flash(errorText(e), true);
  }
}

export async function addPack(paths: string[]): Promise<void> {
  const first = paths.find((p) => p.toLowerCase().endsWith('.rpf')) ?? paths[0];

  if (first) await openPack(first);
}

/** Opens a meta from the pack in the PC's editor. */
export async function openPart(index: number): Promise<void> {
  const p = vehicle.pack?.parts[index];

  if (!vehicle.pack || !p || !p.path || p.goes === 'stream/') return;

  try {
    await api.openPath(await api.vehiclePart(vehicle.pack.root, p.path));
  } catch (e) {
    flash(errorText(e), true);
  }
}

export async function buildVehicle(): Promise<void> {
  if (!vehicle.pack || vehicle.building) return;

  if (!/^[a-zA-Z0-9_-]+$/.test(vehicle.resource)) {
    flash('Resource name: letters, digits, - and _ only', true);
    return;
  }

  vehicle.building = true;

  try {
    vehicle.result = await api.buildVehicle({ pack: $state.snapshot(vehicle.pack), resource: vehicle.resource, folder: ui.outFolder, audio: vehicle.audio });
    flash(`Built ${vehicle.resource}: drop the folder into your resources`);
  } catch (e) {
    flash(errorText(e), true);
  } finally {
    vehicle.building = false;
  }
}
