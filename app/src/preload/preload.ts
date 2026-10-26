import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { ConvertLabApi, JobEvent } from '../shared/types';

function isJobEvent(value: unknown): value is JobEvent {
  return typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string' && 'state' in value;
}

const api: ConvertLabApi = {
  version: () => ipcRenderer.invoke('app:version'),
  tools: () => ipcRenderer.invoke('tools:versions'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  pickOutFolder: () => ipcRenderer.invoke('settings:out-folder'),
  pathsOf: (files) => files.map((f) => webUtils.getPathForFile(f)).filter(Boolean),
  pickFiles: (filter) => ipcRenderer.invoke('files:pick', filter),
  clipboardFiles: () => ipcRenderer.invoke('files:clipboard'),
  addPaths: (paths) => ipcRenderer.invoke('files:add', paths),
  async convert(jobs, onEvent) {
    const listener = (_event: IpcRendererEvent, value: unknown) => {
      if (isJobEvent(value)) onEvent(value);
    };

    ipcRenderer.on('convert:event', listener);

    try {
      await ipcRenderer.invoke('convert:run', jobs);
    } finally {
      ipcRenderer.off('convert:event', listener);
    }
  },
  cancel: (id) => ipcRenderer.invoke('convert:cancel', id),
  mediaUrl: (path) => `media://local/${encodeURIComponent(path)}`,
  async buildSound(build, onProgress) {
    const listener = (_event: IpcRendererEvent, value: unknown) => {
      if (typeof value === 'object' && value !== null && 'progress' in value && typeof value.progress === 'number') {
        onProgress(value.progress, 'text' in value && typeof value.text === 'string' ? value.text : '');
      }
    };

    ipcRenderer.on('sound:progress', listener);

    try {
      return await ipcRenderer.invoke('sound:build', build);
    } finally {
      ipcRenderer.off('sound:progress', listener);
    }
  },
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
