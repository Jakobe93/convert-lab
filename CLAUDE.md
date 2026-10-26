# convert-lab

Desktop tool that converts files locally (images, video, audio, documents, PDFs, data, archives,
fonts, subtitles) plus FiveM tools, built on bundled ffmpeg, ImageMagick, pandoc, 7-Zip and
CodeWalker.Core.

## Read first

The shared guides live in the private repo `Jakobe93/nxt-md`. They are not copied
here: attach that repo read-only at the start of a session and read

- `WORKING.md` — how work is done on this server. Always.
- `THEME.md` and `ui/` — before designing or building any UI.

If `nxt-md` cannot be attached, say so and work from the short rules below.

## Rules that always apply

- Mockup before build: no production UI code until a render is approved.
- Build only what was asked. No extra visual treatments.
- Mark anything unconfirmed `[VERIFY]`; say what has not been tested in game.
- This thread owns this repo only. Changes for another resource go to that repo as an issue or pull request.
- Check this repo's open issues and pull requests at the start of a session.
- Push only when Jakobe says so. Merge your own pull requests by fast-forward, never with GitHub's merge button, and delete the branch (WORKING.md rule 11).
- An idea Jakobe mentions, for any script, existing or not, is written down in `nxt-md` `ideas/<script-name>/` when it comes up; read that folder first (WORKING.md, Ideas).
- A change he would notice gets a `devlog:` line in its commit message: the release notes are made from them.
- A file keeps the line endings it has: change it with exact replacements, never by writing the whole file out again (WORKING.md, Line endings).
- Keep the README and PLAN current: major design changes, new features, and any change to how the UI looks (new renders in `docs/screens/`).
- Load the account skill that fits before code work: `typescript-best-practices`, `ponytail`, and `deslop` before committing (WORKING.md, Skills).

## This repo

- An external desktop app, not a FiveM resource: nothing here runs in game. No manifest, no
  contracts, no in-game test command (like animation-lab, which nxt-md lists as ignored).
- `app/src/main/engine/` is the converters, with no Electron in it, so `scripts/test-engine.ts`
  runs every target directly. PDF printing and reading need Electron: `src/main/pdf.ts`, tested by
  `CONVERTLAB_SELFTEST`.
- `app/src/shared/formats.ts` is the one list of kinds, targets and settings; the UI and the engine
  both read it. A new target goes there, in the engine, and in the tests.
- `cwhelper/` uses CodeWalker.Core from `third_party/codewalker`, a pinned submodule (the commit
  animation-lab pins). Change it by bumping the submodule, never by editing inside it.
- The Windows CI is the only place the bundled tools and cwhelper are built and tested: after a
  change, push to a branch and read the run.
- `PLAN.md` holds the decisions, what is built and what waits for a mockup.
