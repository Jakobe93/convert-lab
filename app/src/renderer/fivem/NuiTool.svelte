<script lang="ts">
  // FiveM > NUI media, from the approved mockup (docs/mockups/fivem-nui.png).
  import { formatBytes } from '../../shared/formats';
  import { LOADSCREEN_BUDGET, budgetFor, estimateNui, imageLine, presetName, soundLine, videoLine } from '../../shared/nui';
  import type { NuiPreset } from '../../shared/types';
  import { api } from '../lib/api';
  import { browse, isTyping } from '../lib/keys';
  import { addMedia, clearFinished, nui, nuiFolder, removeMedia, runNui, setPreset, touched, type NuiItem } from '../lib/nui.svelte';

  const picked = $derived(nui.items.find((i) => i.id === nui.selected));
  const PRESETS: NuiPreset[] = ['video', 'sound', 'image'];

  function after(i: NuiItem): number | null {
    return i.outSize ?? estimateNui(i.preset, i.info, i.video, i.sound);
  }

  const total = $derived(nui.items.reduce((n, i) => n + (after(i) ?? 0), 0));
  const ready = $derived(nui.items.filter((i) => i.state === 'ready' || i.state === 'failed').length);

  function budgetTag(i: NuiItem): { cls: string; text: string } {
    if (i.state === 'failed') return { cls: 'bad', text: 'Failed' };
    if (i.state === 'running') return { cls: 'cy', text: `${Math.round(i.progress * 100)} %` };

    const a = after(i);
    const b = budgetFor(i.preset, i.video, i.info.duration);

    if (a === null) return { cls: 'off', text: i.state === 'waiting' ? 'Waiting' : 'After converting' };

    return a <= b ? { cls: 'ok', text: 'Under budget' } : { cls: 'warn', text: `Over ${formatBytes(b)}` };
  }

  function presetLine(p: NuiPreset, i: NuiItem): string {
    if (p === 'video') return videoLine(i.video);
    if (p === 'sound') return soundLine(i.sound);

    return imageLine(i.image);
  }

  async function addFiles(): Promise<void> {
    await addMedia(await api.pickFiles('media'));
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void runNui();
      return;
    }

    if (isTyping(e) || !picked) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      nui.selected = browse(nui.items, nui.selected, (i) => i.id, e.key === 'ArrowDown');
    } else if (e.key === '1' || e.key === '2' || e.key === '3') {
      setPreset(picked, PRESETS[Number(e.key) - 1] ?? 'video');
    } else if (e.key === 'Delete') {
      e.preventDefault();
      removeMedia(picked.id);
    }
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="mid">
  <div class="nx-panel" style="flex:1;min-height:0">
    <div class="nx-head"><h2>NUI media <small>{nui.items.length} file{nui.items.length === 1 ? '' : 's'} · {formatBytes(total)} out</small></h2><p>Video, sound and images sized for the game's built-in browser (CEF)</p></div>
    <div class="nx-pane">
      <div class="drop">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5.5h16V14" /></svg>
        <div><b>Drop media for a UI or loading screen</b><small>Each file gets the preset that fits its type. Change it per file.</small></div>
        <button class="nx-btn sm" onclick={addFiles}>Add files</button>
      </div>
      {#if picked}
        <div class="nx-sec">Preset <small>{picked.name}</small></div>
        <div class="presets">
          {#each PRESETS as p (p)}
            <button class="pre" class:on={picked.preset === p} onclick={() => setPreset(picked, p)}><b>{presetName(p, p === 'sound' ? picked.info.duration : 0)}</b><small>{presetLine(p, picked)}</small></button>
          {/each}
        </div>
      {/if}
      {#if nui.items.length}
        <table class="tbl">
          <thead><tr><th style="width:30%">File</th><th>Preset</th><th class="r">Before</th><th class="r">After</th><th class="r">Budget</th></tr></thead>
          <tbody>
            {#each nui.items as i (i.id)}
              {@const t = budgetTag(i)}
              {@const a = after(i)}
              <tr class:sel={i.id === nui.selected} onclick={() => (nui.selected = i.id)}>
                <td class="m">{i.name}</td><td class="dim">{presetName(i.preset, i.info.duration)}</td><td class="dim r">{formatBytes(i.size)}</td><td class="dim r">{a === null ? '—' : `${i.outSize ? '' : '~ '}${formatBytes(a)}`}</td><td class="r"><span class="nx-tag {t.cls}" title={i.error ?? ''}>{t.text}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if picked?.error}
          <div class="res bad"><span class="nx-tag bad">Failed</span><pre class="nxh-mono">{picked.error}</pre><button class="nx-btn sm" onclick={() => picked?.error && api.copy(picked.error)}>Copy</button></div>
        {/if}
      {:else}
        <div class="nx-empty">No files yet</div>
      {/if}
    </div>
  </div>
</div>

<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>{picked ? presetName(picked.preset, picked.info.duration) : 'NUI media'}</h2></div>
    <div class="nx-pane">
      {#if picked?.preset === 'video'}
        {@const v = picked.video}
        <div class="fld"><span>Size</span><div class="seg3"><span class="nx-seg">
          {#each [1080, 1440, 720] as const as s (s)}<button class:on={v.size === s} onclick={() => { v.size = s; touched(picked); }}>{s}p</button>{/each}
        </span></div></div>
        <div class="fld"><span>Target size</span><div class="ops">
          <input class="nx-input" value="{v.targetMB} MB" disabled={v.mode !== 'size'} onchange={(e) => { v.targetMB = Math.max(1, parseFloat(e.currentTarget.value) || 40); e.currentTarget.value = `${v.targetMB} MB`; touched(picked); }} />
          <span class="nx-seg"><button class:on={v.mode === 'size'} onclick={() => { v.mode = 'size'; touched(picked); }}>Size</button><button class:on={v.mode === 'quality'} onclick={() => { v.mode = 'quality'; touched(picked); }}>Quality</button></span>
        </div></div>
        <div class="lr"><span>Keep audio</span><span class="nx-seg"><button class:on={v.audio} onclick={() => { v.audio = true; touched(picked); }}>On</button><button class:on={!v.audio} onclick={() => { v.audio = false; touched(picked); }}>Off</button></span></div>
        <div class="lr"><span>Loop seamlessly</span><span class="nx-seg"><button class:on={v.loop} onclick={() => { v.loop = true; touched(picked); }}>On</button><button class:on={!v.loop} onclick={() => { v.loop = false; touched(picked); }}>Off</button></span></div>
      {:else if picked?.preset === 'sound'}
        {@const s = picked.sound}
        <div class="fld"><span>Format</span><div class="seg3"><span class="nx-seg"><button class:on={s.format === 'ogg'} onclick={() => { s.format = 'ogg'; touched(picked); }}>OGG</button><button class:on={s.format === 'mp3'} onclick={() => { s.format = 'mp3'; touched(picked); }}>MP3</button></span></div></div>
        <div class="fld"><span>Channels</span><div class="seg3"><span class="nx-seg"><button class:on={s.channels === 'mono'} onclick={() => { s.channels = 'mono'; touched(picked); }}>Mono</button><button class:on={s.channels === 'stereo'} onclick={() => { s.channels = 'stereo'; touched(picked); }}>Stereo</button></span></div></div>
        <div class="fld"><span>Bitrate</span><div class="seg3"><span class="nx-seg">
          {#each [64, 96, 128, 160, 192] as const as b (b)}<button class:on={s.bitrate === b} onclick={() => { s.bitrate = b; touched(picked); }}>{b}</button>{/each}
        </span></div></div>
      {:else if picked?.preset === 'image'}
        {@const im = picked.image}
        <div class="fld"><span>Format</span><div class="seg3"><span class="nx-seg">
          {#each ['webp', 'png', 'jpg'] as const as f (f)}<button class:on={im.format === f} onclick={() => { im.format = f; touched(picked); }}>{f.toUpperCase()}</button>{/each}
        </span></div></div>
        <div class="fld"><span>Longest side</span><div class="seg3"><span class="nx-seg">
          {#each [[0, 'Same'], [1920, '1920'], [1280, '1280'], [512, '512']] as const as [n, label] (n)}<button class:on={im.longest === n} onclick={() => { im.longest = n; touched(picked); }}>{label}</button>{/each}
        </span></div></div>
        {#if im.format !== 'png'}
          <div class="sl">
            <div class="lab"><span>Quality</span><b>{im.quality}</b></div>
            <input class="nx-slider" type="range" min="1" max="100" value={im.quality} style="--pct:{im.quality}%" oninput={(e) => { im.quality = Number(e.currentTarget.value); touched(picked); }} />
            <div class="ends"><span>Smaller file</span><span>Better picture</span></div>
          </div>
        {/if}
      {/if}
      {#if picked}
        {@const a = after(picked)}
        {@const b = budgetFor(picked.preset, picked.video, picked.info.duration)}
        <div class="nx-sec">Budget</div>
        <div class="budget">
          <div class="lab"><span>This file</span><small>{a === null ? 'after converting' : `${formatBytes(a)} of ${formatBytes(b)}`}</small></div>
          <div class="nx-bar big"><i class="base" style="--v:{a === null ? 0 : Math.min(1, a / b)}"></i></div>
        </div>
        <div class="budget">
          <div class="lab"><span>Whole loading screen</span><small>{formatBytes(total)} of {formatBytes(LOADSCREEN_BUDGET)}</small></div>
          <div class="nx-bar big"><i class="base" style="--v:{Math.min(1, total / LOADSCREEN_BUDGET)}"></i></div>
        </div>
        <div class="nx-note">Everything in a loading screen downloads before a player sees it. Keep the total small.</div>
      {/if}
      <div class="bottom">
        <button class="nx-go" disabled={nui.running || !ready} aria-busy={nui.running} onclick={runNui}>{#if nui.running}<i class="nx-spin"></i>Converting{:else}Convert {ready} file{ready === 1 ? '' : 's'}{/if}</button>
        <div class="ops"><button class="nx-btn" onclick={() => api.openPath(nuiFolder())}>Open folder</button><button class="nx-btn" disabled={!nui.items.some((i) => i.state === 'done')} onclick={clearFinished}>Clear finished</button></div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.name}</b>{picked.preset}</span>
    {:else}
      <span class="nx-ctx is-idle">No file selected</span>
    {/if}
    <span class="nx-hi" class:dim={nui.items.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">1</kbd><kbd class="nx-hk">2</kbd><kbd class="nx-hk">3</kbd><span>Preset</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Del</kbd><span>Remove</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!ready}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>Convert</span></span>
  </div>
</div>
