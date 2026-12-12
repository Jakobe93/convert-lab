<script lang="ts">
  // The History tab, from the approved mockup (docs/mockups/history.png).
  import { onMount } from 'svelte';
  import { KEEP_DAYS, crfFor, formatBytes, qualityName } from '../shared/formats';
  import { qualityName as downloadQuality } from '../shared/download';
  import type { HistoryEntry } from '../shared/types';
  import { api } from './lib/api';
  import { CHIPS, convertAgain, hist, loadHistory, matches, removeEntry, took, visible, when } from './lib/history.svelte';
  import { browse, isTyping } from './lib/keys';
  import { flash } from './lib/shell.svelte';

  const list = $derived(visible());
  const picked = $derived(hist.entries.find((e) => e.id === hist.selected));
  let search = $state<HTMLInputElement | undefined>();

  onMount(() => void loadHistory());

  function tag(e: HistoryEntry): { cls: string; text: string } {
    switch (e.state) {
      case 'done': return { cls: 'ok', text: 'Done' };
      case 'failed': return { cls: 'bad', text: 'Failed' };
      case 'cancelled': return { cls: 'off', text: 'Cancelled' };
      default: return { cls: 'off', text: 'Skipped' };
    }
  }

  function big(bytes: number | undefined): { n: string; unit: string } {
    if (!bytes) return { n: '—', unit: '' };

    const [n = '0', unit = ''] = formatBytes(bytes).split(' ');

    return { n, unit };
  }

  const canRedo = (e: HistoryEntry) => (e.kind === 'download' ? Boolean(e.download) : e.kind !== 'fivem' && Boolean(e.target));

  /** The settings that mattered for this entry, as label / value pairs. */
  function used(e: HistoryEntry): [string, string][] {
    const s = e.settings;
    const rows: [string, string][] = [];

    if (s && e.kind === 'video') {
      const v = s.video;

      rows.push(['Size', v.size === 'same' ? 'Same' : v.size === 'custom' ? `${v.customHeight} px high` : `${v.size}p`]);
      rows.push(['Frame rate', v.fps === 'same' ? 'Same' : `${v.fps} fps`]);
      rows.push(['Quality', e.target ? `${qualityName(v.quality)} · CRF ${crfFor(e.target, v.quality)}` : qualityName(v.quality)]);
      rows.push(['Trim', v.trimStart || v.trimEnd ? `${v.trimStart || '0:00'} to ${v.trimEnd || 'end'}` : 'Whole clip']);
      rows.push(['Audio', v.audio ? 'Kept' : 'Removed']);
      rows.push(['Speed', v.speed === 'small' ? 'Smallest' : v.speed === 'fast' ? 'Fast' : 'Balanced']);
    } else if (s && e.kind === 'audio') {
      const a = s.audio;

      rows.push(['Bitrate', `${a.bitrate} kbps`]);
      rows.push(['Sample rate', a.sampleRate === 'same' ? 'Same' : `${Number(a.sampleRate) / 1000} kHz`]);
      rows.push(['Channels', a.channels === 'same' ? 'Same' : a.channels === 'mono' ? 'Mono' : 'Stereo']);
    } else if (s && e.kind === 'image') {
      const im = s.image;

      rows.push(['Size', im.size === 'same' ? 'Same' : im.size === 'custom' ? `${im.customWidth} px wide` : `${im.size}%`]);
      rows.push(['Quality', String(im.quality)]);
    } else if (s && e.kind === 'font') {
      rows.push(['Characters', s.font.subset === 'all' ? 'All' : s.font.subset === 'latin' ? 'Latin' : 'Custom']);
    } else if (e.download) {
      const d = e.download;

      rows.push(['As', d.format.toUpperCase()]);
      rows.push(['Quality', downloadQuality(d)]);
      rows.push(['Part', d.start || d.end ? `${d.start || '0:00'} to ${d.end || 'end'}` : 'Whole video']);
    }

    rows.push(['Took', took(e.ms)]);

    return rows;
  }

  async function copySettings(e: HistoryEntry): Promise<void> {
    await api.copy(JSON.stringify(e.download ? { link: e.source, download: e.download } : { target: e.target, settings: e.settings }, null, 2));
    flash('Settings copied');
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      search?.focus();
      return;
    }

    if (e.ctrlKey && (e.key === 'r' || e.key === 'R') && picked) {
      e.preventDefault();
      void convertAgain(picked);
      return;
    }

    if (isTyping(e) || !picked) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      hist.selected = browse(list, hist.selected, (x) => x.id, e.key === 'ArrowDown');
    } else if (e.key === 'Enter' && picked.out) {
      e.preventDefault();
      void api.openPath(picked.out);
    } else if (e.key === 'Delete') {
      e.preventDefault();
      void removeEntry(picked.id);
    }
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="hist">
  <div class="nx-panel">
    <div class="nx-head"><h2>History <small>{hist.entries.length} conversion{hist.entries.length === 1 ? '' : 's'} · kept {KEEP_DAYS} days</small></h2></div>
    <div class="nx-pane">
      <div class="hbar2">
        <label class="nx-search" class:has={hist.search}><input bind:this={search} bind:value={hist.search} placeholder="Search file names" spellcheck="false" /></label>
        <div class="nx-chips">
          {#each CHIPS as c (c)}
            <button class="nx-chip" class:on={hist.filter === c} onclick={() => (hist.filter = c)}>{c} {hist.entries.filter((e) => matches(e, c)).length}</button>
          {/each}
        </div>
      </div>
      {#if list.length}
        <table class="tbl">
          <thead><tr><th style="width:24%">File</th><th>Converted</th><th class="r">Before</th><th class="r">After</th><th>When</th><th class="r">Status</th></tr></thead>
          <tbody>
            {#each list as e (e.id)}
              {@const t = tag(e)}
              <tr class:sel={e.id === hist.selected} onclick={() => (hist.selected = e.id)} ondblclick={() => e.out && api.openPath(e.out)}>
                <td>{e.name}</td>
                <td class="dim">{e.from}<span class="to">→</span>{e.to}</td>
                <td class="dim r">{e.before ? formatBytes(e.before) : '—'}</td>
                <td class="dim r">{e.after ? formatBytes(e.after) : '—'}</td>
                <td class="dim">{when(e.when)}</td>
                <td class="r"><span class="nx-tag {t.cls}" title={e.error ?? ''}>{t.text}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="nx-empty">{hist.entries.length ? 'Nothing matches' : 'Nothing converted yet'}</div>
      {/if}
    </div>
  </div>
</div>

<div class="right">
  <div class="nx-panel">
    {#if picked}
      {@const b = big(picked.before)}
      {@const a = big(picked.after)}
      <div class="nx-head"><h2>{picked.name.replace(/\.[^.]+$/, '')}</h2><p>{picked.from} → {picked.to} · {when(picked.when)}</p></div>
      <div class="nx-pane">
        <div class="nx-stats big2">
          <div class="nx-stat"><span>Before</span><b class="nx-num">{b.n}<small>{b.unit}</small></b></div>
          <div class="nx-stat"><span>After</span><b class="nx-num">{a.n}<small>{a.unit}</small></b></div>
        </div>
        {#if picked.out}<div class="fld"><span>Saved to</span><div class="path">{picked.out}</div></div>{/if}
        <div class="fld"><span>From</span><div class="path">{picked.source}</div></div>
        {#if picked.error}<div class="fld"><span>Error</span><div class="path">{picked.error}</div></div>{/if}
        <div class="nx-sec">Settings used</div>
        <div class="kvl">
          {#each used(picked) as [label, value] (label)}<div>{label} <small>{value}</small></div>{/each}
        </div>
        <div class="bottom">
          <button class="nx-go" disabled={!canRedo(picked)} onclick={() => convertAgain(picked)}>{picked.kind === 'download' ? 'Download again' : 'Convert again'}</button>
          <div class="ops2"><button class="nx-btn" disabled={!picked.out} onclick={() => picked.out && api.openPath(picked.out)}>Open file</button><button class="nx-btn" disabled={!picked.out} onclick={() => picked.out && api.showItem(picked.out)}>Show in folder</button></div>
          <div class="ops2"><button class="nx-btn" disabled={!picked.settings && !picked.download} onclick={() => copySettings(picked)}>Copy settings</button><button class="nx-btn bad" onclick={() => removeEntry(picked.id)}>Remove</button></div>
        </div>
      </div>
    {:else}
      <div class="nx-head"><h2>History</h2></div>
      <div class="nx-empty">Pick a row</div>
    {/if}
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.name}</b>{picked.to.split(' · ')[0]?.toLowerCase()}</span>
    {:else}
      <span class="nx-ctx is-idle">Nothing selected</span>
    {/if}
    <span class="nx-hi" class:dim={list.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi" class:dim={!picked?.out}><kbd class="nx-hk">Enter</kbd><span>Open file</span></span>
    <span class="nx-hi" class:dim={!picked || !canRedo(picked)}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">R</kbd><span>{picked?.kind === 'download' ? 'Download again' : 'Convert again'}</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Del</kbd><span>Remove</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi"><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">F</kbd><span>Search</span></span>
  </div>
</div>
