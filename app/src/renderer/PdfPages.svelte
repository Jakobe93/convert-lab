<script lang="ts">
  // Every page of the PDFs being combined (or of the one PDF selected), grouped by file, and a
  // page opened full size to read. From the approved mockups (docs/mockups/pdf-combine*.png).
  import { parsePages } from '../shared/pdf';
  import { pageCounts, thumbnail } from './lib/pdfpages.svelte';
  import { isTyping } from './lib/keys';
  import type { Item } from './lib/queue.svelte';

  type Props = {
    /** The files in queue order */
    files: Item[];
    combine: boolean;
    selected: string;
    onselect: (id: string) => void;
  };

  let { files, combine, selected, onselect }: Props = $props();

  /** The page picked in the grid, and whether it is open to read */
  let page = $state<{ path: string; n: number } | null>(null);
  let reading = $state(false);
  let big = $state('');
  let body = $state<HTMLDivElement | undefined>();

  const groups = $derived(files.map((f) => {
    const count = pageCounts[f.path] ?? 0;
    const use = count > 0 ? parsePages(f.pages, count) : null;

    return { file: f, count, keep: new Set(use ?? []), used: use?.length ?? 0 };
  }));
  const usedTotal = $derived(groups.reduce((n, g) => n + g.used, 0));
  const allTotal = $derived(groups.reduce((n, g) => n + Math.max(0, g.count), 0));

  /** Where a page lands in the combined PDF; 0 when it is left out. */
  function placeOf(path: string, n: number): number {
    let at = 0;

    for (const g of groups) {
      if (g.file.path === path) return g.keep.has(n) ? at + [...g.keep].indexOf(n) + 1 : 0;

      at += g.used;
    }

    return 0;
  }

  /** Draws a page picture when it scrolls into view. */
  function lazy(node: HTMLElement, [path, n]: [string, number]) {
    const seen = new IntersectionObserver(async (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;

      seen.disconnect();

      const url = await thumbnail(path, n).catch(() => '');

      if (!url) return;

      // A landscape page keeps its shape
      const img = new Image();

      img.onload = () => {
        node.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
        node.style.backgroundImage = `url(${url})`;
        node.classList.add('drawn');
      };
      img.src = url;
    }, { rootMargin: '300px' });

    seen.observe(node);

    return { destroy: () => seen.disconnect() };
  }

  async function open(path: string, n: number): Promise<void> {
    page = { path, n };
    reading = true;
    big = '';

    const width = Math.round((body?.clientHeight ?? 900) * 0.72 * (window.devicePixelRatio || 1));
    const url = await thumbnail(path, n, Math.max(600, width)).catch(() => '');

    if (page?.path === path && page.n === n) big = url;
  }

  function pick(file: Item, n: number): void {
    page = { path: file.path, n };
    onselect(file.id);
  }

  /** Every page in grid order, for ← → while reading. */
  function step(delta: number): void {
    const all = groups.flatMap((g) => Array.from({ length: Math.max(0, g.count) }, (_, i) => ({ path: g.file.path, n: i + 1, id: g.file.id })));
    const at = all.findIndex((p) => p.path === page?.path && p.n === page.n);
    const next = all[at + delta];

    if (!next) return;

    onselect(next.id);
    void open(next.path, next.n);
  }

  function onkey(e: KeyboardEvent): void {
    if (isTyping(e) || e.ctrlKey || e.altKey) return;

    if (reading) {
      if (e.key === 'Escape') {
        e.preventDefault();
        reading = false;
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        step(e.key === 'ArrowRight' ? 1 : -1);
      }

      return;
    }

    if (e.key === ' ') {
      const g = groups.find((x) => x.file.id === selected);

      if (!g || g.count < 1) return;

      e.preventDefault();
      void open(g.file.path, page?.path === g.file.path ? page.n : ([...g.keep][0] ?? 1));
    }
  }

  function countLine(count: number, used: number): string {
    if (count < 0) return 'cannot be read here';
    if (count === 0) return 'reading…';

    return combine ? `${used} of ${count} pages` : `${count} pages`;
  }

  const readFile = $derived(page ? files.find((f) => f.path === page?.path) : undefined);
</script>

<svelte:window onkeydown={onkey} />

{#if reading && page && readFile}
  {@const at = placeOf(page.path, page.n)}
  <div class="viewer">
    <div class="vbar">
      <button class="nx-btn sm" onclick={() => (reading = false)}>Back to pages</button>
      <b>{readFile.name}</b><small>page {page.n} of {pageCounts[page.path] ?? '?'}{combine ? ` · ${at ? `page ${at} of the one pdf` : 'left out'}` : ''}</small>
      <span class="sp"></span>
      <kbd class="nx-key sm">←</kbd><kbd class="nx-key sm">→</kbd><small>page</small><kbd class="nx-key sm">Esc</kbd><small>back</small>
    </div>
    <div class="vbody" bind:this={body}>
      {#if big}<img src={big} alt="Page {page.n}" />{:else}<i class="nx-spin"></i>{/if}
    </div>
  </div>
{:else}
  <div class="nx-sec">Pages <small>{combine ? `${usedTotal} of ${allTotal}` : allTotal} · double-click one to read it</small></div>
  <div class="pages" bind:this={body}>
    {#each groups as g, gi (g.file.id)}
      <div class="pgrp">
        <small>{#if combine}{gi + 1} · {/if}<b>{g.file.name}</b> {countLine(g.count, g.used)}</small>
        {#if g.count > 0}
          <div class="pgrid">
            {#each { length: g.count } as _, i (i)}
              {@const n = i + 1}
              <button class="pt" class:off={combine && !g.keep.has(n)} class:sel={page?.path === g.file.path && page.n === n} onclick={() => pick(g.file, n)} ondblclick={() => open(g.file.path, n)}>
                <span class="pg" use:lazy={[g.file.path, n]}></span>
                <span class="pn">{n}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>
{/if}
