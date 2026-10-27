<script lang="ts">
  // FiveM > Addon vehicle, from the approved mockup (docs/mockups/fivem-vehicle.png).
  import type { VehiclePart } from '../../shared/types';
  import { api } from '../lib/api';
  import { isTyping } from '../lib/keys';
  import { ui } from '../lib/ui.svelte';
  import { buildVehicle, chooseGta, openPack, openPart, vehicle } from '../lib/vehicle.svelte';

  const pack = $derived(vehicle.pack);
  const parts = $derived(pack?.parts ?? []);
  const picked = $derived(parts[vehicle.selected]);
  const included = $derived(parts.filter((p) => p.status !== 'missing' && (vehicle.audio || p.goes !== 'audio/')));
  const yft = $derived(included.filter((p) => p.name.toLowerCase().endsWith('.yft')).length);
  const ytdCount = $derived(included.filter((p) => p.name.toLowerCase().endsWith('.ytd')).length);
  const metas = $derived(included.filter((p) => p.goes === 'data/'));
  const hasAudio = $derived(included.some((p) => p.goes === 'audio/'));
  const unlinked = $derived(parts.some((p) => p.status === 'not-linked'));

  const TYPES: Record<string, string> = {
    'handling.meta': 'HANDLING_FILE', 'vehicles.meta': 'VEHICLE_METADATA_FILE', 'carcols.meta': 'CARCOLS_FILE',
    'carvariations.meta': 'VEHICLE_VARIATION_FILE', 'vehiclelayouts.meta': 'VEHICLE_LAYOUTS_FILE',
  };
  const ORDER = ['handling.meta', 'vehicles.meta', 'carcols.meta', 'carvariations.meta', 'vehiclelayouts.meta'];
  const lines = $derived(ORDER.filter((m) => metas.some((p) => p.name === m)).map((m) => ({ type: TYPES[m] ?? '', file: `data/${m}` })));

  function tag(p: VehiclePart): { cls: string; text: string } {
    if (p.status === 'missing') return { cls: 'off', text: 'None in pack' };
    if (p.status === 'not-linked') return { cls: 'warn', text: 'Not linked' };

    return { cls: 'ok', text: 'Found' };
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void buildVehicle();
      return;
    }

    if (isTyping(e) || !parts.length) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      vehicle.selected = Math.max(0, Math.min(parts.length - 1, vehicle.selected + (e.key === 'ArrowDown' ? 1 : -1)));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void openPart(vehicle.selected);
    }
  }

  async function zip(): Promise<void> {
    if (!vehicle.result) return;

    await api.showItem(await api.zipFolder(vehicle.result.folder));
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="mid">
  <div class="nx-panel" style="flex:1;min-height:0">
    <div class="nx-head"><h2>Addon vehicle {#if pack}<small>{pack.spawnNames[0] ?? ''} · {pack.spawnNames.length} vehicle{pack.spawnNames.length === 1 ? '' : 's'}</small>{/if}</h2><p>An addon car's dlc.rpf, unpacked into a FiveM resource</p></div>
    <div class="nx-pane">
      <div class="drop">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5.5h16V14" /></svg>
        <div><b>Drop a dlc.rpf or the car's folder</b><small>Opened here; nothing in your GTA V folder is touched.</small></div>
        <button class="nx-btn sm" disabled={vehicle.opening} onclick={() => openPack()}>Open dlc.rpf</button>
      </div>
      {#if vehicle.needsKeys}
        <div class="res"><span class="nx-tag warn">Encrypted</span><span class="path">This dlc.rpf is encrypted for the game. Its keys are read from your GTA V folder (nothing there is changed).</span><button class="nx-btn sm" onclick={chooseGta}>Choose GTA V folder</button></div>
      {/if}
      {#if pack}
        <div class="nx-sec">Found in {pack.source.split(/[\\/]/).pop()}</div>
        <table class="tbl">
          <thead><tr><th style="width:34%">File</th><th>What it is</th><th>Goes to</th><th class="r">Status</th></tr></thead>
          <tbody>
            {#each parts as p, i (p.goes + p.name + i)}
              {@const t = tag(p)}
              <tr class:sel={i === vehicle.selected} onclick={() => (vehicle.selected = i)} ondblclick={() => openPart(i)}>
                <td class="m">{p.name}</td><td class="dim">{p.what}</td><td class="dim">{p.goes}</td><td class="r"><span class="nx-tag {t.cls}">{t.text}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if unlinked}
          <div class="nx-note">The engine sound uses its own audio files; it is copied but needs the car's audioNameHash to match. Check it in game.</div>
        {/if}
      {:else if vehicle.opening}
        <div class="nx-empty">Opening…</div>
      {:else}
        <div class="nx-empty">No car opened yet</div>
      {/if}
    </div>
  </div>
</div>

<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>Resource</h2></div>
    <div class="nx-pane">
      <div class="fld"><span>Resource name</span><input class="nx-input nxh-mono" bind:value={vehicle.resource} spellcheck="false" disabled={!pack} /></div>
      <div class="fld"><span>Spawn names</span><input class="nx-input nxh-mono" value={pack?.spawnNames.join(', ') ?? ''} readonly /></div>
      <div class="lr"><span>Include engine sound</span><span class="nx-seg"><button class:on={vehicle.audio} onclick={() => (vehicle.audio = true)}>On</button><button class:on={!vehicle.audio} onclick={() => (vehicle.audio = false)}>Off</button></span></div>
      <div class="nx-sec">It makes</div>
      <div class="tree">{vehicle.resource || 'resource'}/<br />&nbsp; fxmanifest.lua<br />&nbsp; stream/ <span>· {yft} yft · {ytdCount} ytd</span>{#each metas as m (m.name)}<br />&nbsp; data/{m.name}{/each}{#if hasAudio}<br />&nbsp; audio/ <span>· engine sound</span>{/if}</div>
      <div class="nx-sec">fxmanifest data_file lines</div>
      <pre class="code">{#each lines as l, i (l.type)}{i ? '\n' : ''}<span class="k">data_file</span> <span class="s">'{l.type}'</span>
  <span class="s">'{l.file}'</span>{/each}{#if !lines.length}<span class="c">-- none yet</span>{/if}</pre>
      <div class="bottom">
        <button class="nx-go" disabled={!pack || vehicle.building} aria-busy={vehicle.building} onclick={buildVehicle}>{#if vehicle.building}<i class="nx-spin"></i>Building{:else}Build resource{/if}</button>
        <div class="ops"><button class="nx-btn" onclick={() => api.openPath(vehicle.result?.folder ?? ui.outFolder)}>Open folder</button><button class="nx-btn" disabled={!vehicle.result} onclick={zip}>Zip it</button></div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.name}</b>{picked.goes.replace('/', '')}</span>
    {:else}
      <span class="nx-ctx is-idle">No file selected</span>
    {/if}
    <span class="nx-hi" class:dim={parts.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi" class:dim={!picked || picked.goes === 'stream/' || picked.status === 'missing'}><kbd class="nx-hk">Enter</kbd><span>Open as XML</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!pack}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>Build</span></span>
  </div>
</div>
