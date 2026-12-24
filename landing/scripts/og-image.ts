// Membuat ulang gambar preview link (public/og/<bahasa>.jpg) dari og.html dengan Edge headless.
// Jalankan `bun run og` di folder landing jika judul, screenshot, atau tampilan hero berubah.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'
import { LOCALES } from '../src/locales'

const PORT = 9493
/** WhatsApp menolak gambar preview 600 KB atau lebih. */
const MAX_BYTES = 600_000

const root = resolve(import.meta.dirname, '..')
const output = join(root, 'public', 'og')
const browser = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].find((path) => path && existsSync(path))
if (!browser) throw new Error('Edge tidak ditemukan; isi BROWSER_PATH dengan browser berbasis Chromium.')

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
const server = await createServer({ root, server: { port: 5199 } })
await server.listen()
const origin = server.resolvedUrls?.local[0]
const profile = mkdtempSync(join(tmpdir(), 'reel-og-'))
const app = spawn(
  browser,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    '--hide-scrollbars',
    '--no-first-run',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

try {
  let target: { webSocketDebuggerUrl: string } | undefined
  for (let attempt = 0; attempt < 100 && !target; attempt++) {
    await sleep(100)
    const targets = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      .then((response) => response.json() as Promise<{ type: string; webSocketDebuggerUrl: string }[]>)
      .catch(() => [])
    target = targets.find((item) => item.type === 'page')
  }
  if (!target) throw new Error('Edge tidak merespons')

  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done) => socket.addEventListener('open', done))
  const pending = new Map<number, (result: { data?: string }) => void>()
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data))
    pending.get(message.id)?.(message.result)
  })
  let lastId = 0
  const send = (method: string, params: object = {}) =>
    new Promise<{ data?: string }>((done) => {
      pending.set(++lastId, done)
      socket.send(JSON.stringify({ id: lastId, method, params }))
    })

  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false })
  mkdirSync(output, { recursive: true })
  for (const locale of LOCALES) {
    await send('Page.navigate', { url: `${origin}og.html?lang=${locale}` })
    // Menunggu font, screenshot, dan kanvas rumput.
    await sleep(5000)
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 })
    const image = Buffer.from(data ?? '', 'base64')
    if (!image.length || image.length >= MAX_BYTES) throw new Error(`${locale}.jpg: ${image.length} byte`)
    writeFileSync(join(output, `${locale}.jpg`), image)
    console.log(`og/${locale}.jpg ${Math.round(image.length / 1000)} KB`)
  }
  socket.close()
} finally {
  app.kill()
  await server.close()
  // Edge butuh sebentar untuk melepas file profilnya.
  await sleep(1000)
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
}
