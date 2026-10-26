<script lang="ts">
  // The update panel over a dimmed screen, as Serverboard's (Panels.svelte, panels.update).
  import { api } from './lib/api';
  import { installUpdate, shell } from './lib/shell.svelte';

  function later(): void {
    if (shell.update?.phase !== 'downloading') shell.update = null;
  }

  function onkey(e: KeyboardEvent): void {
    if (!shell.update) return;
    // The panel has the keyboard while it is open.
    e.stopImmediatePropagation();

    if (e.key === 'Escape') {
      e.preventDefault();
      later();
    }
  }
</script>

<svelte:window onkeydowncapture={onkey} />

{#if shell.update}
  {@const u = shell.update}
  <div class="mdim" role="presentation" onclick={later}></div>
  <section class="dlg nxh nxh-panel" role="dialog" aria-modal="true">
    <div class="nxh-ph"><span><b>Update</b> · Convert Lab</span><span class="nxh-mono">v{u.current} → v{u.version}</span></div>
    <div class="nxh-ib">
      <div class="tt2">Version {u.version} is ready</div>
      {#if u.notes.length}
        <div class="nxh-lbl">What's new</div>
        <div class="notes">{#each u.notes as n, i (i)}<div>{n}</div>{/each}</div>
      {/if}
      {#if u.phase === 'downloading'}
        <div class="nxh-lbl">Downloading · {Math.round(u.progress * 100)}%</div>
        <div class="bar2"><i style="width:{Math.round(u.progress * 100)}%"></i></div>
      {/if}
      {#if u.phase === 'error'}
        <div class="nxh-note warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18h.01" /></svg><span><b>Not installed.</b> {u.error}</span></div>
      {:else}
        <div class="nxh-note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg><span>The app closes, installs the update and opens again. Running conversions stop. Your output folder and the update token stay as they are.</span></div>
      {/if}
    </div>
    <div class="dfoot">
      <button class="nxh-btn" disabled={u.phase === 'downloading'} onclick={later}>Later</button>
      {#if u.phase === 'error'}
        <button class="nxh-go" onclick={() => { void api.open('releases'); shell.update = null; }}>Open download page</button>
      {:else}
        <button class="nxh-go" disabled={u.phase === 'downloading'} onclick={installUpdate}>{u.phase === 'downloading' ? 'Installing…' : 'Install and restart'}</button>
      {/if}
    </div>
  </section>
{/if}
