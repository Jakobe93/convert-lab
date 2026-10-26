<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolVersions } from '../shared/types';
  import ConvertTab from './ConvertTab.svelte';
  import FivemTab from './FivemTab.svelte';
  import TitleBar from './TitleBar.svelte';
  import TokenPanel from './TokenPanel.svelte';
  import UpdatePanel from './UpdatePanel.svelte';
  import { api, isMock } from './lib/api';
  import { DEMO_CONVERT, DEMO_SOUNDS } from './lib/mock';
  import { addPaths, queue, setTarget, setSetting } from './lib/queue.svelte';
  import { checkForUpdate, errorText, flash, shell } from './lib/shell.svelte';
  import { addSounds, sound } from './lib/sound.svelte';

  type Tab = 'convert' | 'fivem';

  const TABS: Tab[] = ['convert', 'fivem'];

  let tab = $state<Tab>('convert');
  let outFolder = $state('');
  let tools = $state<ToolVersions | null>(null);

  const status = $derived.by(() => {
    const v = `v${shell.version}`;

    if (!tools) return v;
    if (tab === 'fivem') return `${v} · CodeWalker.Core · all local, nothing uploaded`;

    return [v, tools.ffmpeg && `ffmpeg ${tools.ffmpeg}`, tools.magick && `ImageMagick ${tools.magick}`, 'all local, nothing uploaded'].filter(Boolean).join(' · ');
  });

  async function changeFolder(): Promise<void> {
    const s = await api.pickOutFolder();

    outFolder = s.outFolder;
    queue.output.folder = s.outFolder;
  }

  function addTo(paths: string[]): Promise<void> {
    return tab === 'fivem' ? addSounds(paths) : addPaths(paths);
  }

  function ondragover(e: DragEvent): void {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  }

  function ondrop(e: DragEvent): void {
    e.preventDefault();

    const files = [...(e.dataTransfer?.files ?? [])];

    if (files.length) void addTo(api.pathsOf(files));
  }

  async function paste(): Promise<void> {
    try {
      const paths = await api.clipboardFiles();

      if (paths.length) await addTo(paths);
      else flash('No files on the clipboard: copy them in Explorer first');
    } catch (e) {
      flash(errorText(e), true);
    }
  }

  function onkey(e: KeyboardEvent): void {
    if (shell.update || shell.token) return;

    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

    if (typing) return;

    if ((e.key === 'q' || e.key === 'e') && !e.ctrlKey && !e.altKey) {
      const at = TABS.indexOf(tab);

      tab = TABS[(at + (e.key === 'e' ? 1 : TABS.length - 1)) % TABS.length] ?? 'convert';
    } else if (e.ctrlKey && (e.key === 'v' || e.key === 'V')) {
      e.preventDefault();
      void paste();
    }
  }

  /** The render script's states (?demo=convert / ?demo=fivem), with the mock backend only. */
  async function demo(which: string): Promise<void> {
    if (which === 'fivem') {
      tab = 'fivem';
      await addSounds(DEMO_SOUNDS);
      sound.selected = sound.sounds[1]?.id ?? '';
      const keypad = sound.sounds[1];
      const loud = sound.sounds[4];

      if (keypad) {
        keypad.name = 'keypad_press';
        keypad.volume = 140;
      }
      if (loud) loud.volume = 250;
      return;
    }

    await addPaths(DEMO_CONVERT);

    const [mov, mkv, heic, psd, flac, docx] = queue.items;

    if (!mov || !mkv || !heic || !psd || !flac || !docx) return;

    setSetting(mov, 'video', { size: '1080', fps: '30' });
    queue.selected = mov.id;
    queue.applyTo = 'file';
    setTarget(heic, 'png');
    setTarget(psd, 'webp');
    setSetting(psd, 'image', { quality: 85 });
    setTarget(flac, 'ogg');
    setSetting(flac, 'audio', { bitrate: '160' });
    queue.applyTo = 'kind';
    Object.assign(heic, { state: 'done', progress: 1, out: 'D:\\Converted\\burger_wrap.png', outSize: 5.2 * 1024 * 1024 });
    Object.assign(psd, { state: 'running', progress: 0.62 });
    Object.assign(flac, { state: 'waiting' });
    Object.assign(docx, { state: 'failed', error: 'pandoc failed (exit 64): could not read the file' });
  }

  onMount(() => {
    window.addEventListener('error', (e) => void api.logError(`window error: ${e.message}`));
    window.addEventListener('unhandledrejection', (e) => void api.logError(`unhandled: ${errorText(e.reason)}`));

    void (async () => {
      shell.version = await api.version();

      const s = await api.getSettings();

      outFolder = s.outFolder;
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
    <button class="nx-mode sm" class:on={tab === 'convert'} onclick={() => (tab = 'convert')}>Convert</button>
    <button class="nx-mode sm" class:on={tab === 'fivem'} onclick={() => (tab = 'fivem')}>FiveM</button>
    <button class="nx-mode sm" disabled title="Not built yet">History</button>
    <kbd class="nx-key sm">E</kbd>
    <span class="sp"></span>
    <button class="game" onclick={changeFolder} title="Change the output folder">Output <b>{outFolder}</b></button>
    <button class="nx-btn" onclick={() => api.open('output')}>Open folder</button>
  </div>

  {#if tab === 'convert'}
    <ConvertTab />
  {:else}
    <FivemTab folder={outFolder} />
  {/if}
</div>

<UpdatePanel />
<TokenPanel />
