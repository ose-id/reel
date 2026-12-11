import { join } from 'node:path'
import { app, BrowserWindow, nativeTheme, screen } from 'electron'

const MIN_SIZE = { width: 760, height: 520 }

/**
 * Ukuran awal: cukup besar (±75% layar tempat kursor berada), tapi tidak fullscreen.
 * Dibatasi agar tidak terlalu kecil di laptop dan tidak terlalu lebar di monitor besar.
 */
function initialSize(): { width: number; height: number } {
  const { workAreaSize } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
  return {
    width: Math.min(workAreaSize.width, clamp(Math.round(workAreaSize.width * 0.75), 960, 1440)),
    height: Math.min(workAreaSize.height, clamp(Math.round(workAreaSize.height * 0.8), 640, 960)),
  }
}

export function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    ...initialSize(),
    center: true,
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    title: 'Media Converter',
    // Setelah dipaketkan, Windows memakai ikon dari .exe; saat dev perlu diset manual.
    icon: app.isPackaged ? undefined : join(app.getAppPath(), 'build/icon.png'),
    autoHideMenuBar: true,
    // Samakan dengan warna body di renderer agar tidak berkedip saat dimuat.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#09090b' : '#ffffff',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.once('ready-to-show', () => win.show())

  // Jangan izinkan navigasi atau jendela baru (mis. file yang di-drop di luar area drop).
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}
