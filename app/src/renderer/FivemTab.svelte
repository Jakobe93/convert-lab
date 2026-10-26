<script lang="ts">
  // The FiveM tab, from the approved mockup (docs/mockups/fivem-sound.png). Only Sound resource is
  // built; the other tools are listed dimmed until their own mockups are approved.
  import { SOUND_NAME, playSnippet } from '../shared/sound';
  import { api } from './lib/api';
  import { channelsName, shortLength } from './lib/display';
  import { flash } from './lib/shell.svelte';
  import { addSounds, build, removeSound, selectedSound, sound } from './lib/sound.svelte';

  let { folder }: { folder: string } = $props();

  const picked = $derived(selectedSound());
  const snippetName = $derived(picked?.name ?? sound.sounds[0]?.name ?? 'sound_name');
  let nameInput = $state<HTMLInputElement | undefined>();
  let player: HTMLAudioElement | null = null;
  let playing = $state('');

  const TOOLS = [
    { id: 'sound', name: 'Sound resource', sub: 'Audio to .awc + .dat54.rel, ready to drop in', icon: 'M3 9v6h4l5 4V5L7 9zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z' },
    { id: 'ytd', name: 'Texture dictionary', sub: 'Images to .ytd (DXT / BC7), and .ytd back to PNG', icon: 'M4 4h16v16H4zm2 2v9.5l3.5-3.5 3 3 2.5-2.5 3 3V6zm9 1.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5z' },
    { id: 'icons', name: 'Inventory icons', sub: 'Batch to square PNG / WEBP for ox_inventory', icon: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z' },
    { id: 'vehicle', name: 'Addon vehicle', sub: 'dlc.rpf to a FiveM resource with stream/ and data/', icon: 'M5 11l1.6-4.6A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.4L19 11a2 2 0 0 1 2 2v4h-2v2h-3v-2H8v2H5v-2H3v-4a2 2 0 0 1 2-2zm2.2 0h9.6l-1.1-3.5H8.3zM6.5 15a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5zm11 0a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5z' },
    { id: 'xml', name: 'Game file ↔ XML', sub: 'ymap, ytyp, ymt, ycd, ynd, rel and more, both ways', icon: 'M8.6 6.6 3.2 12l5.4 5.4 1.4-1.4-4-4 4-4zm6.8 0L14 8l4 4-4 4 1.4 1.4 5.4-5.4z' },
    { id: 'nui', name: 'NUI media', sub: 'Loading screen video, UI sounds and images, sized for CEF', icon: 'M4 5h16v11H4zm-1 13h18v2H3zm7-10v5l4.5-2.5z' },
    { id: 'font', name: 'Font', sub: "TTF / OTF to subsetted WOFF2, like the kit's Rajdhani", icon: 'M9.6 4h4.8L20 20h-3.2l-1.3-4H8.5l-1.3 4H4zm-.2 9h5.2L12 6.2z' },
  ];

  function preview(id: string): void {
    const s = sound.sounds.find((x) => x.id === id);

    player?.pause();

    if (!s || playing === id) {
      playing = '';
      return;
    }

    player = new Audio(api.mediaUrl(s.path));
    playing = id;
    player.onended = () => (playing = '');
    player.onerror = () => {
      playing = '';
      flash('This file cannot be previewed here', true);
    };
    void player.play().catch(() => (playing = ''));
  }

  async function addFiles(): Promise<void> {
    await addSounds(await api.pickFiles('audio'));
  }

  async function copySnippet(): Promise<void> {
    await api.copy(playSnippet(sound.bank, sound.soundset, snippetName));
    flash('Copied');
  }

  async function zip(): Promise<void> {
    if (!sound.result) return;

    const out = await api.zipFolder(sound.result.folder);

    await api.showItem(out);
  }

  function onkey(e: KeyboardEvent): void {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void build(folder);
      return;
    }

    if (typing || !sound.sounds.length) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();

      const at = sound.sounds.findIndex((s) => s.id === sound.selected);
      const next = sound.sounds[Math.max(0, Math.min(sound.sounds.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];

      if (next) sound.selected = next.id;
    } else if (e.key === ' ' && picked) {
      e.preventDefault();
      preview(picked.id);
    } else if (e.key === 'F2' && picked) {
      e.preventDefault();
      nameInput?.focus();
      nameInput?.select();
    } else if (e.key === 'Delete' && picked) {
      e.preventDefault();
      removeSound(picked.id);
    }
  }

  function clean(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  }
</script>

<svelte:window onkeydown={onkey} />

<!-- tools -->
<div class="left">
  <div class="nx-panel">
    <div class="nx-head"><h2>FiveM tools</h2></div>
    <div class="nx-pane">
      <div class="nx-list tools">
        {#each TOOLS as t (t.id)}
          <button class="nx-li" class:sel={t.id === 'sound'} disabled={t.id !== 'sound'} title={t.id === 'sound' ? '' : 'Not built yet'}>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d={t.icon} /></svg><span class="name">{t.name}<em>{t.sub}</em></span>
          </button>
        {/each}
      </div>
    </div>
  </div>
</div>

<!-- sounds -->
<div class="mid">
  <div class="nx-panel" style="flex:1;min-height:0">
    <div class="nx-head"><h2>Sound resource <small>{sound.sounds.length} sound{sound.sounds.length === 1 ? '' : 's'}</small></h2><p>Native GTA audio · plays with PlaySoundFromEntity and PlaySoundFrontend</p></div>
    <div class="nx-pane">
      <div class="drop">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5.5h16V14" /></svg>
        <div><b>Drop audio files</b><small>MP3, WAV, OGG, FLAC, M4A or a video. Each file becomes one sound.</small></div>
        <button class="nx-btn sm" onclick={addFiles}>Add files</button>
      </div>
      {#if sound.sounds.length}
        <table class="tbl">
          <thead><tr><th style="width:2.6rem"></th><th style="width:30%">Sound name</th><th>From</th><th>Length</th><th>Channels</th><th style="width:20%">Volume</th></tr></thead>
          <tbody>
            {#each sound.sounds as s (s.id)}
              {@const sel = s.id === sound.selected}
              <tr class:sel onclick={() => (sound.selected = s.id)}>
                <td><button class="play" aria-label="Preview" onclick={(e) => { e.stopPropagation(); preview(s.id); }}>
                  {#if playing === s.id}<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 6h3.5v12H7zm6.5 0H17v12h-3.5z" /></svg>{:else}<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z" /></svg>{/if}
                </button></td>
                {#if sel}
                  <td><input class="nx-input nxh-mono" class:badname={!SOUND_NAME.test(s.name)} bind:this={nameInput} value={s.name} spellcheck="false" oninput={(e) => { s.name = clean(e.currentTarget.value); e.currentTarget.value = s.name; }} /></td>
                {:else}
                  <td class="m">{s.name}</td>
                {/if}
                <td class="dim">{sound.from[s.id] ?? ''}</td>
                <td class="dim">{shortLength(s.duration)}</td>
                <td class="dim">{s.channels > 1 ? `${channelsName(s.channels)} → mono` : channelsName(s.channels)}</td>
                {#if sel}
                  <td><span class="vol"><input class="nx-slider" type="range" min="0" max="400" step="10" value={s.volume} style="--pct:{s.volume / 4}%" oninput={(e) => (s.volume = Number(e.currentTarget.value))} /><b>{s.volume}</b></span></td>
                {:else}
                  <td class="dim">{s.volume}{s.volume > 200 ? ' · louder' : ''}</td>
                {/if}
              </tr>
            {/each}
          </tbody>
        </table>
        <div class="nx-note">Names are what you pass to the natives: lower case, letters, digits and underscores. Taken from the file name and cleaned up; click one to change it.</div>
      {:else}
        <div class="nx-empty">No sounds yet</div>
      {/if}
    </div>
  </div>
</div>

<!-- resource -->
<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>Resource</h2></div>
    <div class="nx-pane">
      <div class="fld"><span>Resource name</span><input class="nx-input nxh-mono" bind:value={sound.resource} spellcheck="false" /></div>
      <div class="fld"><span>Sound bank · soundset</span>
        <div class="ops">
          <input class="nx-input nxh-mono" value={sound.bank} spellcheck="false" oninput={(e) => { sound.bank = clean(e.currentTarget.value); e.currentTarget.value = sound.bank; }} />
          <input class="nx-input nxh-mono" value={sound.soundset} spellcheck="false" oninput={(e) => { sound.soundset = clean(e.currentTarget.value); e.currentTarget.value = sound.soundset; }} />
        </div>
      </div>
      <div class="fld"><span>Sample rate</span>
        <div class="seg3"><span class="nx-seg">
          {#each [[32000, '32 kHz'], [44100, '44.1 kHz'], [48000, '48 kHz']] as const as [rate, label] (rate)}
            <button class:on={sound.sampleRate === rate} onclick={() => (sound.sampleRate = rate)}>{label}</button>
          {/each}
        </span></div>
      </div>
      <div class="lr">Test command <span class="nx-seg"><button class:on={sound.testCommand} onclick={() => (sound.testCommand = true)}>On</button><button class:on={!sound.testCommand} onclick={() => (sound.testCommand = false)}>Off</button></span></div>
      <div class="nx-sec">It makes</div>
      <div class="tree">{sound.resource || 'resource'}/<br />&nbsp; fxmanifest.lua<br />&nbsp; audiodirectory/{sound.bank}.awc<br />&nbsp; data/{sound.bank}.dat54.rel{#if sound.testCommand}<br />&nbsp; client/test.lua <span>· /testaudio</span>{/if}</div>
      <div class="nx-sec">Play it<button class="nx-btn ghost sm end" onclick={copySnippet}>Copy</button></div>
      <pre class="code"><span class="k">RequestScriptAudioBank</span>(
  <span class="s">'audiodirectory/{sound.bank}'</span>, <span class="k">false</span>)
<span class="k">PlaySoundFromEntity</span>(<span class="k">-1</span>, <span class="s">'{snippetName}'</span>,
  cache.ped, <span class="s">'{sound.soundset}'</span>, <span class="k">false</span>, <span class="k">0</span>)</pre>
      <div class="bottom">
        {#if sound.building}
          <div class="lr">{sound.step} <small>{Math.round(sound.progress * 100)} %</small></div>
        {/if}
        <button class="nx-go" disabled={sound.building || !sound.sounds.length} aria-busy={sound.building} onclick={() => build(folder)}>{#if sound.building}<i class="nx-spin"></i>Building{:else}Build resource{/if}</button>
        <div class="ops"><button class="nx-btn" disabled={!sound.result} onclick={() => sound.result && api.openPath(sound.result.folder)}>Open folder</button><button class="nx-btn" disabled={!sound.result} onclick={zip}>Zip it</button></div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.name}</b>sound</span>
    {:else}
      <span class="nx-ctx is-idle">No sound selected</span>
    {/if}
    <span class="nx-hi" class:dim={sound.sounds.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Space</kbd><span>Preview</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">F2</kbd><span>Rename</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Del</kbd><span>Remove</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!sound.sounds.length}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>Build</span></span>
  </div>
</div>
