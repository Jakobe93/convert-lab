<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolVersions } from '../shared/types';
  import ConvertTab from './ConvertTab.svelte';
  import DownloadTab from './DownloadTab.svelte';
  import FivemTab from './FivemTab.svelte';
  import HistoryTab from './HistoryTab.svelte';
  import TitleBar from './TitleBar.svelte';
  import TokenPanel from './TokenPanel.svelte';
  import UpdatePanel from './UpdatePanel.svelte';
  import { api, isMock } from './lib/api';
  import { addLinks, linksIn } from './lib/download.svelte';
  import { addResources } from './lib/enhanced.svelte';
  import { addFonts } from './lib/font.svelte';
  import { loadHistory } from './lib/history.svelte';
  import { addIcons } from './lib/icons.svelte';
  import { isTyping } from './lib/keys';
  import { demo } from './lib/mock-demo';
  import { addMedia } from './lib/nui.svelte';
  import { addPaths, queue } from './lib/queue.svelte';
  import { checkForUpdate, errorText, flash, shell } from './lib/shell.svelte';
  import { addSounds } from './lib/sound.svelte';
  import { ui, type Tab, type ToolId } from './lib/ui.svelte';
  import { addPack } from './lib/vehicle.svelte';
  import { addGameFiles } from './lib/xml.svelte';
  import { addTextures } from './lib/ytd.svelte';

  const TABS: Tab[] = ['convert', 'fivem', 'download', 'history'];

  /** Where files dropped or pasted on each FiveM tool go. */
  const ADD: Record<ToolId, (paths: string[]) => Promise<void>> = {
    sound: addSounds, ytd: addTextures, icons: addIcons, vehicle: addPack, xml: addGameFiles, nui: addMedia, font: addFonts, enhanced: addResources,
  };

  let tools = $state<ToolVersions | null>(null);

  const status = $derived.by(() => {
    const v = `v${shell.version}`;

    if (!tools) return v;
    if (ui.tab === 'fivem') return `${v} · CodeWalker.Core · all local, nothing uploaded`;

    return [v, tools.ffmpeg && `ffmpeg ${tools.ffmpeg}`, tools.magick && `ImageMagick ${tools.magick}`, 'all local, nothing uploaded'].filter(Boolean).join(' · ');
  });

  async function changeFolder(): Promise<void> {
    const s = await api.pickOutFolder();

    ui.outFolder = s.outFolder;
    queue.output.folder = s.outFolder;
  }

  function addTo(paths: string[]): Promise<void> {
    if (ui.tab === 'fivem') return ADD[ui.tool](paths);
    if (ui.tab === 'history' || ui.tab === 'download') ui.tab = 'convert';

    return addPaths(paths);
  }

  function openTab(t: Tab): void {
    ui.tab = t;
    if (t === 'history') void loadHistory();
  }

  function ondragover(e: DragEvent): void {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  }

  function ondrop(e: DragEvent): void {
    e.preventDefault();

    const files = [...(e.dataTransfer?.files ?? [])];

    if (files.length) void addTo(api.pathsOf(files));
    else if (ui.tab === 'download') void addLinks(linksIn(e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || ''));
  }

  async function paste(): Promise<void> {
    try {
      if (ui.tab === 'download') {
        const links = linksIn(await api.clipboardText());

        if (links.length) await addLinks(links);
        else flash('No link on the clipboard');

        return;
      }

      const paths = await api.clipboardFiles();

      if (paths.length) await addTo(paths);
      else flash('No files on the clipboard: copy them in Explorer first');
    } catch (e) {
      flash(errorText(e), true);
    }
  }

  function onkey(e: KeyboardEvent): void {
    if (shell.update || shell.token) return;

    if (isTyping(e)) return;

    if ((e.key === 'q' || e.key === 'e') && !e.ctrlKey && !e.altKey) {
      const at = TABS.indexOf(ui.tab);

      openTab(TABS[(at + (e.key === 'e' ? 1 : TABS.length - 1)) % TABS.length] ?? 'convert');
    } else if (e.ctrlKey && (e.key === 'v' || e.key === 'V')) {
      e.preventDefault();
      void paste();
    }
  }

  onMount(() => {
    window.addEventListener('error', (e) => void api.logError(`window error: ${e.message}`));
    window.addEventListener('unhandledrejection', (e) => void api.logError(`unhandled: ${errorText(e.reason)}`));

    void (async () => {
      shell.version = await api.version();

      const s = await api.getSettings();

      ui.outFolder = s.outFolder;
      ui.gta = s.gta ?? '';
      ui.alchemist = s.alchemist ?? '';
      queue.output.folder = s.outFolder;
      tools = await api.tools();

      const params = new URLSearchParams(location.search);
      const which = params.get('demo');

      if (isMock && which) await demo(which);
      if (!isMock) await checkForUpdate(false);
    })();
  });
</script>

<svelte:window onkeydown={onkey} {ondragover} {ondrop} />

<TitleBar {status} onChangeFolder={changeFolder} />

<div class="root">
  <div class="top">
    <span class="brand">Convert Lab <small>convert-lab</small></span>
    <kbd class="nx-key sm">Q</kbd>
    <button class="nx-mode sm" class:on={ui.tab === 'convert'} onclick={() => openTab('convert')}>Convert</button>
    <button class="nx-mode sm" class:on={ui.tab === 'fivem'} onclick={() => openTab('fivem')}>FiveM</button>
    <button class="nx-mode sm" class:on={ui.tab === 'download'} onclick={() => openTab('download')}>Download</button>
    <button class="nx-mode sm" class:on={ui.tab === 'history'} onclick={() => openTab('history')}>History</button>
    <kbd class="nx-key sm">E</kbd>
    <span class="sp"></span>
    <button class="game" onclick={changeFolder} title="Change the output folder">Output <b>{ui.outFolder}</b></button>
    <button class="nx-btn" onclick={() => api.open('output')}>Open folder</button>
  </div>

  {#if ui.tab === 'convert'}
    <ConvertTab />
  {:else if ui.tab === 'fivem'}
    <FivemTab />
  {:else if ui.tab === 'download'}
    <DownloadTab />
  {:else}
    <HistoryTab />
  {/if}
</div>

<UpdatePanel />
<TokenPanel />
