# convert-lab

Desktop tool that converts files on your own PC: images, video, audio, documents, PDFs, data
files, archives, fonts and subtitles, plus FiveM tools (a sound resource builder today). Nothing is
uploaded anywhere: every conversion runs on tools bundled inside the app. It is an external app
only; nothing in this repo runs in game.

**Version 0.1.0**: the Convert tab (every kind below) and FiveM > Sound resource. See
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
| PDF | pdf | every page as png / jpg (96, 150 or 300 dpi), the text as txt |
| Data | json yaml toml xml csv xlsx | json yaml toml xml; csv and xlsx (first sheet) for lists of records |
| Archive | zip 7z rar tar gz tgz bz2 xz | zip 7z tar tar.gz, or unpacked to a folder |
| Font | ttf otf woff woff2 | woff2 woff, desktop ttf / otf; all characters, Latin only, or your own list |
| Subtitles | srt vtt ass ssa | srt vtt ass |

Drop files or whole folders on the window (or paste files copied in Explorer with Ctrl V). Each
file picks its target; **Apply these settings to: All videos** (or images, audio files...) changes
every file of that kind at once. A failed file keeps its error on the row; Copy puts it on the
clipboard. Files are written as `~name.ext` and renamed when finished, so a failed or cancelled
one never leaves half a file under the real name, and the source is never overwritten.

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

## How it fits together

```
app/          Electron + Svelte 5 desktop app (nxt-ui kit, the same title bar as animation-lab)
  src/main/engine/   the converters: no Electron, so the tests run them directly
cwhelper/     C# command-line helper on CodeWalker.Core: .awc and .dat54.rel from XML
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
| cwhelper (CodeWalker.Core) | the sound bank and sound data |

PDF output is printed by the app's own Chromium from a page pandoc writes, and PDFs are read with
pdf.js in a hidden window, so no Office, LibreOffice or LaTeX install is needed. Fonts are converted
and subset with harfbuzz (subset-font), data files in JavaScript.

### cwhelper

```
cwhelper awc <in.awc.xml> <wav folder> <out.awc>   sound bank from CodeWalker XML + mono 16-bit PCM .wav files
cwhelper rel <in.rel.xml> <out.rel>                 sound data from CodeWalker XML
cwhelper inspect <file.awc|file.rel> [names]        what a file holds, as JSON
cwhelper version
```

Each prints one JSON line; errors go to stderr with exit code 1. `awc` reads the written file back
before it reports success, and names the .wav CodeWalker could not read (CodeWalker itself hides
that error).

## Download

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

Updates come from this repo's own Releases. The repo is private, so the app needs a GitHub token
that can read it, pasted once into **Tools > Update access**. GitHub checks it before it is saved,
and it is kept only on that PC, encrypted by Windows (`update-token.bin` in `%APPDATA%\Convert Lab`).
Set it up once:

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
ImageMagick 6, `pandoc`, `7z`), which is how it is developed on Linux; the sound build then needs a
`cwhelper` built with `dotnet publish cwhelper`.

The CI runs the engine tests on the bundled tools (every target must pass), the PDF tests inside
Electron (`CONVERTLAB_SELFTEST=<folder> electron .`), then builds the installer.
