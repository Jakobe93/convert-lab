<script lang="ts">
  // FiveM > Inventory icons, from the approved mockup (docs/mockups/fivem-icons.png).
  import { api } from '../lib/api';
  import { browse, isTyping } from '../lib/keys';
  import { addIcons, buildIcons, icons, removeIcon, saveFolder, setNames } from '../lib/icons.svelte';

  const picked = $derived(icons.icons.find((i) => i.id === icons.selected));
  let nameInput = $state<HTMLInputElement | undefined>();
  const SIZES = [64, 100, 128, 256] as const;

  async function addFiles(): Promise<void> {
    await addIcons(await api.pickFiles('image'));
  }

  async function zip(): Promise<void> {
    const out = await api.zipFolder(saveFolder());

    await api.showItem(out);
  }

  function clean(value: string): string {
    return value.replace(/[^A-Za-z0-9_-]/g, '_');
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void buildIcons();
      return;
    }

    if (isTyping(e) || !picked) return;

    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      icons.selected = browse(icons.icons, icons.selected, (i) => i.id, e.key === 'ArrowRight');
    } else if (e.key === 'F2') {
      e.preventDefault();
      nameInput?.focus();
      nameInput?.select();
    } else if (e.key === 'Delete') {
      e.preventDefault();
      removeIcon(picked.id);
    }
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="mid">
  <div class="nx-panel" style="flex:1;min-height:0">
    <div class="nx-head"><h2>Inventory icons <small>{icons.icons.length} image{icons.icons.length === 1 ? '' : 's'}</small></h2><p>Square item images for ox_inventory · web/images/&lt;item&gt;.{icons.format}</p></div>
    <div class="nx-pane">
      <div class="drop">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5.5h16V14" /></svg>
        <div><b>Drop item images</b><small>Any image type, any size. Each becomes one icon named after its item.</small></div>
        <button class="nx-btn sm" onclick={addFiles}>Add files</button>
      </div>
      {#if icons.icons.length}
        <div class="igrid">
          {#each icons.icons as i (i.id)}
            {@const sel = i.id === icons.selected}
            <div class="ic" class:sel role="button" tabindex="-1" onclick={() => (icons.selected = i.id)} onkeydown={() => undefined}>
              <div class="art">{#if i.thumb}<img src={i.thumb} alt="" />{/if}</div>
              {#if sel}
                <input class="nx-input nxh-mono icn" bind:this={nameInput} value={i.name} spellcheck="false" oninput={(e) => { i.name = clean(e.currentTarget.value); e.currentTarget.value = i.name; }} />
              {:else}
                <b>{i.name}</b>
              {/if}
              <small>{i.from}</small>
            </div>
          {/each}
        </div>
        <div class="nx-note">The name under each icon is the item key it is saved as. Click one to change it; it must match the item's name in ox_inventory's items.</div>
      {:else}
        <div class="nx-empty">No images yet</div>
      {/if}
    </div>
  </div>
</div>

<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>Icons</h2></div>
    <div class="nx-pane">
      <div class="fld"><span>Size</span><div class="seg3"><span class="nx-seg">
        {#each SIZES as s (s)}<button class:on={icons.size === s} onclick={() => (icons.size = s)}>{s}</button>{/each}
      </span></div></div>
      <div class="fld"><span>Format</span><div class="seg3"><span class="nx-seg"><button class:on={icons.format === 'png'} onclick={() => (icons.format = 'png')}>PNG</button><button class:on={icons.format === 'webp'} onclick={() => (icons.format = 'webp')}>WEBP</button></span></div></div>
      <div class="lr"><span>Trim transparent edges</span><span class="nx-seg"><button class:on={icons.trim} onclick={() => (icons.trim = true)}>On</button><button class:on={!icons.trim} onclick={() => (icons.trim = false)}>Off</button></span></div>
      <div class="sl">
        <div class="lab"><span>Padding</span><b>{Math.round(icons.padding * 100)} %</b></div>
        <input class="nx-slider" type="range" min="0" max="25" value={Math.round(icons.padding * 100)} style="--pct:{icons.padding * 400}%" oninput={(e) => (icons.padding = Number(e.currentTarget.value) / 100)} />
        <div class="ends"><span>Edge to edge</span><span>More room</span></div>
      </div>
      <div class="fld"><span>Background</span><div class="seg3"><span class="nx-seg">
        <button class:on={icons.background === 'transparent'} onclick={() => (icons.background = 'transparent')}>Transparent</button>
        <button class:on={icons.background === 'black'} onclick={() => (icons.background = 'black')}>Black</button>
        <button class:on={icons.background === 'white'} onclick={() => (icons.background = 'white')}>White</button>
      </span></div></div>
      <div class="fld"><span>Names</span><div class="seg3"><span class="nx-seg"><button class:on={icons.names === 'file'} onclick={() => setNames('file')}>From file</button><button class:on={icons.names === 'snake'} onclick={() => setNames('snake')}>lower_snake</button></span></div></div>
      <div class="fld"><span>Save to</span><input class="nx-input nxh-mono" value={saveFolder()} spellcheck="false" onchange={(e) => (icons.folder = e.currentTarget.value.trim())} /></div>
      <div class="bottom">
        <button class="nx-go" disabled={icons.building || !icons.icons.length} aria-busy={icons.building} onclick={buildIcons}>{#if icons.building}<i class="nx-spin"></i>Building {Math.round(icons.progress * 100)} %{:else}Build {icons.icons.length} icon{icons.icons.length === 1 ? '' : 's'}{/if}</button>
        <div class="ops"><button class="nx-btn" onclick={() => api.openPath(saveFolder())}>Open folder</button><button class="nx-btn" disabled={!icons.result} onclick={zip}>Zip it</button></div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.name}</b>icon</span>
    {:else}
      <span class="nx-ctx is-idle">No icon selected</span>
    {/if}
    <span class="nx-hi" class:dim={icons.icons.length < 2}><kbd class="nx-hk">←</kbd><kbd class="nx-hk">→</kbd><span>Browse</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">F2</kbd><span>Rename</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Del</kbd><span>Remove</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!icons.icons.length}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>Build</span></span>
  </div>
</div>
