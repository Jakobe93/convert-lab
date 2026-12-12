<script lang="ts">
  // The Convert tab, from the approved mockup (docs/mockups/convert.png): the queue, the selected
  // file with its targets and settings, and the output panel.
  import {
    KIND_PLURAL,
    KIND_TAG,
    findTarget,
    formatBytes,
    formatTime,
    qualityName,
    crfFor,
    settingsKey,
    targetGroups,
    targetLine,
    targetSummary,
  } from '../shared/formats';
  import { AUDIO_TARGETS, estimate } from '../shared/estimate';
  import { ONE_PDF, parsePages } from '../shared/pdf';
  import PdfPages from './PdfPages.svelte';
  import { api } from './lib/api';
  import { KIND_FOR, KIND_NAME, channelsName, codecName, folderOf, formatName } from './lib/display';
  import {
    addPaths,
    cancel,
    chips,
    clearFinished,
    combineItems,
    convertReady,
    move,
    queue,
    remove,
    resetSettings,
    retryFailed,
    selectedItem,
    setSetting,
    setTarget,
    visibleItems,
    type Item,
  } from './lib/queue.svelte';
  import { pageCounts } from './lib/pdfpages.svelte';
  import { flash } from './lib/shell.svelte';

  const item = $derived(selectedItem());
  const target = $derived(item ? findTarget(item.kind, item.target) : null);
  const visible = $derived(visibleItems());
  const total = $derived(queue.items.reduce((n, i) => n + i.size, 0));
  const ready = $derived(queue.items.filter((i) => i.state === 'ready').length);
  const done = $derived(queue.items.filter((i) => i.state === 'done').length);
  const failed = $derived(queue.items.filter((i) => i.state === 'failed').length);
  const sameKind = $derived(item ? queue.items.filter((i) => i.kind === item.kind).length : 0);
  const combine = $derived(combineItems());
  const combining = $derived(item?.kind === 'pdf' && item.target === ONE_PDF);
  /** Pages used and pages in all, for This run */
  const combinePages = $derived(combine.reduce((sum, i) => {
    const count = pageCounts[i.path] ?? 0;

    return { used: sum.used + (count > 0 ? parsePages(i.pages, count)?.length ?? 0 : 0), all: sum.all + Math.max(0, count) };
  }, { used: 0, all: 0 }));
  const onlyCombine = $derived(ready > 0 && queue.items.filter((i) => i.state === 'ready').every((i) => i.kind === 'pdf' && i.target === ONE_PDF));
  const badRange = (i: Item) => (pageCounts[i.path] ?? 0) > 0 && parsePages(i.pages, pageCounts[i.path] ?? 0) === null;

  const ANIMATED = ['gif', 'webp-anim', 'apng'];
  const FRAMES = ['frames-png', 'frames-jpg'];

  /** What the video's settings column shows for its target. */
  const videoMode = $derived.by(() => {
    if (!item || item.kind !== 'video') return '';
    if (AUDIO_TARGETS.has(item.target)) return 'audio';
    if (ANIMATED.includes(item.target)) return 'animated';
    if (FRAMES.includes(item.target)) return 'frames';
    if (item.target === 'thumb') return 'thumb';

    return 'video';
  });

  const est = $derived.by(() => {
    if (!item || (item.kind !== 'video' && item.kind !== 'audio')) return null;

    return estimate(item.kind, item.target, item.info, item.settings.video, item.settings.audio);
  });

  const outName = $derived.by(() => {
    if (!item || !target) return '';

    if (combining) {
      const first = combine[0];
      const stem = first ? first.name.slice(0, first.name.length - first.ext.length - 1) : '';

      return `${(queue.combineName || '{name}_combined').replaceAll('{name}', stem)}.pdf`;
    }

    const stem = item.name.slice(0, item.name.length - item.ext.length - 1);
    const name = (queue.output.nameTemplate || '{name}').replaceAll('{name}', stem);

    if (!target.ext) return `${name}${item.target.startsWith('frames-') ? '_frames' : item.target.startsWith('pages-') ? '_pages' : ''}\\`;

    return `${name}.${item.kind === 'font' && item.target === 'sfnt' ? (item.ext === 'otf' ? 'otf' : 'ttf') : target.ext}`;
  });

  /** "mp4 · h.264", "webp · 85", "ogg · 160 kbps": the target and its main setting. */
  function line(i: Item): string {
    if (i.kind === 'pdf' && i.target === ONE_PDF) return `one pdf · ${combine.indexOf(i) + 1} of ${combine.length}`;

    return targetSummary(i.kind, i.target, i.settings).toLowerCase();
  }

  function meta(i: Item): string {
    if (i.state === 'running') return `${Math.round(i.progress * 100)} %`;

    return formatBytes(i.size);
  }

  function stateText(i: Item): string {
    switch (i.state) {
      case 'ready': return 'Ready';
      case 'waiting': return 'Waiting';
      case 'skipped': return 'Skipped';
      default: return '';
    }
  }

  async function addFiles(): Promise<void> {
    await addPaths(await api.pickFiles('any'));
  }

  function onkey(e: KeyboardEvent): void {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void convertReady();
      return;
    }

    if (typing || !visible.length) return;

    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.altKey && item) {
      e.preventDefault();
      move(item.id, e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();

      const at = visible.findIndex((i) => i.id === queue.selected);
      const next = visible[Math.max(0, Math.min(visible.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];

      if (next) queue.selected = next.id;
    } else if (e.key === 'Delete' && item) {
      e.preventDefault();
      remove(item.id);
    }
  }

  async function copyError(): Promise<void> {
    if (!item?.error) return;

    await api.copy(item.error);
    flash('Error copied');
  }

  const pct = (v: number) => `--pct:${v}%`;
</script>

<svelte:window onkeydown={onkey} />

<!-- queue -->
<div class="left">
  <div class="nx-panel">
    <div class="nx-head"><h2>Queue <small>{queue.items.length} file{queue.items.length === 1 ? '' : 's'} · {formatBytes(total)}</small></h2></div>
    <div class="nx-pane">
      <div class="drop">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5.5h16V14" /></svg>
        <div><b>Drop files or folders</b><small>Or paste with Ctrl V. Anything goes, the type is detected.</small></div>
        <button class="nx-btn sm" disabled={queue.adding} onclick={addFiles}>Add files</button>
      </div>
      {#if queue.items.length}
        <div class="nx-chips wrap">
          <button class="nx-chip" class:on={queue.filter === 'all'} onclick={() => (queue.filter = 'all')}>All {queue.items.length}</button>
          {#each chips() as c (c.name)}
            <button class="nx-chip" class:on={queue.filter === c.name} onclick={() => (queue.filter = c.name)}>{c.name} {c.count}</button>
          {/each}
        </div>
        <div class="nx-list q">
          {#each visible as i (i.id)}
            <button class="nx-li" class:sel={i.id === queue.selected} onclick={() => (queue.selected = i.id)}>
              <span class="ty">{KIND_TAG[i.kind]}</span>
              <span class="name">{i.name}<em>→ {line(i)}</em></span>
              <span class="meta">
                {#if i.state === 'done'}
                  <span class="nx-tag ok">Done</span>
                {:else if i.state === 'failed'}
                  <span class="nx-tag bad">Failed</span>
                {:else if i.state === 'running'}
                  {meta(i)}<span class="nx-bar"><i class="base" style="--v:{i.progress}"></i></span>
                {:else}
                  {meta(i)}<span>{stateText(i)}</span>
                {/if}
              </span>
            </button>
          {/each}
        </div>
        <div class="nx-note">{combine.length ? 'One PDF takes the PDFs in queue order. Move one with Alt ↑ ↓.' : 'Failed rows keep their error. Click one to see it, or copy it from Help.'}</div>
      {:else}
        <div class="nx-empty">Nothing in the queue yet</div>
      {/if}
    </div>
  </div>
</div>

<!-- selected file -->
<div class="mid">
  {#if item && target}
    {@const k = settingsKey(item.kind)}
    <div class="nx-panel">
      <div class="nx-pane">
        <div class="fh">
          <div><h1>{item.name}</h1><p>{KIND_NAME[item.kind]} · {formatName(item.ext)} · {folderOf(item.path)}</p></div>
        </div>
        <div class="kv5">
          {#if item.kind === 'video'}
            <div class="nx-stat"><span>Length</span><b class="nx-num">{formatTime(item.info.duration ?? 0)}</b></div>
            <div class="nx-stat"><span>Size</span><b class="nx-num">{item.info.width ?? '—'}<small>× {item.info.height ?? '—'}</small></b></div>
            <div class="nx-stat"><span>Frame rate</span><b class="nx-num">{item.info.fps ? Math.round(item.info.fps * 100) / 100 : '—'}<small>fps</small></b></div>
            <div class="nx-stat"><span>Video</span><b>{codecName(item.info.vcodec)}</b></div>
            <div class="nx-stat"><span>Audio</span><b>{item.info.acodec ? codecName(item.info.acodec) : 'None'}{#if item.info.acodec}<small>{channelsName(item.info.channels)}</small>{/if}</b></div>
          {:else if item.kind === 'audio'}
            <div class="nx-stat"><span>Length</span><b class="nx-num">{formatTime(item.info.duration ?? 0)}</b></div>
            <div class="nx-stat"><span>Sample rate</span><b class="nx-num">{item.info.sampleRate ? item.info.sampleRate / 1000 : '—'}<small>kHz</small></b></div>
            <div class="nx-stat"><span>Channels</span><b>{channelsName(item.info.channels)}</b></div>
            <div class="nx-stat"><span>Codec</span><b>{codecName(item.info.acodec)}</b></div>
            <div class="nx-stat"><span>File size</span><b class="nx-num">{formatBytes(item.size)}</b></div>
          {:else if item.kind === 'image'}
            <div class="nx-stat"><span>Size</span><b class="nx-num">{item.info.width ?? '—'}<small>× {item.info.height ?? '—'}</small></b></div>
            <div class="nx-stat"><span>Format</span><b>{formatName(item.ext)}</b></div>
            <div class="nx-stat"><span>Frames</span><b class="nx-num">{item.info.frames ?? 1}</b></div>
            <div class="nx-stat"><span>File size</span><b class="nx-num">{formatBytes(item.size)}</b></div>
            <div class="nx-stat"><span>Modified</span><b class="nx-num">{new Date(item.modified).toLocaleDateString()}</b></div>
          {:else if item.kind === 'pdf'}
            {@const count = pageCounts[item.path] ?? 0}
            {#if !combining}<div class="nx-stat"><span>Format</span><b>{formatName(item.ext)}</b></div>{/if}
            <div class="nx-stat"><span>Pages</span><b class="nx-num">{count > 0 ? count : '—'}</b></div>
            <div class="nx-stat"><span>File size</span><b class="nx-num">{formatBytes(item.size)}</b></div>
            <div class="nx-stat"><span>Modified</span><b class="nx-num">{new Date(item.modified).toLocaleDateString()}</b></div>
            {#if combining}
              <div class="nx-stat stin"><span>Use pages</span><input class="nx-input nxh-mono" class:bad={badRange(item)} placeholder="All" spellcheck="false" bind:value={item.pages} disabled={item.state === 'running' || item.state === 'waiting'} /></div>
              <div class="nx-stat"><span>In one pdf</span><b class="nx-num">{combine.indexOf(item) + 1}<small>of {combine.length}</small></b></div>
            {/if}
          {:else}
            <div class="nx-stat"><span>Format</span><b>{formatName(item.ext)}</b></div>
            <div class="nx-stat"><span>File size</span><b class="nx-num">{formatBytes(item.size)}</b></div>
            <div class="nx-stat"><span>Modified</span><b class="nx-num">{new Date(item.modified).toLocaleDateString()}</b></div>
          {/if}
        </div>
        {#if item.state === 'failed' && item.error}
          <div class="res bad"><span class="nx-tag bad">Failed</span><pre class="nxh-mono">{item.error}</pre><button class="nx-btn sm" onclick={copyError}>Copy</button></div>
        {:else if item.state === 'done' && item.out}
          <div class="res"><span class="nx-tag ok">Done</span><span class="path nxh-mono">{item.out}{item.outSize ? ` · ${formatBytes(item.outSize)}` : ''}</span><button class="nx-btn sm" onclick={() => item.out && api.showItem(item.out)}>Show</button></div>
        {:else if item.state === 'running' || item.state === 'waiting'}
          <div class="res"><span class="nx-tag cy">{item.state === 'running' ? `${Math.round(item.progress * 100)} %` : 'Waiting'}</span><span class="nx-bar grow"><i class="base" style="--v:{item.progress}"></i></span><button class="nx-btn sm" onclick={() => cancel(item.id)}>Cancel</button></div>
        {/if}
      </div>
    </div>

    <div class="nx-panel" style="flex:1;min-height:0">
      {#if item.kind === 'pdf'}
        <!-- A PDF shows its pages; with One PDF, the pages of every PDF going in -->
        <div class="nx-pane pane2">
          <div class="conv" class:locked={item.state === 'running' || item.state === 'waiting'}>
            <div class="nx-sec">Convert to <small>{KIND_FOR[item.kind]}</small></div>
            <div class="fmt">
              {#each targetGroups(item.kind).flatMap((g) => g.targets) as t (t.id)}
                <button class="nx-chip" class:on={item.target === t.id} onclick={() => setTarget(item, t.id)}>{t.label}{#if t.id === ONE_PDF}<i>all {queue.items.filter((i) => i.kind === 'pdf').length} in queue</i>{:else if t.sub}<i>{t.sub}</i>{/if}</button>
              {/each}
            </div>
            {#if item.target.startsWith('pages-')}
              {@const d = item.settings.doc}
              <span class="nx-sec">Resolution <small>dpi</small></span>
              <div class="nx-chips">
                {#each ['96', '150', '300'] as val (val)}
                  <button class="nx-chip" class:on={d.dpi === val} onclick={() => setSetting(item, 'doc', { dpi: val as typeof d.dpi })}>{val}</button>
                {/each}
              </div>
            {/if}
          </div>
          <PdfPages files={combining ? combine : [item]} combine={combining} selected={item.id} onselect={(id) => (queue.selected = id)} />
        </div>
      {:else}
      <div class="nx-pane">
        <!-- A file that is converting keeps its settings until it is done. -->
        <div class="cols" class:locked={item.state === 'running' || item.state === 'waiting'}>
          <div class="col">
            <div class="nx-sec">Convert to <small>{KIND_FOR[item.kind]}</small></div>
            {#each targetGroups(item.kind) as g (g.name)}
              <div class="grp"><small>{g.name}</small>
                <div class="fmt">
                  {#each g.targets as t (t.id)}
                    <button class="nx-chip" class:on={item.target === t.id} onclick={() => setTarget(item, t.id)}>{t.label}{#if t.sub}<i>{t.sub}</i>{/if}</button>
                  {/each}
                </div>
              </div>
            {/each}
          </div>

          <div class="col">
            <div class="nx-sec">Settings <small>{targetLine(target)}</small>{#if k}<button class="nx-btn ghost sm end" onclick={() => resetSettings(item)}>Reset</button>{/if}</div>

            {#if item.kind === 'video'}
              {@const v = item.settings.video}
              {@const a = item.settings.audio}
              {#if videoMode !== 'audio'}
                <div class="set"><span>Size</span>
                  <div class="nx-chips">
                    {#each [['same', 'Same'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['custom', 'Custom']] as [val, label] (val)}
                      <button class="nx-chip" class:on={v.size === val} onclick={() => setSetting(item, 'video', { size: val as typeof v.size })}>{label}</button>
                    {/each}
                  </div>
                </div>
                {#if v.size === 'custom'}
                  <div class="set"><span>Height<small>Pixels; never scaled up</small></span><input class="nx-input" type="number" min="16" max="4320" value={v.customHeight} onchange={(e) => setSetting(item, 'video', { customHeight: Number(e.currentTarget.value) || 720 })} /></div>
                {/if}
              {/if}
              {#if videoMode !== 'audio' && videoMode !== 'thumb'}
                <div class="set"><span>Frame rate</span>
                  <div class="nx-chips">
                    {#each ['same', '60', '30', '24'] as val (val)}
                      <button class="nx-chip" class:on={v.fps === val} onclick={() => setSetting(item, 'video', { fps: val as typeof v.fps })}>{val === 'same' ? 'Same' : val}</button>
                    {/each}
                  </div>
                </div>
              {/if}
              {#if videoMode === 'video' || item.target === 'webp-anim'}
                <div class="sl">
                  <div class="lab"><span>Quality</span><b>{qualityName(v.quality)}{['avi', 'wmv', 'webp-anim'].includes(item.target) ? '' : ` · CRF ${crfFor(item.target, v.quality)}`}</b></div>
                  <input class="nx-slider" type="range" min="0" max="100" value={v.quality} style={pct(v.quality)} oninput={(e) => setSetting(item, 'video', { quality: Number(e.currentTarget.value) })} />
                  <div class="ends"><span>Smaller file</span><span>Better picture</span></div>
                </div>
              {/if}
              {#if videoMode === 'audio'}
                {@render audioSettings(item, a)}
              {/if}
              {#if videoMode !== 'thumb'}
                <div class="set"><span>Trim<small>Start and end, leave empty for all</small></span>
                  <div class="nx-chips">
                    <input class="nx-input" placeholder="0:00" value={v.trimStart} onchange={(e) => setSetting(item, 'video', { trimStart: e.currentTarget.value })} />
                    <input class="nx-input" placeholder={formatTime(item.info.duration ?? 0)} value={v.trimEnd} onchange={(e) => setSetting(item, 'video', { trimEnd: e.currentTarget.value })} />
                  </div>
                </div>
              {/if}
              {#if videoMode === 'video'}
                <div class="set"><span>Keep audio</span><span class="nx-seg"><button class:on={v.audio} onclick={() => setSetting(item, 'video', { audio: true })}>On</button><button class:on={!v.audio} onclick={() => setSetting(item, 'video', { audio: false })}>Off</button></span></div>
                {#if !['avi', 'wmv'].includes(item.target)}
                  <div class="set"><span>Speed<small>Encoder preset</small></span>
                    <div class="nx-chips">
                      {#each [['fast', 'Fast'], ['balanced', 'Balanced'], ['small', 'Smallest']] as [val, label] (val)}
                        <button class="nx-chip" class:on={v.speed === val} onclick={() => setSetting(item, 'video', { speed: val as typeof v.speed })}>{label}</button>
                      {/each}
                    </div>
                  </div>
                {/if}
              {/if}
            {:else if item.kind === 'audio'}
              {@const a = item.settings.audio}
              {@render audioSettings(item, a)}
              <div class="set"><span>Trim<small>Start and end, leave empty for all</small></span>
                <div class="nx-chips">
                  <input class="nx-input" placeholder="0:00" value={a.trimStart} onchange={(e) => setSetting(item, 'audio', { trimStart: e.currentTarget.value })} />
                  <input class="nx-input" placeholder={formatTime(item.info.duration ?? 0)} value={a.trimEnd} onchange={(e) => setSetting(item, 'audio', { trimEnd: e.currentTarget.value })} />
                </div>
              </div>
            {:else if item.kind === 'image'}
              {@const im = item.settings.image}
              <div class="set"><span>Size</span>
                <div class="nx-chips">
                  {#each [['same', 'Same'], ['75', '75%'], ['50', '50%'], ['25', '25%'], ['custom', 'Custom']] as [val, label] (val)}
                    <button class="nx-chip" class:on={im.size === val} onclick={() => setSetting(item, 'image', { size: val as typeof im.size })}>{label}</button>
                  {/each}
                </div>
              </div>
              {#if im.size === 'custom'}
                <div class="set"><span>Width<small>Pixels; never scaled up</small></span><input class="nx-input" type="number" min="1" max="16384" value={im.customWidth} onchange={(e) => setSetting(item, 'image', { customWidth: Number(e.currentTarget.value) || 1024 })} /></div>
              {/if}
              {#if ['jpg', 'webp', 'avif'].includes(item.target)}
                <div class="sl">
                  <div class="lab"><span>Quality</span><b>{Math.round(im.quality)}</b></div>
                  <input class="nx-slider" type="range" min="1" max="100" value={im.quality} style={pct(im.quality)} oninput={(e) => setSetting(item, 'image', { quality: Number(e.currentTarget.value) })} />
                  <div class="ends"><span>Smaller file</span><span>Better picture</span></div>
                </div>
              {/if}
              {#if item.target === 'jpg' || item.target === 'bmp'}
                <div class="nx-note">{item.target.toUpperCase()} has no transparency: see-through parts turn white.</div>
              {/if}
            {:else if item.kind === 'doc' && item.target === 'pdf'}
              {@const d = item.settings.doc}
              <div class="set"><span>Page size</span><span class="nx-seg"><button class:on={d.page === 'a4'} onclick={() => setSetting(item, 'doc', { page: 'a4' })}>A4</button><button class:on={d.page === 'letter'} onclick={() => setSetting(item, 'doc', { page: 'letter' })}>Letter</button></span></div>
            {:else if item.kind === 'data'}
              {@const dt = item.settings.data}
              <div class="set"><span>Readable layout<small>Indented, one value per line</small></span><span class="nx-seg"><button class:on={dt.pretty} onclick={() => setSetting(item, 'data', { pretty: true })}>On</button><button class:on={!dt.pretty} onclick={() => setSetting(item, 'data', { pretty: false })}>Off</button></span></div>
              {#if item.target === 'csv' || item.target === 'xlsx'}
                <div class="nx-note">A table needs a list of records. Nested values are written as JSON text in their cell.</div>
              {/if}
            {:else if item.kind === 'archive' && item.target !== 'extract'}
              {@const ar = item.settings.archive}
              <div class="set"><span>Compression</span>
                <div class="nx-chips">
                  {#each [['store', 'None'], ['normal', 'Normal'], ['max', 'Most']] as [val, label] (val)}
                    <button class="nx-chip" class:on={ar.level === val} onclick={() => setSetting(item, 'archive', { level: val as typeof ar.level })}>{label}</button>
                  {/each}
                </div>
              </div>
            {:else if item.kind === 'font'}
              {@const f = item.settings.font}
              <div class="set"><span>Keep<small>Characters in the file</small></span>
                <div class="nx-chips">
                  {#each [['all', 'All'], ['latin', 'Latin'], ['custom', 'Custom']] as [val, label] (val)}
                    <button class="nx-chip" class:on={f.subset === val} onclick={() => setSetting(item, 'font', { subset: val as typeof f.subset })}>{label}</button>
                  {/each}
                </div>
              </div>
              {#if f.subset === 'custom'}
                <input class="nx-input wide" placeholder="The characters to keep" value={f.text} oninput={(e) => setSetting(item, 'font', { text: e.currentTarget.value })} />
              {/if}
            {:else}
              <div class="nx-note">Nothing to set for this one.</div>
            {/if}

            {#if est !== null}
              <div class="est"><span>Estimated output</span><b>~ {formatBytes(est)}<small>from {formatBytes(item.size)}</small></b></div>
            {/if}
          </div>
        </div>
      </div>
      {/if}
    </div>
  {:else}
    <div class="nx-panel" style="flex:1"><div class="nx-empty">Drop files on the window to start</div></div>
  {/if}
</div>

{#snippet audioSettings(i: Item, a: Item['settings']['audio'])}
  {#if !['wav', 'flac', 'aiff'].includes(i.target)}
    <div class="set"><span>Bitrate<small>kbps</small></span>
      <div class="nx-chips">
        {#each ['96', '128', '160', '192', '256', '320'] as val (val)}
          <button class="nx-chip" class:on={a.bitrate === val} onclick={() => setSetting(i, 'audio', { bitrate: val as typeof a.bitrate })}>{val}</button>
        {/each}
      </div>
    </div>
  {/if}
  <div class="set"><span>Sample rate</span>
    <div class="nx-chips">
      {#each [['same', 'Same'], ['32000', '32k'], ['44100', '44.1k'], ['48000', '48k']] as [val, label] (val)}
        <button class="nx-chip" class:on={a.sampleRate === val} onclick={() => setSetting(i, 'audio', { sampleRate: val as typeof a.sampleRate })}>{label}</button>
      {/each}
    </div>
  </div>
  <div class="set"><span>Channels</span>
    <div class="nx-chips">
      {#each [['same', 'Same'], ['mono', 'Mono'], ['stereo', 'Stereo']] as [val, label] (val)}
        <button class="nx-chip" class:on={a.channels === val} onclick={() => setSetting(i, 'audio', { channels: val as typeof a.channels })}>{label}</button>
      {/each}
    </div>
  </div>
{/snippet}

<!-- output -->
<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>Output</h2></div>
    <div class="nx-pane">
      <div class="fld"><span>Save to</span>
        <div class="seg3"><span class="nx-seg"><button class:on={queue.output.saveTo === 'source'} onclick={() => (queue.output.saveTo = 'source')}>Next to source</button><button class:on={queue.output.saveTo === 'folder'} onclick={() => (queue.output.saveTo = 'folder')}>Output folder</button></span></div>
      </div>
      <div class="fld"><span>File name</span>
        {#if combining}
          <input class="nx-input nxh-mono" bind:value={queue.combineName} spellcheck="false" />
        {:else}
          <input class="nx-input nxh-mono" bind:value={queue.output.nameTemplate} spellcheck="false" />
        {/if}
        {#if outName}<div class="pv">→ <b>{outName}</b></div>{/if}
      </div>
      <div class="fld"><span>If the file exists</span>
        <div class="seg3"><span class="nx-seg">
          <button class:on={queue.output.exists === 'rename'} onclick={() => (queue.output.exists = 'rename')}>Rename</button>
          <button class:on={queue.output.exists === 'replace'} onclick={() => (queue.output.exists = 'replace')}>Replace</button>
          <button class:on={queue.output.exists === 'skip'} onclick={() => (queue.output.exists = 'skip')}>Skip</button>
        </span></div>
      </div>
      {#if !combining}
      <div class="fld"><span>Apply these settings to</span>
        <div class="seg3"><span class="nx-seg"><button class:on={queue.applyTo === 'file'} onclick={() => (queue.applyTo = 'file')}>This file</button><button class:on={queue.applyTo === 'kind'} onclick={() => (queue.applyTo = 'kind')}>All {item ? KIND_PLURAL[item.kind] : 'of its kind'}{item ? ` · ${sameKind}` : ''}</button></span></div>
      </div>
      {/if}
      <div class="nx-sec">This run</div>
      {#if combining}
        <div class="lr">PDFs to combine <small>{combine.length}</small></div>
        <div class="lr">Pages <small>{combinePages.used} of {combinePages.all}</small></div>
        <div class="lr">Files out <small>1</small></div>
      {:else}
        <div class="lr">Files to convert <small>{ready}</small></div>
        <div class="lr">Done <small>{done}</small></div>
        <div class="lr">Failed <small>{failed}</small></div>
      {/if}
      {#if !combining}
        <div class="lr">Keep metadata <span class="nx-seg"><button class:on={queue.output.keepMetadata} onclick={() => (queue.output.keepMetadata = true)}>On</button><button class:on={!queue.output.keepMetadata} onclick={() => (queue.output.keepMetadata = false)}>Off</button></span></div>
      {/if}
      <div class="bottom">
        <button class="nx-go" disabled={queue.running || !ready} aria-busy={queue.running} onclick={convertReady}>{#if queue.running}<i class="nx-spin"></i>{onlyCombine ? 'Combining' : 'Converting'}{:else if onlyCombine}Combine {ready} PDF{ready === 1 ? '' : 's'}{:else}Convert {ready} file{ready === 1 ? '' : 's'}{/if}</button>
        <div class="ops"><button class="nx-btn" disabled={!done} onclick={clearFinished}>Clear finished</button><button class="nx-btn" disabled={!failed || queue.running} onclick={retryFailed}>Retry failed</button></div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if item}
      <span class="nx-ctx"><b>{item.name}</b>{target ? targetLine(target).split(' · ')[0] : ''}</span>
    {:else}
      <span class="nx-ctx is-idle">No file selected</span>
    {/if}
    <span class="nx-hi" class:dim={queue.items.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi"><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">V</kbd><span>Paste files</span></span>
    {#if item?.kind === 'pdf'}
      <span class="nx-hi" class:dim={queue.items.length < 2}><kbd class="nx-hk">Alt</kbd><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Move</span></span>
      <span class="nx-hi"><kbd class="nx-hk">Space</kbd><span>Read page</span></span>
    {/if}
    <span class="nx-hi" class:dim={!item}><kbd class="nx-hk">Del</kbd><span>Remove</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!ready}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>{onlyCombine ? 'Combine' : 'Convert'}</span></span>
  </div>
</div>
