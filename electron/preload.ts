import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {
  getState: () => ipcRenderer.invoke('state:get'),
  chooseOutputDir: () => ipcRenderer.invoke('settings:chooseOutputDir'),
  enqueue: (url: string) => ipcRenderer.invoke('jobs:enqueue', url),
  cancelJob: (id: string) => ipcRenderer.invoke('jobs:cancel', id),
  removeJob: (id: string) => ipcRenderer.invoke('jobs:remove', id),
  clearFinished: () => ipcRenderer.invoke('jobs:clearFinished'),
  revealFile: (absPath: string) => ipcRenderer.invoke('shell:reveal', absPath),
  openFolder: (absPath: string) => ipcRenderer.invoke('shell:openFolder', absPath),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  checkDeps: () => ipcRenderer.invoke('deps:check'),
  updateYtdlp: () => ipcRenderer.invoke('deps:update'),
  installYtdlp: () => ipcRenderer.invoke('deps:install'),
  onState: (cb: (s: any) => void) => {
    const listener = (_: unknown, s: any) => cb(s);
    ipcRenderer.on('state:update', listener);
    return () => ipcRenderer.removeListener('state:update', listener);
  },
});
