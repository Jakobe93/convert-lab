// Where the bundled tools are: resources/helpers in the installed app, app/helpers in a checkout
// that ran scripts/bundle-helpers.ps1, or whatever is on PATH otherwise (development on Linux).
import { app } from 'electron';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { ToolVersions } from '../shared/types';
import { versionOf, type Tools } from './engine/run';

export function toolPaths(): Tools {
  const helpers = app.isPackaged ? join(process.resourcesPath, 'helpers') : join(app.getAppPath(), 'helpers');
  const exe = process.platform === 'win32' ? '.exe' : '';

  if (existsSync(helpers)) {
    return {
      ffmpeg: join(helpers, 'ffmpeg', `ffmpeg${exe}`),
      ffprobe: join(helpers, 'ffmpeg', `ffprobe${exe}`),
      magick: [join(helpers, 'magick', `magick${exe}`)],
      pandoc: join(helpers, 'pandoc', `pandoc${exe}`),
      sevenZip: join(helpers, '7zip', `7z${exe}`),
      cwhelper: join(helpers, 'cwhelper', `cwhelper${exe}`),
      texconv: existsSync(join(helpers, 'texconv', 'texconv.exe')) ? join(helpers, 'texconv', 'texconv.exe') : '',
      ytdlp: join(helpers, 'yt-dlp', `yt-dlp${exe}`),
    };
  }

  return {
    ffmpeg: 'ffmpeg',
    ffprobe: 'ffprobe',
    magick: process.platform === 'win32' ? ['magick'] : ['convert'],
    pandoc: 'pandoc',
    sevenZip: '7z',
    cwhelper: 'cwhelper',
    texconv: '',
    ytdlp: 'yt-dlp',
  };
}

export async function toolVersions(tools: Tools): Promise<ToolVersions> {
  const [cmd, ...pre] = tools.magick;
  const [ffmpeg, magick, pandoc, sevenZip, cwhelper] = await Promise.all([
    versionOf(tools.ffmpeg, ['-version'], /ffmpeg version (?:n)?([\d.]+)/),
    versionOf(cmd ?? 'magick', [...pre, '-version'], /ImageMagick ([\d.]+)/),
    versionOf(tools.pandoc, ['--version'], /pandoc(?:\.exe)? ([\d.]+)/),
    versionOf(tools.sevenZip, [], /7-Zip(?: \(\w\))? ([\d.]+)/),
    versionOf(tools.cwhelper, ['version'], /"version":"([\d.]+)"/),
  ]);

  return { ffmpeg, magick, pandoc, sevenZip, cwhelper };
}
