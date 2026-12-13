<script lang="ts">
  // The FiveM tab: the tools list on the left, the open tool's screens beside it
  // (docs/mockups/fivem-*.png).
  import EnhancedTool from './fivem/EnhancedTool.svelte';
  import FontTool from './fivem/FontTool.svelte';
  import IconsTool from './fivem/IconsTool.svelte';
  import NuiTool from './fivem/NuiTool.svelte';
  import SoundTool from './fivem/SoundTool.svelte';
  import VehicleTool from './fivem/VehicleTool.svelte';
  import XmlTool from './fivem/XmlTool.svelte';
  import YtdTool from './fivem/YtdTool.svelte';
  import { ui, type ToolId } from './lib/ui.svelte';

  const TOOLS: { id: ToolId; name: string; sub: string; icon: string; turn?: boolean }[] = [
    { id: 'sound', name: 'Sound resource', sub: 'Audio to .awc + .dat54.rel, ready to drop in', icon: 'M3 9v6h4l5 4V5L7 9zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z' },
    { id: 'ytd', name: 'Texture dictionary', sub: 'Images to .ytd (DXT / BC7), and .ytd back to PNG', icon: 'M4 4h16v16H4zm2 2v9.5l3.5-3.5 3 3 2.5-2.5 3 3V6zm9 1.5a1.75 1.75 0 1 1 0 3.5 1.75 1.75 0 0 1 0-3.5z' },
    { id: 'icons', name: 'Inventory icons', sub: 'Batch to square PNG / WEBP for ox_inventory', icon: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z' },
    { id: 'vehicle', name: 'Addon vehicle', sub: 'dlc.rpf to a FiveM resource with stream/ and data/', icon: 'M5 11l1.6-4.6A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.4L19 11a2 2 0 0 1 2 2v4h-2v2h-3v-2H8v2H5v-2H3v-4a2 2 0 0 1 2-2zm2.2 0h9.6l-1.1-3.5H8.3zM6.5 15a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5zm11 0a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5z' },
    { id: 'xml', name: 'Game file ↔ XML', sub: 'ymap, ytyp, ymt, ycd, ynd, rel and more, both ways', icon: 'M8.6 6.6 3.2 12l5.4 5.4 1.4-1.4-4-4 4-4zm6.8 0L14 8l4 4-4 4 1.4 1.4 5.4-5.4z' },
    { id: 'nui', name: 'NUI media', sub: 'Loading screen video, UI sounds and images, sized for CEF', icon: 'M4 5h16v11H4zm-1 13h18v2H3zm7-10v5l4.5-2.5z' },
    { id: 'font', name: 'Font', sub: "TTF / OTF to subsetted WOFF2, like the kit's Rajdhani", icon: 'M9.6 4h4.8L20 20h-3.2l-1.3-4H8.5l-1.3 4H4zm-.2 9h5.2L12 6.2z' },
    { id: 'enhanced', name: 'Legacy to Enhanced', sub: 'Streamed assets for FiveM on GTAV Enhanced, with Alchemist', icon: 'M12 3 4 7v6c0 4.4 3.4 7.6 8 8 4.6-.4 8-3.6 8-8V7zm-1 5h2v5.2l2.6-2.6 1.4 1.4-5 5-5-5 1.4-1.4 2.6 2.6z', turn: true },
  ];
</script>

<!-- tools -->
<div class="left">
  <div class="nx-panel">
    <div class="nx-head"><h2>FiveM tools</h2></div>
    <div class="nx-pane">
      <div class="nx-list tools">
        {#each TOOLS as t (t.id)}
          <button class="nx-li" class:sel={t.id === ui.tool} onclick={() => (ui.tool = t.id)}>
            <svg viewBox="0 0 24 24" fill="currentColor"><path d={t.icon} transform={t.turn ? 'rotate(180 12 12)' : undefined} /></svg><span class="name">{t.name}<em>{t.sub}</em></span>
          </button>
        {/each}
      </div>
    </div>
  </div>
</div>

{#if ui.tool === 'sound'}
  <SoundTool />
{:else if ui.tool === 'ytd'}
  <YtdTool />
{:else if ui.tool === 'icons'}
  <IconsTool />
{:else if ui.tool === 'vehicle'}
  <VehicleTool />
{:else if ui.tool === 'xml'}
  <XmlTool />
{:else if ui.tool === 'nui'}
  <NuiTool />
{:else if ui.tool === 'enhanced'}
  <EnhancedTool />
{:else}
  <FontTool />
{/if}
