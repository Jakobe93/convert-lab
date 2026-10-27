<script lang="ts">
  // FiveM > Font, from the approved mockup (docs/mockups/fivem-font.png).
  import { formatBytes } from '../../shared/formats';
  import type { FontSubset } from '../../shared/types';
  import { api } from '../lib/api';
  import { browse, isTyping } from '../lib/keys';
  import { SUBSET_TEXT, addFonts, buildFonts, copyCss, font, fontsFolder, removeFont, replan, selectedFont } from '../lib/font.svelte';

  const picked = $derived(selectedFont());
  const outOf = (path: string) => font.outs.find((o) => o.path === path);
  const families = $derived([...new Set(font.fonts.map((f) => f.family))]);
  const glyphsAfter = $derived(picked ? outOf(picked.path)?.glyphs : undefined);
  const sizeAfter = $derived(font.outs.reduce((n, o) => n + o.bytes, 0));
  const sizeBefore = $derived(font.fonts.reduce((n, f) => n + f.size, 0));

  const SUBSETS: [FontSubset, string][] = [['latin-basic', 'Latin basic'], ['latin', 'Latin + symbols'], ['all', 'Everything'], ['custom', 'Custom text']];

  function num(n: number): string {
    return n.toLocaleString('en-US');
  }

  function kb(bytes: number): { n: string; unit: string } {
    const [n = '0', unit = 'B'] = formatBytes(bytes).split(' ');

    return { n, unit };
  }

  async function addFiles(): Promise<void> {
    await addFonts(await api.pickFiles('font'));
  }

  function set<K extends 'format' | 'subset' | 'licence' | 'css'>(key: K, value: (typeof font)[K]): void {
    font[key] = value;
    replan();
  }

  function onkey(e: KeyboardEvent): void {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void buildFonts();
      return;
    }

    if (isTyping(e) || !picked) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      font.selected = browse(font.fonts, font.selected, (f) => f.path, e.key === 'ArrowDown');
      replan();
    } else if (e.key === 'Delete') {
      e.preventDefault();
      removeFont(picked.path);
    }
  }

  const after = $derived(kb(sizeAfter));
  const before = $derived(kb(sizeBefore));
</script>

<svelte:window onkeydown={onkey} />

<div class="mid">
  <div class="nx-panel" style="flex:1;min-height:0">
    <div class="nx-head"><h2>Font {#if font.fonts.length}<small>{families.join(', ')} · {font.fonts.length} weight{font.fonts.length === 1 ? '' : 's'}</small>{/if}</h2><p>TTF / OTF to small WOFF2 files for a resource's web/ folder</p></div>
    <div class="nx-pane">
      <div class="drop">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 14v5.5h16V14" /></svg>
        <div><b>Drop TTF or OTF files</b><small>One family or several. Each weight becomes its own file.</small></div>
        <button class="nx-btn sm" onclick={addFiles}>Add files</button>
      </div>
      {#if font.fonts.length}
        <table class="tbl">
          <thead><tr><th style="width:34%">File</th><th>Weight</th><th class="r">Glyphs</th><th class="r">Size</th></tr></thead>
          <tbody>
            {#each font.fonts as f (f.path)}
              {@const o = outOf(f.path)}
              <tr class:sel={f.path === font.selected} onclick={() => { font.selected = f.path; replan(); }}>
                <td class="m">{f.name}</td>
                <td class="dim">{f.weight} · {f.style}</td>
                <td class="dim r">{num(f.glyphs)}{#if o}<span class="to">→</span>{num(o.glyphs)}{/if}</td>
                <td class="dim r">{formatBytes(f.size)}{#if o}<span class="to">→</span>{formatBytes(o.bytes)}{/if}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="nx-empty">No fonts yet</div>
      {/if}
      <div class="nx-sec">Keep these characters</div>
      <div class="nx-chips">
        {#each SUBSETS as [id, label] (id)}<button class="nx-chip" class:on={font.subset === id} onclick={() => set('subset', id)}>{label}</button>{/each}
      </div>
      {#if font.subset === 'custom'}
        <input class="nx-input wide" placeholder="Type the characters to keep" value={font.text} oninput={(e) => { font.text = e.currentTarget.value; replan(); }} />
      {:else}
        <input class="nx-input wide" value={SUBSET_TEXT[font.subset]} readonly />
      {/if}
      {#if picked}
        <div class="sample" style={font.preview ? `font-family:'${font.preview}',Arial,sans-serif` : ''}>
          <div class="l1" style="font-weight:{picked.weight};font-style:{picked.italic ? 'italic' : 'normal'}">{picked.family} {picked.style} {picked.weight}</div>
          <div class="l2" style="font-style:{picked.italic ? 'italic' : 'normal'}">The quick brown fox jumps over the lazy dog · 0123456789 · $1,250.00</div>
          <div class="l3">Preview uses the subset: a character left out shows in the fallback font</div>
        </div>
      {/if}
    </div>
  </div>
</div>

<div class="right">
  <div class="nx-panel">
    <div class="nx-head"><h2>Output</h2></div>
    <div class="nx-pane">
      <div class="fld"><span>Format</span><div class="seg3"><span class="nx-seg">
        {#each [['woff2', 'WOFF2'], ['woff', 'WOFF'], ['ttf', 'TTF']] as const as [id, label] (id)}<button class:on={font.format === id} onclick={() => set('format', id)}>{label}</button>{/each}
      </span></div></div>
      <div class="fld"><span>File names</span><input class="nx-input nxh-mono" value={font.nameTemplate} spellcheck="false" onchange={(e) => { font.nameTemplate = e.currentTarget.value.trim() || '{family}-{weight}'; replan(); }} /></div>
      <div class="cmp">
        <div class="nx-stat"><span>Glyphs</span><b class="nx-num">{glyphsAfter === undefined ? '—' : num(glyphsAfter)}</b></div>
        <div class="nx-stat"><span>Of</span><b class="nx-num">{picked ? num(picked.glyphs) : '—'}</b></div>
        <div class="nx-stat"><span>Size</span><b class="nx-num">{font.outs.length ? after.n : '—'}{#if font.outs.length}<small>{after.unit}</small>{/if}</b></div>
        <div class="nx-stat"><span>Was</span><b class="nx-num">{font.fonts.length ? before.n : '—'}{#if font.fonts.length}<small>{before.unit}</small>{/if}</b></div>
      </div>
      <div class="lr"><span>Copy the licence file</span><span class="nx-seg"><button class:on={font.licence} onclick={() => set('licence', true)}>On</button><button class:on={!font.licence} onclick={() => set('licence', false)}>Off</button></span></div>
      <div class="lr"><span>Write @font-face CSS</span><span class="nx-seg"><button class:on={font.css} onclick={() => set('css', true)}>On</button><button class:on={!font.css} onclick={() => set('css', false)}>Off</button></span></div>
      <div class="nx-sec">It makes</div>
      <div class="tree">fonts/{#each font.outs as o (o.path)}<br />&nbsp; {o.file}{/each}{#if font.licence && font.fonts[0]}<br />&nbsp; {font.fonts[0].family.replace(/[^A-Za-z0-9]+/g, '')}-LICENSE.txt{/if}{#if font.css}<br />&nbsp; fonts.css <span>· {font.fonts.length} @font-face rule{font.fonts.length === 1 ? '' : 's'}</span>{/if}</div>
      <div class="bottom">
        <button class="nx-go" disabled={font.building || !font.fonts.length} aria-busy={font.building} onclick={buildFonts}>{#if font.building}<i class="nx-spin"></i>Building{:else}Build fonts{/if}</button>
        <div class="ops"><button class="nx-btn" onclick={() => api.openPath(fontsFolder())}>Open folder</button><button class="nx-btn" disabled={!font.fonts.length} onclick={copyCss}>Copy CSS</button></div>
      </div>
    </div>
  </div>
</div>

<div class="hints">
  <div class="nx-hbar">
    {#if picked}
      <span class="nx-ctx"><b>{picked.name}</b>font</span>
    {:else}
      <span class="nx-ctx is-idle">No font selected</span>
    {/if}
    <span class="nx-hi" class:dim={font.fonts.length < 2}><kbd class="nx-hk">↑</kbd><kbd class="nx-hk">↓</kbd><span>Browse</span></span>
    <span class="nx-hi" class:dim={!picked}><kbd class="nx-hk">Del</kbd><span>Remove</span></span>
    <span class="nx-hsep"></span>
    <span class="nx-hi" class:dim={!font.fonts.length}><kbd class="nx-hk">Ctrl</kbd><kbd class="nx-hk">Enter</kbd><span>Build</span></span>
  </div>
</div>
