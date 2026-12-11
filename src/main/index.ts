import { app, type BrowserWindow, session } from 'electron'
import { removePartialFilesSync } from './ffmpeg/convert'
import { killAllProcesses } from './ffmpeg/process'
import { registerIpcHandlers } from './ipc'
import { QueueRunner } from './queue'
import { createMainWindow } from './window'

let mainWindow: BrowserWindow | null = null
const runner = new QueueRunner()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow?.isMinimized()) mainWindow.restore()
    mainWindow?.focus()
  })

  app.whenReady().then(() => {
    app.setAppUserModelId('com.ose.mediaconverter')
    // Aplikasi tidak butuh kamera, mikrofon, dll.
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false))
    registerIpcHandlers(() => mainWindow, runner)
    mainWindow = createMainWindow()
    mainWindow.on('closed', () => {
      mainWindow = null
    })
  })

  app.on('window-all-closed', () => app.quit())

  // Saat ditutup di tengah konversi: tunggu ffmpeg benar-benar mati (file dilepas),
  // hapus file .part, baru keluar. Tidak ada proses atau file setengah jadi yang tertinggal.
  let cleanedUp = false
  app.on('before-quit', (event) => {
    if (cleanedUp) return
    event.preventDefault()
    runner.cancel()
    killAllProcesses()
      .then(removePartialFilesSync)
      .finally(() => {
        cleanedUp = true
        app.quit()
      })
  })
}
