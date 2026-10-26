// The window around the screens: the title bar's short messages and the update panel.
// Same flow as Serverboard's (lib/state.svelte.ts, checkForUpdate / installUpdate).
import { api } from './api';

export type UpdatePanel = {
  current: string;
  version: string;
  notes: string[];
  phase: 'ready' | 'downloading' | 'error';
  progress: number;
  error: string;
};

/** Tools > Update access: the GitHub token the app reads its private Releases with. */
export type TokenPanel = { text: string; busy: boolean; error: string; saved: boolean };

export const shell = $state({
  version: '',
  token: null as TokenPanel | null,
  flash: '',
  flashBad: false,
  updateChecked: 0,
  update: null as UpdatePanel | null,
});

let flashTimer: ReturnType<typeof setTimeout> | undefined;

export function flash(text: string, bad = false): void {
  shell.flash = text;
  shell.flashBad = bad;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (shell.flash = ''), bad ? 8000 : 3500);
}

export function errorText(e: unknown): string {
  return (e instanceof Error ? e.message : String(e))
    .replace(/^Error invoking remote method '[^']+': /, '')
    .replace(/^Error: /, '');
}

/** "just now", "5 min ago", "2 h ago". */
export function ago(time: number): string {
  const minutes = Math.floor((Date.now() - time) / 60_000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;

  return `${Math.floor(minutes / 60)} h ago`;
}

export async function openTokenPanel(error = ''): Promise<void> {
  shell.token = { text: '', busy: false, error, saved: await api.hasUpdateToken() };
}

export async function saveToken(): Promise<void> {
  const t = shell.token;

  if (!t || t.busy) return;

  t.busy = true;
  t.error = '';

  try {
    await api.setUpdateToken(t.text);
    shell.token = null;
    flash('Token saved');
    await checkForUpdate(true);
  } catch (e) {
    if (shell.token) {
      shell.token.busy = false;
      shell.token.error = errorText(e);
    }
  }
}

/** At start (quietly) and from Tools > Check for updates (`manual`, which always answers). */
export async function checkForUpdate(manual: boolean): Promise<void> {
  try {
    const found = await api.checkUpdate();

    shell.updateChecked = Date.now();

    if (found.kind === 'available') {
      shell.update = {
        current: shell.version,
        version: found.version,
        notes: found.notes,
        phase: 'ready',
        progress: 0,
        error: '',
      };
    } else if (manual && found.kind === 'no-token') {
      await openTokenPanel();
    } else if (found.kind === 'refused') {
      if (manual) await openTokenPanel('GitHub no longer accepts the saved token. Paste a new one.');
      else flash('Updates: GitHub no longer accepts the token · Tools > Update access', true);
    } else if (manual && found.kind === 'dev') {
      flash('Only the installed app can update itself');
    } else if (manual) {
      flash(`Convert Lab ${shell.version} is the newest version`);
    }
  } catch (e) {
    const text = errorText(e);

    void api.logError(`update check: ${text}`);

    if (manual) flash(`Could not check for updates: ${text}`, true);
  }
}

export async function installUpdate(): Promise<void> {
  const u = shell.update;

  if (!u || u.phase === 'downloading') return;

  u.phase = 'downloading';
  u.progress = 0;

  try {
    // The app closes and the installer opens it again, so this only returns on a failure.
    await api.installUpdate((fraction) => {
      if (shell.update) shell.update.progress = fraction;
    });
  } catch (e) {
    if (shell.update) {
      shell.update.phase = 'error';
      shell.update.error = errorText(e);
    }
  }
}
