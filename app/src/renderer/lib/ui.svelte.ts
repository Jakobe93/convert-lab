// Which tab and FiveM tool are open, and the output folder: state the screens share.
export type Tab = 'convert' | 'fivem' | 'download' | 'history';
export type ToolId = 'sound' | 'ytd' | 'icons' | 'vehicle' | 'xml' | 'nui' | 'font' | 'enhanced';

export const ui = $state({
  tab: 'convert' as Tab,
  tool: 'sound' as ToolId,
  outFolder: '',
  gta: '',
  alchemist: '',
});

/** Joins a folder and a name with the separator the folder already uses. */
export function joinPath(folder: string, name: string): string {
  const sep = folder.includes('\\') || !folder.includes('/') ? '\\' : '/';

  return folder ? `${folder.replace(/[\\/]+$/, '')}${sep}${name}` : name;
}
