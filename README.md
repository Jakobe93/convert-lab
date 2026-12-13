# convert-lab

Desktop tool that converts files on your own PC: images, video, audio, documents, PDFs, data
files, archives, fonts and subtitles, combines PDFs, downloads videos from a link, plus FiveM
tools (sound resources, texture dictionaries, inventory icons, addon vehicles, game files to XML
and back, NUI media, web fonts, and Legacy resources to GTAV Enhanced with Cfx's Alchemist). Nothing is uploaded anywhere: every conversion runs on tools
bundled inside the app. It is an external app only; nothing in this repo runs in game.

**Version 0.4.1**: the Convert tab (every kind below, and One PDF), the Download tab, the History
tab and eight FiveM tools. See
[PLAN.md](PLAN.md) for the design and what comes next, [docs/mockups/](docs/mockups/) for the
concept screens and [docs/screens/](docs/screens/) for the built app (rendered with test data).

Licence: GPL-3.0. The sound resource pipeline follows Renewed Audiotool (GPL-3.0); the bundled
ffmpeg build is GPL. Files the tool makes are yours to ship anywhere.

![Convert tab](docs/screens/convert.png)

## What it converts

| Kind | Reads | Writes |
|---|---|---|
| Image | png jpg webp avif heic gif bmp tiff tga psd svg ico dds jxl | png jpg webp avif gif bmp tiff tga ico, pdf; size, quality |
| Video | mp4 mov mkv avi webm wmv flv ts m2ts 3gp mpg ogv | mp4 (H.264 / H.265), webm (VP9 / AV1), mkv mov avi wmv flv; gif, animated webp, apng; mp3 wav ogg m4a flac opus; every frame as png / jpg; a thumbnail. Size, frame rate, quality, trim, keep audio, encoder speed |
| Audio | mp3 wav ogg opus flac m4a aac wma aiff amr ac3 | mp3 wav ogg m4a flac opus aac aiff wma; bitrate, sample rate, channels, trim |
| Document | docx odt rtf md html txt epub | pdf docx odt rtf epub md html txt (Markdown from Word keeps its pictures in `<name>_media`) |
| PDF | pdf | every page as png / jpg (96, 150 or 300 dpi), the text as txt; **One PDF**: every PDF in the queue combined into one file |
| Data | json yaml toml xml csv xlsx | json yaml toml xml; csv and xlsx (first sheet) for lists of records |
| Archive | zip 7z rar tar gz tgz bz2 xz | zip 7z tar tar.gz, or unpacked to a folder |
| Font | ttf otf woff woff2 | woff2 woff, desktop ttf / otf; all characters, Latin only, or your own list |
| Subtitles | srt vtt ass ssa | srt vtt ass |

Drop files or whole folders on the window (or paste files copied in Explorer with Ctrl V). Each
file picks its target; **Apply these settings to: All videos** (or images, audio files...) changes
every file of that kind at once. A failed file keeps its error on the row; Copy puts it on the
clipboard. Files are written as `~name.ext` and renamed when finished, so a failed or cancelled
one never leaves half a file under the real name, and the source is never overwritten.

## One PDF

![One PDF](docs/screens/pdf-combine.png)

Drop the PDFs in the Convert queue and pick **One PDF** on any of them: every PDF in the queue goes
into one file, in queue order (Alt ↑ ↓ moves the selected file). Every page of every PDF shows
under its name; **Use pages** takes `1-3, 5` or `10-end` (empty is every page), and pages left
out stay in view, dimmed. Double-click a page or press Space to read it full size, ← → to page
through, Esc to go back. The file is named `{name}_combined` after the first PDF unless you change
it. The pages are copied as they are (pdf-lib), not printed again, so text stays text. A PDF that
is locked against changes cannot be copied from and says so.

![Reading a page](docs/screens/pdf-combine-read.png)

## Download tab

![Download](docs/screens/download.png)

Paste a link (Ctrl V anywhere on the tab, or into the box) from YouTube or most other video sites;
a playlist link adds every video in it. Each link shows its picture, title, channel and length.
Pick **MP4**, **WEBM**, **MP3** or **M4A**, the quality (sizes the video does not have are greyed
out; for MP3 / M4A it is the bitrate), and optionally a **Start / End** to download only part of it.
Files go to `<output folder>\Downloads`, named `{title}` (or `{channel}`) unless you change it.
Downloads run two at a time with their speed and time left; one that cannot be downloaded says
why on its row (private, removed, age-restricted, needs a sign-in). **Send to Convert** puts the
finished file in the Convert queue. Downloads are in History with a **Download** chip and
**Download again**.

It runs yt-dlp, which talks to the site directly (no website in between). YouTube changes often,
so the app keeps its own copy of yt-dlp up to date (it checks at most once a day). YouTube's
terms only allow downloading where YouTube offers it; keep to videos you are allowed to keep.

## History

![History](docs/screens/history.png)

Every conversion and FiveM build is listed for 30 days (`%APPDATA%\Convert Lab\history.jsonl`):
search by file name, filter by kind or Failed, open the file or its folder, copy the settings, or
**Convert again** (Ctrl R), which puts the file back in the Convert queue with the same target and
settings, or **Download again** for a download. FiveM builds and One PDF are listed but are made
again from their own screen.

## FiveM > Sound resource

![Sound resource](docs/screens/fivem-sound.png)

Audio files (or videos) to a drop-in resource with native GTA sounds:

```
nxt-sounds/
  fxmanifest.lua                 data_file AUDIO_WAVEPACK + AUDIO_SOUNDDATA
  audiodirectory/nxt_sounds.awc  the sound bank (ADPCM, mono)
  data/nxt_sounds.dat54.rel      one SimpleSound per file and one SoundSet
  client/test.lua                /testaudio plays them all, /testaudio <name> one (optional)
```

Play one from a script:

```lua
RequestScriptAudioBank('audiodirectory/nxt_sounds', false)
PlaySoundFromEntity(-1, 'keypad_press', cache.ped, 'nxt_soundset', false, 0)
```

Sound names come from the file names, cleaned to lower case, digits and underscores; click one to
rename it. Volume is the sound data's header volume as Renewed Audiotool writes it (default 200;
above 200 the sound uses the `scripted_louder` category) `[VERIFY]` the unit in game. Sounds longer
than about three minutes at 32 kHz need the streamed AWC layout, which is not built yet; the tool
says so instead of writing a broken bank. A resource folder is replaced on every build, and a folder
the tool did not make is never touched.

**Not tested in game yet.** CI builds a bank, reads it back with CodeWalker and checks every sound
and the soundset are in it; hearing it in game is the remaining check.

## FiveM > Texture dictionary

![Texture dictionary](docs/screens/fivem-ytd.png)

Images (any type ImageMagick reads) to one `.ytd` in `stream/`. Each texture is DXT1, DXT5 or BC7:
**Auto** picks DXT1 for images with no see-through pixels and DXT5 for the rest; BC7 is sharper
and bigger. Mipmaps and resizing to a power of two are on by default. Texture names are lower
case, digits and `_`: they are what the game and scripts look up. **Open .ytd** (or dropping a
`.ytd`) saves every texture in it as PNG. Encoding is texconv (DirectXTex), packing is CodeWalker.
`[VERIFY]` in game: a built `.ytd` used by a livery or a script's sprite.

## FiveM > Inventory icons

![Inventory icons](docs/screens/fivem-icons.png)

Item images to square 64, 100, 128 or 256 px PNG or WEBP for `ox_inventory/web/images`: trims
see-through edges, adds padding, keeps or fills the background. Each icon is saved as its item
key, taken from the file name (as it is, or in lower_snake); click one to change it.

## FiveM > Addon vehicle

![Addon vehicle](docs/screens/fivem-vehicle.png)

An addon car's `dlc.rpf` (or its unpacked folder) to a resource:

```
nxt-sultan/
  fxmanifest.lua     files and the data_file lines for each meta found
  stream/            yft, ytd, ydr, ybn...
  data/              vehicles, handling, carcols, carvariations, vehiclelayouts .meta
  audio/             the engine sound's .rel and .awc, when the pack has its own
```

Spawn names come from `vehicles.meta`. A meta the pack does not have is listed as None in pack
and left out. Double-click a meta to open it in your editor. Most dlc.rpf files are not encrypted;
one that is needs the GTA V folder, only to read the game's keys (nothing in it is changed).
`[VERIFY]` in game: the car spawns and its engine sound plays (that one depends on the car's
audioNameHash matching its sound data, so it is flagged Not linked when it does not).

## FiveM > Game file ↔ XML

![Game file to XML](docs/screens/fivem-xml.png)

CodeWalker's XML of ymap, ytyp, ymt, ycd, ynd, ynv, rel, awc, ytd and the other formats CodeWalker
exports, and the same XML back to the game file. The direction comes from the file: `name.ymap`
becomes `name.ymap.xml`, and `name.ymap.xml` becomes `name.ymap`. An `.awc` can write its WAV
files beside the XML and a `.ytd` its DDS files; going back reads that folder. XML that does not
parse is flagged before converting, with the line it stopped at.

## FiveM > NUI media

![NUI media](docs/screens/fivem-nui.png)

Media for a resource's web UI or loading screen, sized for the game's browser (CEF):

| Preset | Makes |
|---|---|
| Loading screen video | WEBM (VP9) at 1080p, 1440p or 720p, to a target size (two-pass) or a quality; audio off by default; a seamless loop (the end crossfades into the start, so it is half a second shorter) |
| UI sound / Loading screen music | OGG or MP3; mono 96 kbps for short UI sounds, stereo 128 kbps for anything over 30 seconds |
| UI image | WEBP, PNG or JPG, longest side 1920 by default |

Each file shows its size against a budget, and the whole set against a loading screen total of
60 MB `[VERIFY]` (a size players will wait for, not a FiveM limit).

## FiveM > Font

![Font](docs/screens/fivem-font.png)

TTF or OTF to small WOFF2 (or WOFF / TTF) for a resource's `web/` folder, one file per weight,
named `{family}-{weight}` (`rajdhani-700.woff2`). Keeps only the characters you pick (basic Latin,
Latin with accents and common symbols, everything, or your own text) and shows the subset in the
preview. Writes `fonts.css` with one `@font-face` per weight, and copies the font's licence file
(`OFL.txt` or `LICENSE*` beside the fonts) as `<Family>-LICENSE.txt`.

## FiveM > Legacy to Enhanced

![Legacy to Enhanced](docs/screens/fivem-enhanced.png)

Makes the server's streamed models and textures work on FiveM for GTAV Enhanced, using Cfx's
**Alchemist**. Alchemist is not inside the app: download it from the Cfx Portal
(portal.cfx.re/downloads), run `AlchemistCli.exe` once yourself to accept its terms, then click
**Find** and choose `AlchemistCli.exe` (or `Alchemist.exe` beside it).

Drop the server's resources folder, or single resources. Every resource with ydr, yft, ydd, ypt
or ytd files in `stream/` is listed with its counts; scripts, UI and configs are never touched.

| Setting | Does |
|---|---|
| Mode | Convert, or Refine (Alchemist's `--refine`) |
| Write to | `stream_enhanced`: the converted files go beside each resource's `stream/`, which FiveM on Enhanced loads instead, so one resource works on both. New folder: a converted copy of each resource in the output folder's `Enhanced\` |
| Relaxed | Alchemist's `--relaxed`: fixes small problems instead of failing |

A resource with escrowed (paid, protected) files is skipped: only its seller can convert those.
The last lines Alchemist printed show as the resource's report; the whole output is kept in
`Enhanced\<resource>.report.txt` (**Open report**).

## How it fits together

```
app/          Electron + Svelte 5 desktop app (nxt-ui kit, the same title bar as animation-lab)
  src/main/engine/   the converters: no Electron, so the tests run them directly
cwhelper/     C# command-line helper on CodeWalker.Core: sound banks, XML both ways, RPF unpacking
third_party/codewalker   pinned git submodule (the commit animation-lab uses)
scripts/bundle-helpers.ps1   downloads and places the bundled tools
```

Bundled tools (`app/helpers`, shipped in the installer, each with its licence):

| Tool | Does |
|---|---|
| ffmpeg + ffprobe (BtbN GPL build) | video, audio, subtitles, reading media details |
| ImageMagick portable Q16-HDRI | images |
| pandoc | documents |
| 7-Zip | archives, Zip it |
| cwhelper (CodeWalker.Core) | the sound bank and sound data, game files to XML and back, .ytd packing, dlc.rpf unpacking |
| texconv (DirectXTex, MIT) | DXT1 / DXT5 / BC7 textures for a .ytd |
| yt-dlp (Unlicense) | the Download tab; the app runs its own updated copy from `%APPDATA%\Convert Lab\yt-dlp`, and its own exe as the JavaScript runtime YouTube needs |

PDF output is printed by the app's own Chromium from a page pandoc writes, and PDFs are read with
pdf.js in a hidden window, so no Office, LibreOffice or LaTeX install is needed. Fonts are converted
and subset with harfbuzz (subset-font), data files in JavaScript. One PDF copies pages with
pdf-lib (MIT); the Convert tab draws a PDF's pages with pdf.js.

### cwhelper

```
cwhelper awc <in.awc.xml> <wav folder> <out.awc>   sound bank from CodeWalker XML + mono 16-bit PCM .wav files
cwhelper rel <in.rel.xml> <out.rel>                 sound data from CodeWalker XML
cwhelper inspect <file.awc|file.rel> [names]        what a file holds, as JSON
cwhelper toxml <game file> <out folder> [nowav]     CodeWalker XML of a ymap, ytyp, ymt, ycd, ynd, ynv, rel, awc, ytd...
cwhelper fromxml <file.<ext>.xml> <out file>        and back (a .ytd / .awc reads its .dds / .wav folder beside the xml)
cwhelper rpf <file.rpf> <out folder> [gta folder]   unpacks an RPF and the RPFs inside it (the game folder only for its keys)
cwhelper mkrpf <folder> <out.rpf>                   tests only: an unencrypted RPF of a folder
cwhelper version
```

Each prints one JSON line; errors go to stderr with exit code 1. `awc` reads the written file back
before it reports success, and names the .wav CodeWalker could not read (CodeWalker itself hides
that error).

## Install

Download the installer (`convert-lab-setup-<version>.exe`) from this repo's **Releases** page and
run it. Everything is inside it; nothing else to install. Converted files go to
`Documents\Convert Lab` until you pick another folder (click the Output path, or Tools > Change
output folder).

The title bar has **Tools** (check for updates, update access, change or open the output folder,
reload, developer tools) and **Help** (copy the error log, open the log file or its folder, the
releases page). If something fails, **Help > Copy error log** (Ctrl+Shift+L) puts the log on the
clipboard to paste (`%APPDATA%\Convert Lab\logs\convert-lab.log`; the previous run's is `.log.1`).

## Updates

The installed app checks for a new version each time it opens, and from **Tools > Check for
updates**. **Install and restart** downloads it, closes the app, installs over the old copy without
asking anything and opens it again.

Updates come from this repo's own Releases. The repo is public, so no token is needed (from 0.4.1;
0.4.0 and older ask for one, so install 0.4.1 from the Releases page once). If the repo goes private
again, the app needs a GitHub token that can read it, pasted once into **Tools > Update access**.
GitHub checks it before it is saved, and it is kept only on that PC, encrypted by Windows
(`update-token.bin` in `%APPDATA%\Convert Lab`). To make one:

1. On GitHub: your picture > Settings > Developer settings > Personal access tokens >
   Fine-grained tokens > Generate new token.
2. Name it `convert-lab updates`, pick an expiry, Repository access: **Only select repositories** >
   `Jakobe93/convert-lab`, Permissions > Repository permissions > **Contents: Read-only**.
   Generate it and copy it (`github_pat_…`).
3. In Convert Lab: **Tools > Update access**, paste it, **Save**.

Releases are built by GitHub on Windows (`.github/workflows/windows.yml`): a version tag `v<version>`,
or the workflow started by hand with that tag. It must match `version` in `app/package.json`. The
release notes are the `devlog:` lines of the commits since the last tag. Every pull request and
push to `main` builds the installer too, under that run's Artifacts.

## Working on the code

Windows, Node 22, the .NET 8 SDK, the GitHub CLI and 7-Zip.

```
git clone --recurse-submodules https://github.com/Jakobe93/convert-lab
pwsh scripts/bundle-helpers.ps1      # fills app/helpers
cd app
npm install
npm run dev                          # Vite + Electron
npm run build                        # typecheck, main, preload, renderer
node dist/test/engine.cjs helpers    # every conversion on the bundled tools
npm run render -- <out dir>          # the screens with the mock backend, for mockup comparisons
```

Without `app/helpers` the app and the tests use the tools on PATH (`ffmpeg`, `convert` for
ImageMagick 6, `pandoc`, `7z`), which is how it is developed on Linux; the sound, texture, XML
and vehicle tools then need a `cwhelper` built with `dotnet publish cwhelper`, and BC7 needs
texconv (Windows only; without it DXT1 and DXT5 come from ImageMagick).

The CI runs the engine tests on the bundled tools (every target must pass), the PDF tests inside
Electron (`CONVERTLAB_SELFTEST=<folder> electron .`), then builds the installer.
