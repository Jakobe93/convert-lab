<script lang="ts">
  // FiveM > Texture dictionary, from the approved mockup (docs/mockups/fivem-ytd.png).
  import { formatBytes } from '../../shared/formats';
  import type { Compression } from '../../shared/types';
  import { TEXTURE_NAME, mipCount } from '../../shared/ytd';
  import { api } from '../lib/api';
  import { browse, isTyping } from '../lib/keys';
  import { ui } from '../lib/ui.svelte';
  import { addTextures, buildYtd, compressionOf, fit, openYtd, removeTexture, setCompression, streamFolder, totalBytes, ytd } from '../lib/ytd.svelte';

  const COMPRESSIONS: Compression[] = ['dxt1', 'dxt5', 'bc7'];
  const picked = $derived(ytd.textures.find((t) => t.id === ytd.selected));
  let nameInput = $state<HTMLInputElement | undefined>();

  async function addFiles(): Promise<void> {
    await addTextures(await api.pickFiles('image'));
  }

  function clean(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void buildYtd();
      return;
    }

    if (isTyping(e) || !picked) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      ytd.selected = browse(ytd.textures, ytd.selected, (t) => t.id, e.key === 'ArrowDown');
    } else if (e.key === '1' || e.key === '2' || e.key === '3') {
      setCompression(picked, COMPRESSIONS[Number(e.key) - 1] ?? 'dxt5');
    } else if (e.key === 'F2') {
      e.preventDefault();
      nameInput?.focus();
      nameInput?.select();
    } else if (e.key === 'Delete') {
      e.preventDefault();
      removeTexture(picked.id);
    }
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="mid">
  <div class="nx-panel" style="flex:1;min-height:0">
    <div class="nx-head"><h2>Texture dictionary <small>{ytd.textures.length} texture{ytd.textures.length === 1 ? '' : 's'}</small></h2><p>Images to a .ytd for stream/ · or open a .ytd to get its textures back as PNG</p></div>
    <div class="nx-pane">
      <div class="drop">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5.5h16V14" /></svg>
        <div><b>Drop images or a .ytd</b><small>PNG, JPG, WEBP, TGA, PSD or DDS become textures. A .ytd lists what is inside it.</small></div>
        <button class="nx-btn sm" onclick={addFiles}>Add files</button>
      </div>
      {#if ytd.textures.length}
        <table class="tbl">
          <thead><tr><th style="width:30%">Texture name</th><th>Size</th><th>Compression</th><th>Mipmaps</th><th class="r">Fit</th></tr></thead>
          <tbody>
            {#each ytd.textures as t (t.id)}
              {@const sel = t.id === ytd.selected}
              {@const f = fit(t)}
              {@const same = f.width === t.width && f.height === t.height}
              <tr class:sel onclick={() => (ytd.selected = t.id)}>
                {#if sel}
                  <td><input class="nx-input nxh-mono" class:badname={!TEXTURE_NAME.test(t.name)} bind:this={nameInput} value={t.name} spellcheck="false" oninput={(e) => { t.name = clean(e.currentTarget.value); e.currentTarget.value = t.name; }} /></td>
                {:else}
                  <td class="m">{t.name}</td>
                {/if}
                <td class="dim">{t.width} × {t.height}{#if !same}<span class="to">→</span>{f.width} × {f.height}{/if}</td>
                <td><div class="nx-chips">
                  {#each COMPRESSIONS as c (c)}
                    <button class="nx-chip" class:on={compressionOf(t) === c} onclick={(e) => { e.stopPropagation(); setCompression(t, c); }}>{c.toUpperCase()}</button>
                  {/each}
                </div></td>
                <td class="dim">{ytd.mipmaps ? mipCount(f.width, f.height) : 1}</td>
                <td class="dim r">{same ? (ytd.pow2 ? 'Power of two' : 'As it is') : 'Resized'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        <div class="nx-note">DXT1 for images with no transparency, DXT5 when there is, BC7 for sharp UI art (bigger file). Names are what the game and scripts look up.</div>
      {:else}
        <div class="nx-empty">No textures yet</div>
      {/if}
    </div>
  </div>
</div>

<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>Dictionary</h2></div>
    <div class="nx-pane">
      <div class="fld"><span>.ytd name</span><input class="nx-input nxh-mono" class:badname={!TEXTURE_NAME.test(ytd.name)} value={ytd.name} spellcheck="false" oninput={(e) => { ytd.name = clean(e.currentTarget.value); e.currentTarget.value = ytd.name; }} /></div>
      <div class="fld"><span>Default compression</span>
        <div class="seg3"><span class="nx-seg">
          {#each ['auto', ...COMPRESSIONS] as const as c (c)}
            <button class:on={ytd.compression === c} onclick={() => { ytd.compression = c; for (const t of ytd.textures) t.compression = null; }}>{c === 'auto' ? 'Auto' : c.toUpperCase()}</button>
          {/each}
        </span></div>
      </div>
      <div class="lr"><span>Mipmaps</span><span class="nx-seg"><button class:on={ytd.mipmaps} onclick={() => (ytd.mipmaps = true)}>On</button><button class:on={!ytd.mipmaps} onclick={() => (ytd.mipmaps = false)}>Off</button></span></div>
      <div class="lr"><span>Resize to power of two</span><span class="nx-seg"><button class:on={ytd.pow2} onclick={() => (ytd.pow2 = true)}>On</button><button class:on={!ytd.pow2} onclick={() => (ytd.pow2 = false)}>Off</button></span></div>
      <div class="nx-sec">It makes</div>
      <div class="tree">stream/<br />&nbsp; {ytd.name || 'textures'}.ytd<br />&nbsp; <span>{ytd.textures.length} texture{ytd.textures.length === 1 ? '' : 's'} · about {formatBytes(totalBytes())}</span></div>
      <div class="nx-sec">Open a .ytd</div>
      <div class="lr"><span>Export every texture as PNG</span><button class="nx-btn sm" onclick={() => openYtd()}>Open .ytd</button></div>
      <div class="bottom">
        {#if ytd.building}
          <div class="lr">{ytd.step} <small>{Math.round(ytd.progress * 100)} %</small></div>
        {/if}
        <button class="nx-go" disabled={ytd.building || !ytd.textures.length} aria-busy={ytd.building} onclick={buildYtd}>{#if ytd.building}<i class="nx-spin"></i>Building{:else}Build .ytd{/if}</button>
        <div class="ops"><button class="nx-btn" onclick={() => api.openPath(ytd.result ? streamFolder() : ui.outFolder)}>Open folder</button><button class="nx-btn" disabled={!ytd.textures.length || ytd.building} onclick={() => { ytd.textures = []; ytd.selected = ''; }}>Clear list</button></div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.name}</b>texture</span>
    {:else}
      <span class="nx-ctx is-idle">No texture selected</span>
    {/if}
    <span class="nx-hi" class:dim={ytd.textures.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">1</kbd><kbd class="nx-hk">2</kbd><kbd class="nx-hk">3</kbd><span>Compression</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">F2</kbd><span>Rename</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Del</kbd><span>Remove</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!ytd.textures.length}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>Build</span></span>
  </div>
</div>
