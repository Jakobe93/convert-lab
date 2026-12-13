<script lang="ts">
  // Tools > Update access: the GitHub token for the private repo's Releases. Made from the update
  // panel's parts and Serverboard's field (ResDialogs.svelte, .fld2).
  import { saveToken, shell } from './lib/shell.svelte';

  let input = $state<HTMLInputElement | undefined>();

  $effect(() => {
    if (shell.token) input?.focus();
  });

  function cancel(): void {
    if (!shell.token?.busy) shell.token = null;
  }

  function onkey(e: KeyboardEvent): void {
    if (!shell.token) return;
    // The panel has the keyboard while it is open.
    e.stopImmediatePropagation();

    if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void saveToken();
    }
  }
</script>

<svelte:window onkeydowncapture={onkey} />

{#if shell.token}
  {@const t = shell.token}
  <div class="mdim" role="presentation" onclick={cancel}></div>
  <section class="dlg nxh nxh-panel" role="dialog" aria-modal="true">
    <div class="nxh-ph"><span><b>Update access</b> · Convert Lab</span><span class="nxh-mono">Jakobe93/convert-lab</span></div>
    <div class="nxh-ib">
      <div class="lead">Updates come from the repo's Releases. A token is only needed while the repo is private: one that can read it.</div>
      <div class="fld2">
        <span class="nxh-lbl">GitHub token</span>
        <input class="nxh-inp nxh-mono" type="password" bind:this={input} bind:value={t.text} placeholder="github_pat_…" spellcheck="false" autocomplete="off" />
        <small>{t.saved ? 'A token is saved. Paste a new one to replace it.' : 'Fine-grained, Contents: Read-only, on Jakobe93/convert-lab only.'}</small>
      </div>
      {#if t.error}
        <div class="nxh-note warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18h.01" /></svg><span><b>Not saved.</b> {t.error}</span></div>
      {:else}
        <div class="nxh-note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg><span>Kept on this PC only, encrypted by Windows. GitHub is asked once to check it before it is saved.</span></div>
      {/if}
    </div>
    <div class="dfoot">
      <button class="nxh-btn" disabled={t.busy} onclick={cancel}>Cancel</button>
      <button class="nxh-go" disabled={t.busy || !t.text.trim()} onclick={saveToken}>{t.busy ? 'Checking…' : 'Save'}</button>
    </div>
  </section>
{/if}
