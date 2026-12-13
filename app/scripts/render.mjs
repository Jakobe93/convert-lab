// Renders the built window with the mock backend into PNGs, to compare with the mockups.
//   node scripts/render.mjs <out dir>
// Needs `npm run build` first. Uses the machine's Playwright + Chromium.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2] ?? '.';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  const file = join('dist/renderer', path === '/' ? 'index.html' : path);

  try {
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});

await new Promise((resolve) => server.listen(5174, resolve));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });

// [file, query, buttons to click (by their text) or keys to press ('key:Space') before the shot]
const shots = [
  ['convert.png', '?demo=convert', []],
  ['convert-failed.png', '?demo=convert', ['server_rules.docx']],
  ['convert-audio.png', '?demo=convert', ['club_mix.flac']],
  ['convert-image.png', '?demo=convert', ['shop_banner.psd']],
  ['convert-empty.png', '', []],
  ['fivem-sound.png', '?demo=fivem', []],
  ['fivem-ytd.png', '?demo=ytd', []],
  ['fivem-icons.png', '?demo=icons', []],
  ['fivem-vehicle.png', '?demo=vehicle', []],
  ['fivem-xml.png', '?demo=xml', []],
  ['fivem-nui.png', '?demo=nui', []],
  ['fivem-font.png', '?demo=font', []],
  ['fivem-enhanced.png', '?demo=enhanced', []],
  ['history.png', '?demo=history', []],
  ['download.png', '?demo=download', []],
  ['pdf-combine.png', '?demo=pdf', []],
  ['pdf-combine-read.png', '?demo=pdf', ['job_handbook.pdf', 'key:Space', 'key:ArrowRight', 'key:ArrowRight', 'key:ArrowRight', 'key:ArrowRight']],
  ['menu-tools.png', '?demo=convert', ['Tools']],
  ['menu-help.png', '?demo=convert', ['Help']],
];

for (const [name, query, clicks] of shots) {
  await page.goto(`http://localhost:5174/${query}`);
  await page.waitForTimeout(700);

  for (const text of clicks) {
    if (text.startsWith('key:')) await page.keyboard.press(text.slice(4));
    else await page.getByRole('button', { name: text, exact: false }).first().click();
    await page.waitForTimeout(250);
  }

  await page.screenshot({ path: join(out, name) });
  console.log('wrote', join(out, name));
}

await browser.close();
server.close();
