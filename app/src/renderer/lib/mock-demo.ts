// The render script's states (?demo=convert, ?demo=history, ?demo=sound, ?demo=ytd and so on),
// with the mock backend only. Each fills one screen as its mockup shows it.
import { ONE_PDF } from '../../shared/pdf';
import { addLinks, dl } from './download.svelte';
import { addResources, enh } from './enhanced.svelte';
import { addFonts, font } from './font.svelte';
import { hist, loadHistory } from './history.svelte';
import { addIcons, icons } from './icons.svelte';
import { DEMO_CONVERT, DEMO_FONTS, DEMO_GAME, DEMO_ICONS, DEMO_LINKS, DEMO_NUI, DEMO_PDFS, DEMO_RESOURCES, DEMO_SOUNDS, DEMO_TEXTURES } from './mock';
import { addMedia, nui } from './nui.svelte';
import { addPaths, queue, setSetting, setTarget } from './queue.svelte';
import { addSounds, sound } from './sound.svelte';
import { ui, type ToolId } from './ui.svelte';
import { openPack } from './vehicle.svelte';
import { addGameFiles, xml } from './xml.svelte';
import { addTextures, ytd } from './ytd.svelte';

const KB = 1024;
const MB = 1024 * KB;

async function convert(): Promise<void> {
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
  Object.assign(heic, { state: 'done', progress: 1, out: 'D:\\Converted\\burger_wrap.png', outSize: 5.2 * MB });
  Object.assign(psd, { state: 'running', progress: 0.62 });
  Object.assign(flac, { state: 'waiting' });
  Object.assign(docx, { state: 'failed', error: 'pandoc failed (exit 64): could not read the file' });
}

async function sounds(): Promise<void> {
  await addSounds(DEMO_SOUNDS);
  sound.selected = sound.sounds[1]?.id ?? '';

  const keypad = sound.sounds[1];
  const loud = sound.sounds[4];

  if (keypad) {
    keypad.name = 'keypad_press';
    keypad.volume = 140;
  }
  if (loud) loud.volume = 250;
}

const TOOLS: Partial<Record<ToolId, () => Promise<void>>> = {
  sound: sounds,
  async ytd() {
    await addTextures(DEMO_TEXTURES);
    ytd.name = 'nxt_police_textures';

    const banner = ytd.textures[2];

    if (banner) banner.compression = 'bc7';
  },
  async icons() {
    await addIcons(DEMO_ICONS);
    icons.selected = icons.icons[1]?.id ?? '';
  },
  vehicle: () => openPack('D:\\Mods\\nxtsultan\\dlc.rpf'),
  async xml() {
    await addGameFiles(DEMO_GAME);

    const first = xml.files[0];

    if (first) first.items = 184;
  },
  async nui() {
    await addMedia(DEMO_NUI);

    const [, , , , banner, city] = nui.items;

    if (banner) banner.outSize = 212 * KB;
    if (city) city.outSize = 1.9 * MB;
  },
  async font() {
    await addFonts(DEMO_FONTS);
    font.selected = font.fonts[3]?.path ?? '';
  },
  async enhanced() {
    ui.alchemist = 'C:\\Tools\\Alchemist\\AlchemistCli.exe';
    await addResources(DEMO_RESOURCES);

    const [props, , , , , drift] = enh.resources;

    if (props) {
      Object.assign(props, {
        state: 'done',
        out: `${props.path}\\stream_enhanced`,
        items: 51,
        report: '51 converted · 0 failed · 0 skipped · 2 min 14 s\nnxt-props/stream_enhanced/  42 ydr, 9 ytd\nprop_nxt_toolbox.ydr  relaxed: 2 shader values corrected',
      });
    }
    if (drift) Object.assign(drift, { state: 'failed', error: 'AlchemistCli.exe failed (exit 1):\nsample_drift.yft  could not be read' });
    enh.selected = props?.id ?? '';
  },
};

export async function demo(which: string): Promise<void> {
  if (which === 'convert') return convert();

  if (which === 'pdf') {
    await addPaths(DEMO_PDFS);

    const [first, , handbook] = queue.items;

    if (first) setTarget(first, ONE_PDF);
    if (handbook) handbook.pages = '1-3, 5';
    queue.selected = first?.id ?? '';
    return;
  }

  if (which === 'download') {
    ui.tab = 'download';
    await addLinks(DEMO_LINKS);

    const [first, second, third, fourth] = dl.links;

    if (first) Object.assign(first, { state: 'done', progress: 1 });
    if (second) Object.assign(second, { state: 'running', progress: 0.46, speed: 8.4 * 1024 * 1024, eta: 41 });
    if (third) Object.assign(third, { state: 'waiting', settings: { ...third.settings, format: 'mp3', audio: 192 } });
    if (fourth) fourth.state = 'ready';
    dl.selected = first?.id ?? '';
    return;
  }

  if (which === 'history') {
    ui.tab = 'history';
    await loadHistory();
    hist.selected = hist.entries[0]?.id ?? '';
    return;
  }

  // 'fivem' is the first tool, as before
  const tool = (which === 'fivem' ? 'sound' : which) as ToolId;
  const fill = TOOLS[tool];

  if (!fill) return;

  ui.tab = 'fivem';
  ui.tool = tool;
  await fill();
}
