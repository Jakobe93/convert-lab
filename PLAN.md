# Convert Lab — plan

External Windows desktop app that converts any common file locally (nothing is uploaded), plus
FiveM / GTA V tools. Sibling of animation-lab: same stack, same title bar, same release and
self-update path. Not a FiveM resource; nothing runs in game.

## Decisions

- 2026-10-25, Jakobe: wants an in-house tool instead of conversion websites he cannot trust: "All
  image conversions, video conversions, audio conversions, etc and whatever else there is that can
  be converted", plus GTA / FiveM conversion tools. Pointed at Renewed-Scripts/Audiotool.
- 2026-10-26, Jakobe made `Jakobe93/convert-lab` and said "build": the Convert and FiveM > Sound
  resource mockups (docs/mockups/convert.png, fivem-sound.png) are approved.
- Desktop app, not a web page: GTA formats need CodeWalker (.NET), and big video files need native
  encoders. Electron + Svelte 5 + nxt-ui kit, cwhelper on CodeWalker.Core, as animation-lab.
- Every tool is bundled (ffmpeg, ImageMagick, pandoc, 7-Zip, cwhelper); nothing is downloaded at
  run time and nothing is sent anywhere.
- PDF output: pandoc writes HTML, the app's Chromium prints it. PDF input: pdf.js in a hidden
  window. No LibreOffice (too big to bundle) and no LaTeX.
- GPL-3.0, as Audiotool and the GPL ffmpeg build.

## Built (0.1.0)

- Shell: title bar with Tools / Help, error log, updates from the private repo's Releases with a
  pasted token (animation-lab's code).
- Convert tab, every kind in the README's table. Queue with drop, paste and folders; per-file
  target and settings; apply to every file of a kind; two jobs at a time; cancel; temp name then
  rename; never overwrites the source; errors kept on the row.
- FiveM > Sound resource: Audiotool's pipeline (mono 16-bit PCM padded to 8192-byte blocks,
  SimpleSound per file + one SoundSet, `scripted_louder` above volume 200), resource folder with
  fxmanifest and an optional /testaudio.
- A history file (`%APPDATA%\Convert Lab\history.jsonl`) is written for the History tab.

## Next (mockups made, waiting for approval)

| Screen | Mockup |
|---|---|
| History tab | docs/mockups/history.png |
| FiveM > Texture dictionary (images to .ytd, .ytd to PNG) | docs/mockups/fivem-ytd.png |
| FiveM > Inventory icons (square PNG / WEBP for ox_inventory) | docs/mockups/fivem-icons.png |
| FiveM > Addon vehicle (dlc.rpf to a resource) | docs/mockups/fivem-vehicle.png |
| FiveM > Game file to XML and back (ymap, ytyp, ymt, ycd, ynd, ynv, rel, awc) | docs/mockups/fivem-xml.png |
| FiveM > NUI media (loading screen video, UI sounds and images sized for CEF) | docs/mockups/fivem-nui.png |
| FiveM > Font (subsetted WOFF2) | docs/mockups/fivem-font.png |

Texture dictionaries need texconv (DirectXTex, MIT) bundled for DDS / BC encoding.

## Open

- `[VERIFY]` Sound resource in game: the bank loads, every sound plays, and what the volume value
  means (Audiotool's default 200; its unit is not documented).
- `[VERIFY]` Long sounds: the streamed AWC layout (over ~12 MB of PCM) is not built; the tool
  refuses them with a message.
- `[VERIFY]` ImageMagick portable reads HEIC, JPEG XL and DDS on Windows (CI only tests the common
  formats and SVG).
