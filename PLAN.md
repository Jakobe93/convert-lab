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
- 2026-10-27, Jakobe: "Build ALL of it and push!": the History, Texture dictionary, Inventory
  icons, Addon vehicle, Game file to XML, NUI media and Font mockups are approved.
- texconv (DirectXTex, MIT) is bundled for DXT / BC7 encoding; ImageMagick does the reading and
  resizing. Without texconv (Linux) DXT1 / DXT5 come from ImageMagick and BC7 is refused.
- An encrypted dlc.rpf is opened with the keys CodeWalker reads from the GTA V folder; the folder
  is only read, and only asked for when a pack needs it.
- 2026-12-12, Jakobe: the Download tab mockup (docs/mockups/download.png, option A: its own tab,
  not links in the Convert queue) is approved, with the refinements he approved the same day:
  audio bitrates in the Quality row and greyed-out sizes a video does not have, the reason on a
  row that fails, downloads in History with a Download chip, and a Start / End box to download
  part of a video. The playlist link and Send to Convert drawn in it stay.
- 2026-12-12, Jakobe: PDF combining (docs/mockups/pdf-combine.png and pdf-combine-read.png,
  option A: a One PDF target in the Convert tab, with every page shown and a reader) goes in
  0.3.0. A standalone copy he asked for, PDF Combine (one HTML file), was made 2026-12-04 outside
  this repo.
- Downloads use yt-dlp (Unlicense), bundled and updated by the app itself (yt-dlp -U into the
  user's app data, at most once a day): YouTube changes often and an old yt-dlp stops working.
  YouTube needs a JavaScript runtime; the app's own Electron runs as Node for it
  (`ELECTRON_RUN_AS_NODE`), so no Deno is bundled.
- 2026-12-12, Jakobe: FiveM > Legacy to Enhanced (docs/mockups/fivem-enhanced.png): "build it as
  drawn". Streamed models and textures go through Cfx's Alchemist so the server's resources load
  on FiveM for GTAV Enhanced.
- Alchemist is not bundled: Cfx's terms for passing it on are not known. The user downloads it from
  the Cfx Portal (portal.cfx.re/downloads) and points the tool at `AlchemistCli.exe` once.
- By default the converted files go to `stream_enhanced/` beside each resource's `stream/`: FiveM
  on Enhanced loads that folder instead of `stream/`, so one resource works on both games. The
  other choice writes a converted copy of the resource to the output folder's `Enhanced\`.
- A resource with any escrowed file is skipped whole: escrowed files cannot be converted (only
  their seller can), and a `stream_enhanced/` missing them would load without those models.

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

## Built (0.2.0)

Each from its approved mockup (docs/mockups/), rendered with test data in docs/screens/.

| Screen | What it does |
|---|---|
| History tab | 30 days of conversions and builds; search, filter, open, copy settings, Convert again |
| FiveM > Texture dictionary | images to a .ytd (DXT1 / DXT5 / BC7, mipmaps, power of two); a .ytd back to PNGs |
| FiveM > Inventory icons | square PNG / WEBP named by item key, trimmed and padded |
| FiveM > Addon vehicle | dlc.rpf or folder to a resource with stream/, data/, audio/ and its data_file lines |
| FiveM > Game file to XML | CodeWalker XML of ymap, ytyp, ymt, ycd, ynd, ynv, rel, awc, ytd and back |
| FiveM > NUI media | loading screen WEBM, UI sounds, UI images, each against a size budget |
| FiveM > Font | subsetted WOFF2 per weight, fonts.css and the licence file |

Drop and Ctrl V go to whichever FiveM tool is open.

## Built (0.3.0)

| Screen | What it does |
|---|---|
| Download tab | links from YouTube and most video sites (playlists too) to MP4 / WEBM / MP3 / M4A, a quality, an optional Start / End; two at a time with speed and time left; the reason on a row that fails; Send to Convert; in History with Download again |
| Convert > One PDF | every PDF in the queue into one file, in queue order (Alt ↑ ↓), with Use pages per file; every page shown, dimmed when left out; a page opened full size to read |

A PDF in the queue shows its pages whatever its target.

## Built (0.4.0)

| Screen | What it does |
|---|---|
| FiveM > Legacy to Enhanced | a resources folder (or single resources) scanned for ydr / yft / ydd / ypt / ytd in `stream/`; each resource run through AlchemistCli.exe (Convert or Refine, Relaxed On / Off) into `stream_enhanced/` or a new folder; escrowed resources skipped; Alchemist's last lines shown as the report and kept in `Enhanced\<resource>.report.txt` |

## Next

Nothing is waiting for a mockup.

## Open

- `[VERIFY]` Sound resource in game: the bank loads, every sound plays, and what the volume value
  means (Audiotool's default 200; its unit is not documented).
- `[VERIFY]` Long sounds: the streamed AWC layout (over ~12 MB of PCM) is not built; the tool
  refuses them with a message.
- `[VERIFY]` ImageMagick portable reads HEIC, JPEG XL and DDS on Windows (CI only tests the common
  formats and SVG).
- `[VERIFY]` In game: a built .ytd (livery or sprite), a converted addon vehicle (spawns, its
  textures and handling load, its engine sound plays), and a ymap / ytyp round trip streamed.
- `[VERIFY]` An NG-encrypted dlc.rpf opened with the keys from a real GTA V folder (CI only tests
  unencrypted packs it makes itself).
- `[VERIFY]` A real YouTube download on Jakobe's PC. CI downloads from a local web server only:
  GitHub's runners (and the cloud session) are asked by YouTube to sign in. The JavaScript runtime
  (the app's exe as Node) is checked by the self test, and yt-dlp updating itself is untested.
- `[VERIFY]` One PDF on large real PDFs (scanned, hundreds of pages): speed and memory, and the
  page pictures in the Convert tab.
- `[VERIFY]` Legacy to Enhanced has never run the real Alchemist: CI and the cloud session use a
  stand-in that copies files. Untested: Alchemist's output (the progress bar reads "12/51" or
  "23%" in a line, a guess), its first-run terms prompt (the app closes its input so it stops,
  and says to open it once by hand), and whether it writes into a folder that does not exist yet.
- `[VERIFY]` Escrow detection: a file in `stream/` that does not start with `RSC7` is counted as
  escrowed. Not checked on a real escrowed resource.
- `[VERIFY]` A converted resource on FiveM for GTAV Enhanced in game, and the same resource still
  loading on Legacy with its new `stream_enhanced/` beside `stream/`.
- `[VERIFY]` The NUI numbers: the 60 MB loading screen total and the per-file budgets are
  judgement, not FiveM limits; the seamless loop's 0.5 s crossfade on real footage.
