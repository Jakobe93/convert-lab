<script lang="ts">
  // The app's own title bar, as Serverboard's (its TitleBar.svelte): the Tools and Help menus,
  // a status line and the window buttons. The window has no Windows frame (main.ts, frame: false).
  import { api } from './lib/api';
  import { ago, checkForUpdate, errorText, flash, openTokenPanel, shell } from './lib/shell.svelte';
  import type { OpenTarget } from '../shared/types';

  let { status, onChangeFolder }: { status: string; onChangeFolder: () => Promise<void> } = $props();

  let menu = $state<'' | 'tools' | 'help'>('');
  let toolsButton = $state<HTMLButtonElement | undefined>();
  let helpButton = $state<HTMLButtonElement | undefined>();

  function run(fn: () => unknown): void {
    menu = '';
    void (async () => {
      try {
        await fn();
      } catch (e) {
        flash(errorText(e), true);
      }
    })();
  }

  async function copyLog(): Promise<void> {
    await api.copyLog();
    flash('Error log copied: paste it into the chat');
  }

  const open = (target: OpenTarget) => () => api.open(target);

  function onkey(e: KeyboardEvent): void {
    if (e.key === 'Escape' && menu) {
      e.stopImmediatePropagation();
      menu = '';
    } else if (e.ctrlKey && e.shiftKey && (e.key === 'l' || e.key === 'L')) {
      e.preventDefault();
      run(copyLog);
    }
  }
</script>

<svelte:window onkeydowncapture={onkey} />

<div class="tbar nxh">
  <span class="tm"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13l-3-3M20 16H7l3 3" /></svg></i>Convert Lab</span>
  <button class="mn" class:on={menu === 'tools'} bind:this={toolsButton} onclick={() => (menu = menu === 'tools' ? '' : 'tools')} onmouseenter={() => menu && (menu = 'tools')}>Tools <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M6 9l6 6 6-6" /></svg></button>
  <button class="mn" class:on={menu === 'help'} bind:this={helpButton} onclick={() => (menu = menu === 'help' ? '' : 'help')} onmouseenter={() => menu && (menu = 'help')}>Help <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M6 9l6 6 6-6" /></svg></button>
  <span class="st" class:msg={shell.flash && !shell.flashBad} class:bad={shell.flashBad && shell.flash}>{shell.flash || status}</span>
  <span class="wc">
    <button aria-label="Minimize" onclick={() => api.minimize()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14" /></svg></button>
    <button aria-label="Maximize" onclick={() => api.toggleMaximize()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="5" width="14" height="14" /></svg></button>
    <button class="x" aria-label="Close" onclick={() => api.close()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
  </span>
</div>

{#if menu}
  <div class="menu-catch" role="presentation" onclick={() => (menu = '')}></div>
{/if}
{#if menu === 'tools'}
  <div class="menu nxh nxh-panel" style="left:{toolsButton?.offsetLeft ?? 0}px" role="menu">
    <button class="mi tall" onclick={() => run(() => checkForUpdate(true))}>
      <span>Check for updates<small>v{shell.version} · {shell.updateChecked ? `last checked ${ago(shell.updateChecked)}` : 'not checked yet'}</small></span><span></span>
    </button>
    <button class="mi" onclick={() => run(() => openTokenPanel())}><span>Update access…</span><span></span></button>
    <div class="sep"></div>
    <button class="mi" onclick={() => run(onChangeFolder)}><span>Change output folder…</span><span></span></button>
    <button class="mi" onclick={() => run(open('output'))}><span>Open output folder</span><span></span></button>
    <div class="sep"></div>
    <button class="mi" onclick={() => run(() => location.reload())}><span>Reload</span><span></span></button>
    <button class="mi" onclick={() => run(() => api.devTools())}><span>Developer tools</span><span></span></button>
  </div>
{:else if menu === 'help'}
  <div class="menu nxh nxh-panel" style="left:{helpButton?.offsetLeft ?? 0}px" role="menu">
    <button class="mi" onclick={() => run(copyLog)}><span>Copy error log</span><span class="nxh-k">Ctrl Shift L</span></button>
    <button class="mi" onclick={() => run(open('log'))}><span>Open log file</span><span></span></button>
    <button class="mi" onclick={() => run(open('logs'))}><span>Open logs folder</span><span></span></button>
    <div class="sep"></div>
    <button class="mi" onclick={() => run(open('releases'))}><span>Releases on GitHub</span><span></span></button>
  </div>
{/if}
