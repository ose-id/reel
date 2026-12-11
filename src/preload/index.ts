import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC, type JobUpdate, type ReelApi } from '../shared/types'

const api: ReelApi = {
  selectFiles: () => ipcRenderer.invoke(IPC.selectFiles),
  selectOutputDir: () => ipcRenderer.invoke(IPC.selectOutputDir),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  probeFiles: (paths) => ipcRenderer.invoke(IPC.probeFiles, paths),
  startQueue: (request) => ipcRenderer.invoke(IPC.startQueue, request),
  cancel: () => ipcRenderer.invoke(IPC.cancel),
  openFolder: (dir) => ipcRenderer.invoke(IPC.openFolder, dir),
  onJobUpdate: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, update: JobUpdate) => listener(update)
    ipcRenderer.on(IPC.jobUpdate, handler)
    return () => ipcRenderer.removeListener(IPC.jobUpdate, handler)
  },
}

contextBridge.exposeInMainWorld('api', api)
