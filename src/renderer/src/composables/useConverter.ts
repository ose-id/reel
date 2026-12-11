import { measureRate, planWork } from '@shared/estimate'
import { formatSummary } from '@shared/summary'
import type { ConvertOptions, JobStatus, ProbedFile, RejectedFile } from '@shared/types'
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { useToasts } from './useToasts'

export interface QueueEntry extends ProbedFile {
  id: string
  status: JobStatus
  progress: number
  error?: string
  /** Keterangan dari main process, mis. mode salin yang terpaksa encode ulang. */
  note?: string
  outputPath?: string
  outputSize?: number
  /** Waktu (ms epoch) mulai & selesai diproses, untuk ETA dan kecepatan terukur. */
  startedAt?: number
  finishedAt?: number
}

const MAX_REJECTED_IN_TOAST = 3
const PROBE_BATCH_SIZE = 100

/**
 * State dan aksi utama aplikasi: antrian, opsi, dan komunikasi ke main process
 * lewat `window.api`. Komponen cukup menampilkan state ini.
 */
export function useConverter() {
  const { show } = useToasts()

  const queue = ref<QueueEntry[]>([])
  const running = ref(false)
  const cancelling = ref(false)
  const adding = ref(false)
  const options = reactive<ConvertOptions>({
    kind: 'audio',
    format: 'mp3',
    bitrate: 192,
    videoFormat: 'h264',
    videoQuality: 'balanced',
    videoResolution: 'source',
    outputDir: null,
  })
  const lastOutputDir = ref<string | null>(null)

  const pending = computed(() => queue.value.filter((item) => item.status !== 'done'))
  const canStart = computed(() => !running.value && !adding.value && pending.value.length > 0)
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

  /**
   * Kecepatan yang benar-benar terukur di komputer ini, per jenis pekerjaan (WorkPlan.key),
   * menggantikan kecepatan tipikal untuk perkiraan waktu.
   */
  const measuredRates = reactive<Record<string, number>>({})

  const stopListening = window.api.onJobUpdate((update) => {
    const entry = queue.value.find((item) => item.id === update.id)
    if (!entry) return
    entry.status = update.status
    entry.progress = update.progress
    entry.error = update.error
    entry.note = update.note
    if (update.outputPath) entry.outputPath = update.outputPath
    if (update.outputSize !== undefined) entry.outputSize = update.outputSize

    if (update.status === 'processing' && !entry.startedAt) entry.startedAt = Date.now()
    if (update.status === 'done' && entry.startedAt) {
      entry.finishedAt = Date.now()
      // Ada note = pekerjaan berbeda dari rencana (mis. salin gagal lalu encode), jangan diukur.
      if (update.note) return
      const plan = planWork(entry, options)
      const rate = measureRate(plan, (entry.finishedAt - entry.startedAt) / 1000)
      const previous = measuredRates[plan.key]
      // Rata-rata dengan pengukuran sebelumnya supaya satu file aneh tidak terlalu berpengaruh.
      if (rate) measuredRates[plan.key] = previous ? (previous + rate) / 2 : rate
    }
  })
  onBeforeUnmount(stopListening)

  /** Progres membaca file yang sedang ditambahkan, untuk status bar. */
  const addingProgress = ref({ done: 0, total: 0 })
  // Drop/pilih file yang beruntun diproses satu per satu, supaya cek duplikat
  // selalu melihat antrian terbaru dan status "Membaca file…" tidak mati terlalu cepat.
  let addChain: Promise<void> = Promise.resolve()

  function addPaths(paths: string[]): Promise<void> {
    addChain = addChain.then(() => addPathsNow(paths))
    return addChain
  }

  async function addPathsNow(paths: string[]): Promise<void> {
    if (running.value) {
      show('Tidak bisa menambah file saat konversi berjalan.', 'error')
      return
    }
    const existing = new Set(queue.value.map((item) => item.path.toLowerCase()))
    const fresh = [...new Set(paths)].filter((p) => !existing.has(p.toLowerCase()))
    const duplicates = paths.length - fresh.length
    if (duplicates > 0) show(`${duplicates} file sudah ada di antrian.`, 'info')
    if (fresh.length === 0) return

    adding.value = true
    addingProgress.value = { done: 0, total: fresh.length }
    const rejected: RejectedFile[] = []
    try {
      // Per kelompok, supaya file pertama sudah tampil sebelum semuanya selesai dibaca.
      for (let start = 0; start < fresh.length; start += PROBE_BATCH_SIZE) {
        const batch = fresh.slice(start, start + PROBE_BATCH_SIZE)
        const result = await window.api.probeFiles(batch)
        for (const file of result.accepted) {
          queue.value.push({ ...file, id: crypto.randomUUID(), status: 'waiting', progress: 0 })
        }
        rejected.push(...result.rejected)
        addingProgress.value = { done: start + batch.length, total: fresh.length }
      }
    } catch (err) {
      show(`Gagal membaca file: ${errorMessage(err)}`, 'error')
    } finally {
      adding.value = false
    }

    if (rejected.length > 0) {
      const shown = rejected.slice(0, MAX_REJECTED_IN_TOAST).map((r) => `${r.name}: ${r.reason}`)
      const more = rejected.length - shown.length
      if (more > 0) shown.push(`…dan ${more} file lain`)
      show(`${rejected.length} file ditolak — ${shown.join('; ')}`, 'error', 8000)
    }
  }

  async function pickFiles(): Promise<void> {
    const paths = await window.api.selectFiles()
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
    const items = pending.value
    for (const item of items) {
      item.status = 'waiting'
      item.progress = 0
      item.error = undefined
      item.note = undefined
      item.startedAt = undefined
      item.finishedAt = undefined
    }

    running.value = true
    try {
      const summary = await window.api.startQueue({
        items: items.map(({ id, path }) => ({ id, path })),
        options: { ...options },
      })
      if (summary.lastOutputDir) lastOutputDir.value = summary.lastOutputDir
      show(`Selesai: ${formatSummary(summary)}.`, summary.failed > 0 ? 'error' : 'success')
    } catch (err) {
      show(errorMessage(err), 'error')
    } finally {
      running.value = false
      cancelling.value = false
    }
  }

  async function cancel(): Promise<void> {
    if (!running.value) return
    cancelling.value = true
    await window.api.cancel()
  }

  async function pickOutputDir(): Promise<void> {
    const dir = await window.api.selectOutputDir()
    if (dir) options.outputDir = dir
  }

  async function openOutputDir(): Promise<void> {
    if (!openableDir.value) return
    try {
      await window.api.openFolder(openableDir.value)
    } catch (err) {
      show(`Gagal membuka folder: ${errorMessage(err)}`, 'error')
    }
  }

  return {
    queue,
    running,
    cancelling,
    adding,
    addingProgress,
    options,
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
  }
}

function errorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  // Hapus prefix bawaan Electron: "Error invoking remote method '...': Error: ".
  return message.replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '')
}
