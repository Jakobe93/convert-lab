<script lang="ts">
  // The Download tab, from the approved mockup (docs/mockups/download.png).
  import { AUDIO_QUALITIES, downloadName, downloadSummary, formatTime, heightsOf, isAudio, qualityAvailable, sectionOf, VIDEO_QUALITIES } from '../shared/download';
  import { formatBytes } from '../shared/formats';
  import type { DownloadFormat } from '../shared/types';
  import { api } from './lib/api';
  import { addLinks, dl, downloadsFolder, linksIn, pending, removeLink, runDownloads, selectedLink, sendToConvert, sizeOf, touched, type LinkItem } from './lib/download.svelte';
  import { browse, isTyping } from './lib/keys';
  import { flash } from './lib/shell.svelte';

  const picked = $derived(selectedLink());
  const ready = $derived(pending());
  const total = $derived(dl.links.reduce((n, l) => n + sizeOf(l), 0));
  const done = $derived(dl.links.filter((l) => l.state === 'done').length);
  const FORMATS: DownloadFormat[] = ['mp4', 'webm', 'mp3', 'm4a'];
  let typed = $state('');

  function status(l: LinkItem): { cls: string; text: string } {
    switch (l.state) {
      case 'reading': return { cls: 'off', text: 'Reading link' };
      case 'done': return { cls: 'ok', text: 'Done' };
      case 'failed': return { cls: 'bad', text: l.error?.split('\n')[0] ?? 'Failed' };
      case 'waiting': return { cls: 'off', text: 'Waiting' };
      case 'skipped': return { cls: 'off', text: 'Skipped' };
      default: return { cls: 'cy', text: 'Ready' };
    }
  }

  /** "46 % · 8.4 MB/s · 0:41 left" */
  function progressLine(l: LinkItem): string {
    const parts = [`${Math.round(l.progress * 100)} %`];

    if (l.speed) parts.push(`${formatBytes(l.speed)}/s`);
    if (l.eta) parts.push(`${formatTime(l.eta)} left`);

    return parts.join(' · ');
  }

  function sizeText(l: LinkItem): string {
    const n = sizeOf(l);

    if (!n) return '—';

    return l.outSize ? formatBytes(n) : `~ ${formatBytes(n)}`;
  }

  function byLine(l: LinkItem): string {
    if (!l.info) return l.url;

    const top = heightsOf(l.info)[0];
    const fps = Math.max(0, ...l.info.videos.filter((v) => v.height === top).map((v) => v.fps));
    const parts = [l.info.channel, l.info.duration ? formatTime(l.info.duration) : '', top ? `up to ${top}p${fps > 30 ? ` ${Math.round(fps)}` : ''}` : ''];

    return parts.filter(Boolean).join(' · ');
  }

  function fileName(l: LinkItem): string {
    const name = downloadName(l.settings.nameTemplate, l.info?.title ?? l.title, l.info?.channel ?? '');

    return `${name.replace(/[<>:"/\\|?*]/g, '_')}.${l.settings.format}`;
  }

  async function add(): Promise<void> {
    const urls = linksIn(typed);

    if (!urls.length) {
      flash('That is not a link', true);
      return;
    }

    typed = '';
    await addLinks(urls);
  }

  function setFormat(l: LinkItem, format: DownloadFormat): void {
    l.settings.format = format;
    touched(l);
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void runDownloads();
      return;
    }

    if (isTyping(e) || !picked) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      dl.selected = browse(dl.links, dl.selected, (l) => l.id, e.key === 'ArrowDown');
    } else if (e.key === 'Enter' && picked.out) {
      e.preventDefault();
      void api.openPath(picked.out);
    } else if (e.key === 'Delete') {
      e.preventDefault();
      removeLink(picked.id);
    }
  }

  const PLAY = 'M8 5v14l11-7z';
</script>

<svelte:window onkeydown={onkey} />

<div class="hist">
  <div class="nx-panel">
    <div class="nx-head"><h2>Download <small>{dl.links.length} link{dl.links.length === 1 ? '' : 's'}{total ? ` · ${formatBytes(total)}` : ''}</small></h2><p>Paste a link from YouTube and most video sites</p></div>
    <div class="nx-pane">
      <div class="paste">
        <input class="nx-input nxh-mono" placeholder="Paste a link, or press Ctrl V anywhere" spellcheck="false" bind:value={typed} onkeydown={(e) => e.key === 'Enter' && void add()} />
        <button class="nx-btn" onclick={add}>Add</button>
      </div>
      {#if dl.links.length}
        <table class="tbl dl">
          <thead><tr><th style="width:8rem"></th><th>Video</th><th>As</th><th class="r">Size</th><th class="r">Status</th></tr></thead>
          <tbody>
            {#each dl.links as l (l.id)}
              {@const t = status(l)}
              <tr class:sel={l.id === dl.selected} onclick={() => (dl.selected = l.id)} ondblclick={() => l.out && api.openPath(l.out)}>
                <td>
                  <div class="thumb">
                    {#if l.thumb}<img src={l.thumb} alt="" />{:else}<svg viewBox="0 0 24 24" fill="currentColor"><path d={PLAY} /></svg>{/if}
                    {#if l.info?.duration}<em>{formatTime(l.info.duration)}</em>{/if}
                  </div>
                </td>
                <td><div class="t"><b>{l.info?.title ?? l.title}</b><small>{l.info ? [l.info.channel, l.info.site].filter(Boolean).join(' · ') : l.url}</small></div></td>
                <td class="dim">{downloadSummary(l.settings)}</td>
                <td class="dim r">{sizeText(l)}</td>
                <td class="r">
                  {#if l.state === 'running'}
                    <div class="prog"><div class="nx-bar"><i class="base" style="--v:{l.progress}"></i></div><small>{progressLine(l)}</small></div>
                  {:else}
                    <span class="nx-tag {t.cls}" title={l.error ?? ''}>{t.text}</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if picked?.error}
          <div class="res bad"><span class="nx-tag bad">Failed</span><pre class="nxh-mono">{picked.error}</pre><button class="nx-btn sm" onclick={() => picked?.error && api.copy(picked.error)}>Copy</button></div>
        {/if}
      {:else}
        <div class="nx-empty">No links yet</div>
      {/if}
      <div class="nx-note">A playlist link adds every video in it. Downloads run two at a time.</div>
    </div>
  </div>
</div>

<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>Selected</h2></div>
    <div class="nx-pane">
      {#if picked}
        {@const s = picked.settings}
        {@const section = picked.info ? sectionOf(s, picked.info.duration) : null}
        <div class="thumb">
          {#if picked.thumb}<img src={picked.thumb} alt="" />{:else}<svg viewBox="0 0 24 24" fill="currentColor"><path d={PLAY} /></svg>{/if}
          {#if picked.info?.duration}<em>{formatTime(picked.info.duration)}</em>{/if}
        </div>
        <div><h3>{picked.info?.title ?? picked.title}</h3><div class="by">{byLine(picked)}</div></div>
        <div class="fld"><span>Download as</span><div class="fmt2">
          {#each FORMATS as f (f)}<button class="nx-chip" class:on={s.format === f} onclick={() => setFormat(picked, f)}>{f.toUpperCase()}</button>{/each}
        </div></div>
        <div class="fld"><span>Quality{isAudio(s.format) ? ' · kbps' : ''}</span><div class="seg3"><span class="nx-seg">
          {#if isAudio(s.format)}
            {#each AUDIO_QUALITIES as q (q)}<button class:on={s.audio === q} onclick={() => { s.audio = q; touched(picked); }}>{q === 'best' ? 'Best' : q}</button>{/each}
          {:else}
            {#each VIDEO_QUALITIES as q (q)}
              {@const can = !picked.info || qualityAvailable(picked.info, q)}
              <button class:on={s.video === q} disabled={!can} title={can ? '' : 'This video is not that big'} onclick={() => { s.video = q; touched(picked); }}>{q === 'best' ? 'Best' : `${q}p`}</button>
            {/each}
          {/if}
        </span></div></div>
        <div class="fld"><span>Part of it <small>optional</small></span><div class="mini">
          <input class="nx-input nxh-mono" class:bad={section === 'bad'} placeholder="Start 0:00" spellcheck="false" bind:value={s.start} oninput={() => touched(picked)} />
          <input class="nx-input nxh-mono" class:bad={section === 'bad'} placeholder={picked.info?.duration ? `End ${formatTime(picked.info.duration)}` : 'End'} spellcheck="false" bind:value={s.end} oninput={() => touched(picked)} />
        </div>
        {#if section === 'bad'}<div class="pv bad">Start has to be before End, inside the video</div>{/if}</div>
        <div class="fld"><span>File name</span><input class="nx-input nxh-mono" spellcheck="false" bind:value={s.nameTemplate} oninput={() => touched(picked)} /><div class="pv">→ <b>{fileName(picked)}</b></div></div>
      {:else}
        <div class="nx-empty">Paste a link to start</div>
      {/if}
      <div class="nx-sec">This run</div>
      <div class="lr">Links <small>{dl.links.length}</small></div>
      <div class="lr">Done <small>{done}</small></div>
      <div class="lr">Saved to <small>{downloadsFolder()}</small></div>
      <div class="bottom">
        <button class="nx-go" disabled={dl.running || !ready.length} aria-busy={dl.running} onclick={runDownloads}>{#if dl.running}<i class="nx-spin"></i>Downloading{:else}Download {ready.length} video{ready.length === 1 ? '' : 's'}{/if}</button>
        <div class="ops">
          <button class="nx-btn" onclick={() => api.openPath(downloadsFolder())}>Open folder</button>
          <button class="nx-btn" disabled={!picked?.out} onclick={() => picked && sendToConvert(picked)}>Send to Convert</button>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.info?.title ?? picked.title}</b>{downloadSummary(picked.settings).toLowerCase()}</span>
    {:else}
      <span class="nx-ctx is-idle">No link selected</span>
    {/if}
    <span class="nx-hi" class:dim={dl.links.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi"><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">V</kbd><span>Paste link</span></span>
    <span class="nx-hi" class:dim={!picked?.out}><kbd class="nx-hk">Enter</kbd><span>Open file</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Del</kbd><span>{picked?.state === 'running' || picked?.state === 'waiting' ? 'Cancel' : 'Remove'}</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!ready.length}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>Download</span></span>
  </div>
</div>
