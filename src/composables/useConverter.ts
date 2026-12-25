import { type MeasuredRates, recordRate } from '@domain/estimate'
import { parseOptions, settingsKey } from '@domain/options'
import { groupRecordings, toEntry } from '@domain/recording'
import type { ConvertOptions, JobUpdate, Message, ProbedFile, QueueEntry, RejectedFile } from '@domain/types'
import { locale } from '@shared/locale'
import rules from '@shared/rules.json'
import { computed, reactive, ref, watch } from 'vue'
import { api } from '../api'
import { t, translateMessage } from '../i18n'
import { fileName } from '../utils/format'
import { useToasts } from './useToasts'

const MAX_REJECTED_IN_TOAST = 3
const PROBE_BATCH_SIZE = 100
const OPTIONS_KEY = 'reel.options'

function loadOptions(): ConvertOptions {
  try {
    return parseOptions(JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? 'null'))
  } catch {
    return parseOptions(null)
  }
}

/** Semua path asli satu baris antrian (lebih dari satu jika potongan digabung). */
const pathsOf = (entry: QueueEntry) => entry.chunks?.map((file) => file.path) ?? [entry.path]

/**
 * State dan aksi utama aplikasi: antrian, opsi, dan komunikasi ke Rust lewat `api`.
 * Komponen cukup menampilkan state ini.
 */
export function useConverter() {
  const { show } = useToasts()

  const queue = ref<QueueEntry[]>([])
  const running = ref(false)
  const cancelling = ref(false)
  const adding = ref(false)
  // Setelan terakhir diingat, supaya tidak memilih ulang tiap membuka aplikasi.
  const options = reactive(loadOptions())
  watch(options, (value) => localStorage.setItem(OPTIONS_KEY, JSON.stringify(value)))
  const lastOutputDir = ref<string | null>(null)

  const pending = computed(() => queue.value.filter((item) => item.status !== 'done'))
  /** Sudah selesai, tetapi setelan sekarang akan menghasilkan file yang berbeda. */
  const stale = computed(() =>
    queue.value.filter((item) => item.status === 'done' && item.doneKey !== settingsKey(options, item.tracks)),
  )
  // File baru didahulukan: yang sudah selesai hanya diulang jika tidak ada yang menunggu.
  const targets = computed(() => (pending.value.length ? pending.value : stale.value))
  const redoCount = computed(() => (pending.value.length ? 0 : stale.value.length))
  const canStart = computed(() => !running.value && !adding.value && targets.value.length > 0)
  const openableDir = computed(() => options.outputDir ?? lastOutputDir.value)

  const stats = computed(() => {
    const result = { total: queue.value.length, done: 0, failed: 0, cancelled: 0, current: 0 }
    queue.value.forEach((item, index) => {
      if (item.status === 'done') result.done++
      else if (item.status === 'failed') result.failed++
      else if (item.status === 'cancelled') result.cancelled++
      else if (item.status === 'processing') result.current = index + 1
    })
    return result
  })

  /** Kecepatan yang benar-benar terukur, menggantikan kecepatan tipikal untuk perkiraan waktu. */
  const measuredRates = reactive<MeasuredRates>({})

  function applyUpdate(entry: QueueEntry, update: JobUpdate): void {
    entry.status = update.status
    entry.progress = update.progress
    entry.error = update.error
    entry.note = update.note
    if (update.outputPath) entry.outputPath = update.outputPath
    if (update.outputSize !== undefined) entry.outputSize = update.outputSize
    if (update.outputCount !== undefined) entry.outputCount = update.outputCount

    if (update.status === 'processing' && !entry.startedAt) entry.startedAt = Date.now()
    if (update.status === 'done') {
      entry.doneKey = settingsKey(options, entry.tracks)
      if (entry.startedAt) {
        entry.finishedAt = Date.now()
        recordRate(measuredRates, entry, options)
      }
    }
  }

  /** Progres membaca file yang sedang ditambahkan, untuk status bar. */
  const addingProgress = ref({ done: 0, total: 0 })
  // Drop/pilih file yang beruntun diproses satu per satu, supaya cek duplikat
  // selalu melihat antrian terbaru dan status "Membaca file…" tidak mati terlalu cepat.
  let addChain: Promise<void> = Promise.resolve()

  function addPaths(paths: string[]): Promise<void> {
    addChain = addChain.then(() => addPathsNow(paths))
    return addChain
  }

  /** Folder dibuka menjadi daftar videonya. */
  async function expand(paths: string[]): Promise<string[]> {
    const { files, emptyFolder, truncated } = await api.expandPaths(paths)
    if (emptyFolder) show(t.value.toasts.emptyFolder, 'info')
    if (truncated) show(t.value.toasts.truncated(rules.maxItems), 'info', 8000)
    return files
  }

  async function addPathsNow(dropped: string[]): Promise<void> {
    if (running.value) {
      show(t.value.toasts.running, 'error')
      return
    }
    adding.value = true
    addingProgress.value = { done: 0, total: 0 }
    let paths: string[] = []
    try {
      paths = await expand(dropped)
    } catch (err) {
      show(t.value.toasts.readFailed(errorText(err)), 'error')
    }
    const existing = new Set(queue.value.flatMap(pathsOf).map((path) => path.toLowerCase()))
    const fresh = [...new Set(paths)].filter((p) => !existing.has(p.toLowerCase()))
    const duplicates = paths.length - fresh.length
    if (duplicates > 0) show(t.value.toasts.duplicates(duplicates), 'info')
    if (fresh.length === 0) {
      adding.value = false
      return
    }

    addingProgress.value = { done: 0, total: fresh.length }
    const rejected: RejectedFile[] = []
    const added: ProbedFile[] = []
    try {
      // Per kelompok, supaya file pertama sudah tampil sebelum semuanya selesai dibaca.
      for (let start = 0; start < fresh.length; start += PROBE_BATCH_SIZE) {
        const batch = fresh.slice(start, start + PROBE_BATCH_SIZE)
        const result = await api.probeFiles(batch)
        for (const file of result.accepted) queue.value.push(toEntry([file], crypto.randomUUID()))
        added.push(...result.accepted)
        rejected.push(...result.rejected)
        addingProgress.value = { done: start + batch.length, total: fresh.length }
      }
    } catch (err) {
      show(t.value.toasts.readFailed(errorText(err)), 'error')
    } finally {
      joinRecordings(added)
      adding.value = false
    }

    if (rejected.length > 0) {
      const shown = rejected.slice(0, MAX_REJECTED_IN_TOAST).map((r) => `${r.name}: ${translateMessage(r.reason)}`)
      const more = rejected.length - shown.length
      if (more > 0) shown.push(t.value.toasts.more(more))
      show(t.value.toasts.rejected(rejected.length, shown.join('; ')), 'error', 8000)
    }
  }

  /** Gabungkan potongan kamera di antara file yang baru ditambahkan. */
  function joinRecordings(added: ProbedFile[]): void {
    const groups = groupRecordings(added).filter((group) => group.length > 1)
    if (groups.length === 0) return
    const replaced = new Map<string, QueueEntry | null>()
    let files = 0
    for (const [first, ...rest] of groups) {
      if (!first) continue
      replaced.set(first.path, toEntry([first, ...rest], crypto.randomUUID()))
      for (const file of rest) replaced.set(file.path, null)
      files += rest.length + 1
    }
    queue.value = queue.value.flatMap((entry) => {
      const joined = replaced.get(entry.path)
      if (joined === undefined) return [entry]
      return joined ? [joined] : []
    })
    show(t.value.toasts.joined(files, groups.length), 'info', 8000)
  }

  /** Batalkan penggabungan: tiap potongan jadi baris sendiri lagi. */
  function splitEntry(id: string): void {
    if (running.value) return
    queue.value = queue.value.flatMap((entry) =>
      entry.id === id && entry.chunks ? entry.chunks.map((file) => toEntry([file], crypto.randomUUID())) : [entry],
    )
  }

  function setTracks(id: string, tracks: number[]): void {
    const entry = queue.value.find((item) => item.id === id)
    if (entry && !running.value) entry.tracks = [...tracks]
  }

  /** Pakai pilihan trek yang sama untuk semua file dengan jumlah trek yang sama. */
  function applyTracks(tracks: number[], trackCount: number): void {
    if (running.value) return
    for (const entry of queue.value) {
      if (entry.audioTracks.length === trackCount) entry.tracks = [...tracks]
    }
  }

  async function takeOpened(): Promise<void> {
    const paths = await api.takeOpenedPaths()
    if (paths.length > 0) await addPaths(paths)
  }

  async function attempt(action: () => Promise<void>): Promise<void> {
    try {
      await action()
    } catch (err) {
      show(errorText(err), 'error')
    }
  }

  const openResult = (path: string) => attempt(() => api.openResult(path))
  const revealResult = (path: string) => attempt(() => api.revealResult(path))

  async function pickFiles(): Promise<void> {
    const { pickVideos, videoFilter } = t.value.dialogs
    const paths = await api.selectFiles(pickVideos, videoFilter)
    if (paths.length > 0) await addPaths(paths)
  }

  function removeEntry(id: string): void {
    if (running.value) return
    queue.value = queue.value.filter((item) => item.id !== id)
  }

  function clearFinished(): void {
    queue.value = queue.value.filter((item) => item.status !== 'done')
  }

  async function start(): Promise<void> {
    if (!canStart.value) return
    const items = targets.value
    for (const item of items) {
      item.status = 'waiting'
      item.progress = 0
      item.error = undefined
      item.note = undefined
      item.startedAt = undefined
      item.finishedAt = undefined
      item.doneKey = undefined
      item.outputPath = undefined
      item.outputSize = undefined
      item.outputCount = undefined
    }

    running.value = true
    try {
      const request = {
        items: items.map(({ id, path, chunks, tracks }) => ({
          id,
          path,
          parts: chunks?.slice(1).map((file) => file.path) ?? [],
          tracks: [...tracks],
        })),
        options: { ...options },
        locale: locale.value,
      }
      // Peta id → entry: antrian bisa ribuan file, jadi jangan mencari ulang di tiap pesan.
      const byId = new Map(items.map((item) => [item.id, item]))
      const summary = await api.startQueue(request, (update) => {
        const entry = byId.get(update.id)
        if (entry) applyUpdate(entry, update)
      })
      if (summary.lastOutputDir) lastOutputDir.value = summary.lastOutputDir
      show(t.value.toasts.finished(t.value.result(summary)), summary.failed > 0 ? 'error' : 'success')
      if (summary.reportPath) show(t.value.toasts.report(fileName(summary.reportPath)), 'info', 8000)
    } catch (err) {
      show(errorText(err), 'error')
    } finally {
      running.value = false
      cancelling.value = false
    }
  }

  async function cancel(): Promise<void> {
    if (!running.value) return
    cancelling.value = true
    // Tandai yang menunggu sekaligus. Pesan Rust menyusul satu per file dan tidak mengubah apa pun
    // lagi, jadi membatalkan ribuan file tidak membuat UI macet.
    for (const item of queue.value) {
      if (item.status === 'waiting') item.status = 'cancelled'
    }
    await api.cancel()
  }

  async function pickOutputDir(): Promise<void> {
    const dir = await api.selectOutputDir(t.value.dialogs.pickFolder)
    if (dir) options.outputDir = dir
  }

  async function openOutputDir(): Promise<void> {
    const dir = openableDir.value
    if (dir) await attempt(() => api.openFolder(dir))
  }

  return {
    queue,
    running,
    cancelling,
    adding,
    addingProgress,
    options,
    pending,
    redoCount,
    canStart,
    stats,
    measuredRates,
    openableDir,
    addPaths,
    pickFiles,
    removeEntry,
    clearFinished,
    start,
    cancel,
    pickOutputDir,
    openOutputDir,
    splitEntry,
    setTracks,
    applyTracks,
    takeOpened,
    openResult,
    revealResult,
  }
}

/** Command Tauri menolak dengan `Message` dari Rust; error lain berupa `Error` atau teks. */
function errorText(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) return translateMessage(err as Message)
  return err instanceof Error ? err.message : String(err)
}
