<script lang="ts">
  // FiveM > Legacy to Enhanced, from the approved mockup (docs/mockups/fivem-enhanced.png).
  import { api } from '../lib/api';
  import { addResources, countText, enh, enhancedFolder, escrowed, files, findAlchemist, pendingResources, removeResource, reportOf, runEnhanced, type EnhancedItem } from '../lib/enhanced.svelte';
  import { browse, isTyping } from '../lib/keys';
  import { ui } from '../lib/ui.svelte';

  const picked = $derived(enh.resources.find((r) => r.id === enh.selected));
  const pending = $derived(pendingResources());
  const total = $derived(enh.resources.reduce((n, r) => n + files(r), 0));
  const runFiles = $derived(pending.reduce((n, r) => n + files(r), 0));
  const skipped = $derived(enh.resources.filter((r) => r.state !== 'done').reduce((n, r) => n + r.escrowed, 0));
  const report = $derived((picked?.report ?? picked?.error ?? '').split('\n').filter((l) => l.trim()));

  function tag(r: EnhancedItem): { cls: string; text: string } {
    if (escrowed(r)) return { cls: 'warn', text: 'Escrowed: skipped' };

    switch (r.state) {
      case 'done': return { cls: 'ok', text: 'Converted' };
      case 'failed': return { cls: 'bad', text: 'Failed' };
      case 'running': return { cls: 'cy', text: 'Converting' };
      case 'waiting': return { cls: 'off', text: 'Waiting' };
      default: return { cls: 'cy', text: 'Ready' };
    }
  }

  async function addFolder(): Promise<void> {
    await addResources(await api.pickFiles('folder'));
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void runEnhanced();
      return;
    }

    if (isTyping(e) || !picked) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      enh.selected = browse(enh.resources, enh.selected, (r) => r.id, e.key === 'ArrowDown');
    } else if (e.key === 'Delete') {
      e.preventDefault();
      removeResource(picked.id);
    }
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="mid">
  <div class="nx-panel" style="flex:1;min-height:0">
    <div class="nx-head"><h2>Legacy to Enhanced <small>{enh.resources.length} resource{enh.resources.length === 1 ? '' : 's'} · {total} file{total === 1 ? '' : 's'}</small></h2><p>Models and textures for FiveM on GTAV Enhanced, converted by Cfx's Alchemist</p></div>
    <div class="nx-pane">
      <div class="drop">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5.5h16V14" /></svg>
        <div><b>Drop your resources folder, or single resources</b><small>Only ydr, ytd, yft, ydd and ypt change. Scripts, UI and configs are left as they are.</small></div>
        <button class="nx-btn sm" onclick={addFolder}>Add folder</button>
      </div>
      {#if enh.resources.length}
        <table class="tbl enh">
          <thead><tr><th style="width:30%">Resource</th><th>Models and textures</th><th class="r">Escrowed</th><th class="r">Status</th></tr></thead>
          <tbody>
            {#each enh.resources as r (r.id)}
              {@const t = tag(r)}
              <tr class:sel={r.id === enh.selected} onclick={() => (enh.selected = r.id)}>
                <td class="m">{r.name}</td><td><span class="cnt">{countText(r)}</span></td><td class="dim r">{r.escrowed || '—'}</td><td class="r"><span class="nx-tag {t.cls}" title={r.error ?? ''}>{t.text}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if picked && report.length}
          <div class="nx-sec">Report <small>{picked.name}</small></div>
          <div class="rep">
            {#each report as line, i (i)}
              {@const head = i === 0 ? /^\d+ converted/.exec(line)?.[0] : undefined}
              <span>{#if head}<b>{head}</b>{line.slice(head.length)}{:else}{line}{/if}</span>
            {/each}
          </div>
        {/if}
        <div class="nx-note">Escrowed (paid, protected) files cannot be converted by anyone but their seller: those resources need an Enhanced version from where you bought them.</div>
      {:else}
        <div class="nx-empty">No resources yet</div>
      {/if}
    </div>
  </div>
</div>

<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>Alchemist</h2></div>
    <div class="nx-pane">
      <div class="fld alc">
        <span>AlchemistCli.exe</span>
        <div class="row"><input class="nx-input nxh-mono" value={ui.alchemist} placeholder="Not chosen yet" readonly /><button class="nx-btn sm" onclick={findAlchemist}>Find</button></div>
        {#if ui.alchemist}
          <div class="pv">Found · from the Cfx Portal (portal.cfx.re/downloads)</div>
        {:else}
          <div class="pv bad">Get Alchemist from the Cfx Portal (portal.cfx.re/downloads)</div>
        {/if}
      </div>
      <div class="fld"><span>Mode</span><div class="seg3"><span class="nx-seg"><button class:on={enh.mode === 'convert'} onclick={() => (enh.mode = 'convert')}>Convert</button><button class:on={enh.mode === 'refine'} onclick={() => (enh.mode = 'refine')}>Refine</button></span></div></div>
      <div class="fld">
        <span>Write to</span>
        <div class="seg3"><span class="nx-seg"><button class:on={enh.writeTo === 'beside'} onclick={() => (enh.writeTo = 'beside')}>stream_enhanced</button><button class:on={enh.writeTo === 'folder'} onclick={() => (enh.writeTo = 'folder')}>New folder</button></span></div>
        <div class="pv">{enh.writeTo === 'beside' ? "Beside each resource's stream/: one resource works on both" : `A converted copy of each resource in ${enhancedFolder()}`}</div>
      </div>
      <div class="lr"><span>Relaxed (fix small problems)</span><span class="nx-seg"><button class:on={enh.relaxed} onclick={() => (enh.relaxed = true)}>On</button><button class:on={!enh.relaxed} onclick={() => (enh.relaxed = false)}>Off</button></span></div>
      <div class="nx-sec">This run</div>
      <div class="lr">Resources <small>{pending.length}</small></div>
      <div class="lr">Files <small>{runFiles}</small></div>
      <div class="lr">Escrowed, skipped <small>{skipped}</small></div>
      <div class="bottom">
        <button class="nx-go" disabled={enh.running || !pending.length || !ui.alchemist} aria-busy={enh.running} onclick={runEnhanced}>{#if enh.running}<i class="nx-spin"></i>Converting{:else}Convert {pending.length} resource{pending.length === 1 ? '' : 's'}{/if}</button>
        <div class="ops">
          <button class="nx-btn" onclick={() => (picked?.out ? api.showItem(picked.out) : api.openPath(picked?.path ?? ui.outFolder))}>Open folder</button>
          <button class="nx-btn" disabled={picked?.state !== 'done'} onclick={() => picked && api.openPath(reportOf(picked))}>Open report</button>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.name}</b>{tag(picked).text.toLowerCase()}</span>
    {:else}
      <span class="nx-ctx is-idle">No resource selected</span>
    {/if}
    <span class="nx-hi" class:dim={enh.resources.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Del</kbd><span>Remove</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!pending.length}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>Convert</span></span>
  </div>
</div>
