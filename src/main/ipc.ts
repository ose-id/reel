import { type BrowserWindow, dialog, type IpcMainInvokeEvent, ipcMain, Notification, shell } from 'electron'
import { formatSummary } from '../shared/summary'
import { IPC, VIDEO_EXTENSIONS } from '../shared/types'
import { probeFiles, type QueueRunner } from './queue'
import { validateDirectory, validatePathList, validateStartRequest } from './validate'

/**
 * Semua handler IPC. Setiap argumen dari renderer bertipe `unknown` dan wajib
 * divalidasi (lihat validate.ts) sebelum dipakai.
 */
export function registerIpcHandlers(getWindow: () => BrowserWindow | null, runner: QueueRunner): void {
  /** Hanya terima IPC dari main frame jendela utama aplikasi. */
  function trustedWindow(event: IpcMainInvokeEvent): BrowserWindow {
    const win = getWindow()
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) {
      throw new Error('Sender IPC tidak dikenal.')
    }
    return win
  }

  ipcMain.handle(IPC.selectFiles, async (event) => {
    const win = trustedWindow(event)
    const result = await dialog.showOpenDialog(win, {
      title: 'Pilih Video',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Video', extensions: VIDEO_EXTENSIONS.map((ext) => ext.slice(1)) }],
    })
    return result.canceled ? [] : result.filePaths
  })

  ipcMain.handle(IPC.selectOutputDir, async (event) => {
    const win = trustedWindow(event)
    const result = await dialog.showOpenDialog(win, {
      title: 'Pilih Folder Output',
      properties: ['openDirectory', 'createDirectory'],
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })

  ipcMain.handle(IPC.probeFiles, (event, paths: unknown) => {
    trustedWindow(event)
    return probeFiles(validatePathList(paths))
  })

  ipcMain.handle(IPC.startQueue, async (event, request: unknown) => {
    const win = trustedWindow(event)
    const summary = await runner.run(validateStartRequest(request), (update) => {
      if (!win.isDestroyed()) win.webContents.send(IPC.jobUpdate, update)
    })
    if (Notification.isSupported()) {
      new Notification({ title: 'Konversi selesai', body: formatSummary(summary) }).show()
    }
    return summary
  })

  ipcMain.handle(IPC.cancel, (event) => {
    trustedWindow(event)
    runner.cancel()
  })

  ipcMain.handle(IPC.openFolder, async (event, dir: unknown) => {
    trustedWindow(event)
    const error = await shell.openPath(validateDirectory(dir, 'Folder output'))
    if (error) throw new Error(error)
  })
}
