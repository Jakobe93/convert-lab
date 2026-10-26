// One queue item from request to finished file: where it goes, which converter, and the
// temp-name-then-rename so a failed or cancelled job never leaves half a file under the real name.
import { existsSync } from 'node:fs';
import { readdir, rename, rm, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { findTarget } from '../../shared/formats';
import type { JobRequest } from '../../shared/types';
import { convertArchive } from './archive';
import { convertData } from './data';
import { convertDoc, convertPdf, type Hooks } from './doc';
import { convertAudio, convertSubtitle, convertVideo } from './ffmpeg';
import { convertFont, sfntExt } from './font';
import { convertImage } from './image';
import { planOutput } from './outpath';
import type { Tools } from './run';

export type Done = { out: string; outSize: number } | { skipped: true };

async function sizeOf(path: string): Promise<number> {
  const s = await stat(path);

  if (!s.isDirectory()) return s.size;

  let total = 0;

  for (const e of await readdir(path)) total += await sizeOf(join(path, e));

  return total;
}

export async function convertJob(
  tools: Tools,
  hooks: Hooks | null,
  job: JobRequest,
  onProgress: (f: number) => void,
  signal?: AbortSignal,
): Promise<Done> {
  const target = findTarget(job.kind, job.target);

  if (!target) throw new Error(`Unknown target ${job.target} for a ${job.kind} file`);
  if (!existsSync(job.path)) throw new Error('The source file is gone');

  const ext = job.kind === 'font' && target.id === 'sfnt' ? await sfntExt(job.path) : target.ext;
  const plan = await planOutput(job.path, target.id, ext, job.output);

  if (!plan) return { skipped: true };

  // Written as "~name.ext" beside the final file, then renamed into place.
  const temp = join(dirname(plan.path), `~${basename(plan.path)}`);
  const s = job.settings;
  const media = { path: job.path, info: job.info, target: target.id, out: temp, keepMetadata: job.output.keepMetadata, signal, onProgress };

  await rm(temp, { recursive: true, force: true });

  try {
    switch (job.kind) {
      case 'video': await convertVideo(tools, media, s.video, s.audio); break;
      case 'audio': await convertAudio(tools, media, s.audio); break;
      case 'subtitle': await convertSubtitle(tools, media); break;
      case 'image': await convertImage(tools, job.path, target.id, temp, s.image, job.output.keepMetadata, signal); break;
      case 'doc': await convertDoc(tools, hooks, job.path, job.ext, target.id, temp, plan.path, s.doc, signal); break;
      case 'pdf': await convertPdf(hooks, job.path, target.id, temp, s.doc, onProgress); break;
      case 'data': await convertData(job.path, job.ext, target.id, temp, s.data); break;
      case 'archive': await convertArchive(tools, job.path, target.id, temp, s.archive, onProgress, signal); break;
      case 'font': await convertFont(job.path, target.id, temp, s.font); break;
    }

    if (signal?.aborted) throw new Error('Cancelled');
    if (!existsSync(temp)) throw new Error('The converter finished but wrote nothing');

    await rm(plan.path, { recursive: true, force: true });
    await rename(temp, plan.path);
  } catch (e) {
    await rm(temp, { recursive: true, force: true });
    throw e;
  }

  return { out: plan.path, outSize: await sizeOf(plan.path) };
}
