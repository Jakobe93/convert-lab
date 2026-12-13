// Runs one bundled tool and waits for it. No Electron here: the engine is also run by the tests
// (scripts/test-engine.ts) with the tools on PATH.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

export type Tools = {
  ffmpeg: string;
  ffprobe: string;
  /** ImageMagick: the command, then any words before the arguments (`magick` alone on Windows) */
  magick: string[];
  pandoc: string;
  sevenZip: string;
  cwhelper: string;
  /** DirectXTex's texconv, for BC7 and fast DDS; '' where it is not bundled (Linux), and
   * ImageMagick writes DXT1 / DXT5 instead */
  texconv: string;
  /** yt-dlp, for the Download tab; '' where there is none */
  ytdlp: string;
};

export type RunOptions = {
  signal?: AbortSignal;
  /** Called with each stdout line */
  onLine?: (line: string) => void;
  cwd?: string;
  /** Added to this process's environment */
  env?: Record<string, string>;
  /** Closes the tool's input at once, so a tool that asks a question gets no answer and stops */
  noInput?: boolean;
};

/** Keeps the end of a stream for the error message. */
class Tail {
  private text = '';

  push(chunk: string): void {
    this.text = (this.text + chunk).slice(-6000);
  }

  lines(n: number): string {
    return this.text.trim().split(/\r?\n/).slice(-n).join('\n');
  }
}

export class ToolError extends Error {}

/** Runs `command args`, resolves with stdout. Rejects with the last lines of stderr on a non-zero
 * exit (of stdout when stderr is empty: texconv writes its errors there), and with "Cancelled"
 * when the signal fires. */
export function run(command: string, args: string[], options: RunOptions = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new ToolError('Cancelled'));
      return;
    }

    const env = options.env ? { ...process.env, ...options.env } : undefined;
    const child = spawn(command, args, { windowsHide: true, cwd: options.cwd, env });

    if (options.noInput) child.stdin.end();
    const err = new Tail();
    let out = '';

    const abort = () => child.kill();

    options.signal?.addEventListener('abort', abort, { once: true });

    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => err.push(chunk));

    createInterface({ input: child.stdout }).on('line', (line) => {
      if (out.length < 4_000_000) out += line + '\n';
      options.onLine?.(line);
    });

    child.on('error', (e) => {
      options.signal?.removeEventListener('abort', abort);
      reject(new ToolError(`${short(command)} could not start: ${e.message}`));
    });

    child.on('close', (code) => {
      options.signal?.removeEventListener('abort', abort);

      if (options.signal?.aborted) reject(new ToolError('Cancelled'));
      else if (code === 0) resolve(out);
      else {
        const said = err.lines(12) || out.trim().split(/\r?\n/).slice(-12).join('\n');

        reject(new ToolError(`${short(command)} failed (exit ${code ?? 'none'}):\n${said || 'no output'}`));
      }
    });
  });
}

function short(command: string): string {
  return command.split(/[\\/]/).pop() ?? command;
}

export function magick(tools: Tools, args: string[], options?: RunOptions): Promise<string> {
  const [cmd, ...pre] = tools.magick;

  return run(cmd ?? 'magick', [...pre, ...args], options);
}

/** First line of `<tool> --version` style output, for the title bar. */
export async function versionOf(command: string, args: string[], pick: RegExp): Promise<string> {
  try {
    const text = await run(command, args);
    const m = pick.exec(text);

    return m?.[1] ?? '';
  } catch {
    return '';
  }
}
