<script lang="ts">
  // FiveM > Game file <-> XML, from the approved mockup (docs/mockups/fivem-xml.png).
  import { api } from '../lib/api';
  import { browse, isTyping } from '../lib/keys';
  import { ui } from '../lib/ui.svelte';
  import { addGameFiles, clearFinished, convertible, removeFile, runXml, xml, type XmlItem } from '../lib/xml.svelte';

  const picked = $derived(xml.files.find((f) => f.id === xml.selected));
  const pending = $derived(xml.files.filter((f) => convertible(f) && (f.state === 'ready' || f.state === 'failed')));
  const toXml = $derived(pending.filter((f) => f.direction === 'to-xml').length);
  const toBinary = $derived(pending.filter((f) => f.direction === 'to-binary').length);
  const cannot = $derived(xml.files.filter((f) => !convertible(f)).length);

  function becomes(f: XmlItem): string {
    if (f.direction === 'to-binary') return 'To binary';
    if (f.direction === 'none') return '—';

    return f.name.toLowerCase().endsWith('.awc') && xml.wav ? 'To XML + WAV' : f.name.toLowerCase().endsWith('.ytd') ? 'To XML + DDS' : 'To XML';
  }

  function tag(f: XmlItem): { cls: string; text: string } {
    if (f.problem) return { cls: 'bad', text: f.problem.startsWith('Bad XML') ? f.problem : 'Can\'t convert' };

    switch (f.state) {
      case 'done': return { cls: 'ok', text: 'Done' };
      case 'failed': return { cls: 'bad', text: f.error?.match(/Bad XML · line \d+/)?.[0] ?? 'Failed' };
      case 'running': return { cls: 'cy', text: 'Converting' };
      case 'waiting': return { cls: 'off', text: 'Waiting' };
      case 'skipped': return { cls: 'off', text: 'Skipped' };
      default: return { cls: f.direction === 'to-binary' ? 'cy' : 'ok', text: 'Ready' };
    }
  }

  function outName(f: XmlItem): string {
    if (f.out) return f.out.split(/[\\/]/).pop() ?? f.out;
    if (f.direction === 'to-binary') return f.name.replace(/\.xml$/i, '');

    return `${f.name}.xml`;
  }

  async function addFiles(): Promise<void> {
    await addGameFiles(await api.pickFiles('game'));
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void runXml();
      return;
    }

    if (isTyping(e) || !picked) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      xml.selected = browse(xml.files, xml.selected, (f) => f.id, e.key === 'ArrowDown');
    } else if (e.key === 'Delete') {
      e.preventDefault();
      removeFile(picked.id);
    }
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="mid">
  <div class="nx-panel" style="flex:1;min-height:0">
    <div class="nx-head"><h2>Game file ↔ XML <small>{xml.files.length} file{xml.files.length === 1 ? '' : 's'}</small></h2><p>CodeWalker's XML both ways, without opening CodeWalker</p></div>
    <div class="nx-pane">
      <div class="drop">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5.5h16V14" /></svg>
        <div><b>Drop game files or their .xml</b><small>ymap, ytyp, ymt, ycd, ynd, ynv, rel and awc. The direction is picked from the file.</small></div>
        <button class="nx-btn sm" onclick={addFiles}>Add files</button>
      </div>
      {#if xml.files.length}
        <table class="tbl">
          <thead><tr><th style="width:36%">File</th><th>Type</th><th>Becomes</th><th class="r">Status</th></tr></thead>
          <tbody>
            {#each xml.files as f (f.id)}
              {@const t = tag(f)}
              <tr class:sel={f.id === xml.selected} onclick={() => (xml.selected = f.id)}>
                <td class="m">{f.name}</td><td class="dim">{f.type}</td><td class="dim">{becomes(f)}</td><td class="r"><span class="nx-tag {t.cls}" title={f.error ?? f.problem ?? ''}>{t.text}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if picked?.error}
          <div class="res bad"><span class="nx-tag bad">Failed</span><pre class="nxh-mono">{picked.error}</pre><button class="nx-btn sm" onclick={() => picked?.error && api.copy(picked.error)}>Copy</button></div>
        {/if}
        <div class="nx-note">A file that fails keeps CodeWalker's message on its row, with the line it stopped at.</div>
      {:else}
        <div class="nx-empty">No files yet</div>
      {/if}
    </div>
  </div>
</div>

<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>Output</h2></div>
    <div class="nx-pane">
      <div class="fld"><span>Save to</span><div class="seg3"><span class="nx-seg"><button class:on={xml.saveTo === 'source'} onclick={() => (xml.saveTo = 'source')}>Next to source</button><button class:on={xml.saveTo === 'folder'} onclick={() => (xml.saveTo = 'folder')}>Output folder</button></span></div></div>
      <div class="fld"><span>If the file exists</span><div class="seg3"><span class="nx-seg">
        <button class:on={xml.exists === 'rename'} onclick={() => (xml.exists = 'rename')}>Rename</button>
        <button class:on={xml.exists === 'replace'} onclick={() => (xml.exists = 'replace')}>Replace</button>
        <button class:on={xml.exists === 'skip'} onclick={() => (xml.exists = 'skip')}>Skip</button>
      </span></div></div>
      <div class="lr"><span>Open XML in editor when done</span><span class="nx-seg"><button class:on={xml.openWhenDone} onclick={() => (xml.openWhenDone = true)}>On</button><button class:on={!xml.openWhenDone} onclick={() => (xml.openWhenDone = false)}>Off</button></span></div>
      <div class="lr"><span>AWC: write WAV files too</span><span class="nx-seg"><button class:on={xml.wav} onclick={() => (xml.wav = true)}>On</button><button class:on={!xml.wav} onclick={() => (xml.wav = false)}>Off</button></span></div>
      <div class="nx-sec">This run</div>
      <div class="lr">To XML <small>{toXml}</small></div>
      <div class="lr">To binary <small>{toBinary}</small></div>
      <div class="lr">Can't convert <small>{cannot}</small></div>
      {#if picked}
        <div class="nx-sec">Selected</div>
        <div class="tree">{picked.name}<br />&nbsp; → {outName(picked)}{#if picked.items}&nbsp;<span>· {picked.items} {picked.name.toLowerCase().includes('.ymap') ? 'entities' : 'archetypes'}</span>{/if}</div>
      {/if}
      <div class="bottom">
        <button class="nx-go" disabled={xml.running || !pending.length} aria-busy={xml.running} onclick={runXml}>{#if xml.running}<i class="nx-spin"></i>Converting{:else}Convert {pending.length} file{pending.length === 1 ? '' : 's'}{/if}</button>
        <div class="ops"><button class="nx-btn" disabled={!xml.files.some((f) => f.state === 'done')} onclick={clearFinished}>Clear finished</button><button class="nx-btn" onclick={() => picked?.out ? api.showItem(picked.out) : api.openPath(ui.outFolder)}>Open folder</button></div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.name}</b>{becomes(picked).toLowerCase()}</span>
    {:else}
      <span class="nx-ctx is-idle">No file selected</span>
    {/if}
    <span class="nx-hi" class:dim={xml.files.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Del</kbd><span>Remove</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!pending.length}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>Convert</span></span>
  </div>
</div>
