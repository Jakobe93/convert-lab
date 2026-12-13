import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { ConvertLabApi, JobEvent } from '../shared/types';

function isJobEvent(value: unknown): value is JobEvent {
  return typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string' && 'state' in value;
}

/** An invoke that streams progress on `channel` while it runs. */
async function withProgress<T>(channel: string, onProgress: (p: number, text: string) => void, invoke: () => Promise<T>): Promise<T> {
  const listener = (_event: IpcRendererEvent, value: unknown) => {
    if (typeof value === 'object' && value !== null && 'progress' in value && typeof value.progress === 'number') {
      onProgress(value.progress, 'text' in value && typeof value.text === 'string' ? value.text : '');
    }
  };

  ipcRenderer.on(channel, listener);

  try {
    return await invoke();
  } finally {
    ipcRenderer.off(channel, listener);
  }
}

/** An invoke that streams job events on `channel` while it runs. */
async function withEvents(channel: string, onEvent: (e: JobEvent) => void, invoke: () => Promise<void>): Promise<void> {
  const listener = (_event: IpcRendererEvent, value: unknown) => {
    if (isJobEvent(value)) onEvent(value);
  };

  ipcRenderer.on(channel, listener);

  try {
    await invoke();
  } finally {
    ipcRenderer.off(channel, listener);
  }
}

const api: ConvertLabApi = {
  version: () => ipcRenderer.invoke('app:version'),
  tools: () => ipcRenderer.invoke('tools:versions'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  pickOutFolder: () => ipcRenderer.invoke('settings:out-folder'),
  pathsOf: (files) => files.map((f) => webUtils.getPathForFile(f)).filter(Boolean),
  pickFiles: (filter) => ipcRenderer.invoke('files:pick', filter),
  pickGtaFolder: () => ipcRenderer.invoke('settings:gta'),
  clipboardFiles: () => ipcRenderer.invoke('files:clipboard'),
  clipboardText: () => ipcRenderer.invoke('clipboard:text'),
  pdfBytes: (path) => ipcRenderer.invoke('pdf:bytes', path),
  addPaths: (paths) => ipcRenderer.invoke('files:add', paths),
  convert: (jobs, onEvent) => withEvents('convert:event', onEvent, () => ipcRenderer.invoke('convert:run', jobs)),
  cancel: (id) => ipcRenderer.invoke('convert:cancel', id),
  mediaUrl: (path) => `media://local/${encodeURIComponent(path)}`,
  buildSound: (build, onProgress) => withProgress('sound:progress', onProgress, () => ipcRenderer.invoke('sound:build', build)),
  imageInfo: (paths) => ipcRenderer.invoke('image:info', paths),
  thumbnail: (path) => ipcRenderer.invoke('image:thumb', path),
  buildYtd: (build, onProgress) => withProgress('tool:progress', onProgress, () => ipcRenderer.invoke('ytd:build', build)),
  exportYtd: (path, folder) => ipcRenderer.invoke('ytd:export', path, folder),
  buildIcons: (build, onProgress) => withProgress('tool:progress', onProgress, () => ipcRenderer.invoke('icons:build', build)),
  readVehicle: (path) => ipcRenderer.invoke('vehicle:read', path),
  vehiclePart: (root, part) => ipcRenderer.invoke('vehicle:part', root, part),
  buildVehicle: (build) => ipcRenderer.invoke('vehicle:build', build),
  describeGameFiles: (paths) => ipcRenderer.invoke('xml:describe', paths),
  convertXml: (jobs, onEvent) => withEvents('xml:event', onEvent, () => ipcRenderer.invoke('xml:run', jobs)),
  convertNui: (jobs, onEvent) => withEvents('nui:event', onEvent, () => ipcRenderer.invoke('nui:run', jobs)),
  combinePdfs: (job, onEvent) => withEvents('combine:event', onEvent, () => ipcRenderer.invoke('convert:combine', job)),
  pickAlchemist: () => ipcRenderer.invoke('settings:alchemist'),
  scanResources: (paths) => ipcRenderer.invoke('enhanced:scan', paths),
  convertEnhanced: (jobs, onEvent) => withEvents('enhanced:event', onEvent, () => ipcRenderer.invoke('enhanced:run', jobs)),
  probeLink: (url) => ipcRenderer.invoke('download:probe', url),
  linkThumbnail: (url) => ipcRenderer.invoke('download:thumb', url),
  download: (jobs, onEvent) => withEvents('download:event', onEvent, () => ipcRenderer.invoke('download:run', jobs)),
  fontInfo: (paths) => ipcRenderer.invoke('font:info', paths),
  planFonts: (plan) => ipcRenderer.invoke('font:plan', plan),
  previewFont: (font, plan) => ipcRenderer.invoke('font:preview', font, plan),
  buildFonts: (plan) => ipcRenderer.invoke('font:build', plan),
  history: () => ipcRenderer.invoke('history:list'),
  removeHistory: (id) => ipcRenderer.invoke('history:remove', id),
  zipFolder: (folder) => ipcRenderer.invoke('zip:folder', folder),
  showItem: (path) => ipcRenderer.invoke('shell:show', path),
  openPath: (path) => ipcRenderer.invoke('shell:open', path),
  copy: (text) => ipcRenderer.invoke('clipboard:copy', text),
  copyLog: () => ipcRenderer.invoke('log:copy'),
  logError: (text) => ipcRenderer.invoke('log:error', text),
  open: (target) => ipcRenderer.invoke('open', target),
  devTools: () => ipcRenderer.invoke('devtools'),
  minimize: () => ipcRenderer.invoke('win:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('win:maximize'),
  close: () => ipcRenderer.invoke('win:close'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  hasUpdateToken: () => ipcRenderer.invoke('update:has-token'),
  setUpdateToken: (token) => ipcRenderer.invoke('update:set-token', token),
  async installUpdate(onProgress) {
    const listener = (_event: IpcRendererEvent, value: unknown) => {
      if (typeof value === 'number') onProgress(value);
    };

    ipcRenderer.on('update:progress', listener);

    try {
      await ipcRenderer.invoke('update:install');
    } finally {
      ipcRenderer.off('update:progress', listener);
    }
  },
};

contextBridge.exposeInMainWorld('convertlab', api);
