// Render build/icon.svg menjadi build/icon.png (512×512, transparan) untuk electron-builder.
// Jalankan: bun run icon
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { app, BrowserWindow } from 'electron'

const SIZE = 512
const svgPath = resolve('build/icon.svg')
const pngPath = resolve('build/icon.png')

app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.disableHardwareAcceleration()

app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: SIZE,
    height: SIZE,
    show: false,
    frame: false,
    transparent: true,
    useContentSize: true,
    webPreferences: { offscreen: true },
  })
  const svg = readFileSync(svgPath, 'utf8').replace('<svg', `<svg width="${SIZE}" height="${SIZE}"`)
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden">${svg}</body></html>`

  // Frame awal bisa masih kosong; tangkap frame pertama setelah halaman selesai dimuat.
  let loaded = false
  let written = false
  win.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      loaded = true
      win.webContents.invalidate()
    }, 200)
  })
  win.webContents.on('paint', (_event, _dirty, image) => {
    if (!loaded || written || image.isEmpty()) return
    written = true
    writeFileSync(pngPath, image.resize({ width: SIZE, height: SIZE, quality: 'best' }).toPNG())
    console.log(`Ditulis: ${pngPath}`)
    app.quit()
  })
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
})
