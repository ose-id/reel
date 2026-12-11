import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * Drag & drop file ke seluruh jendela. Memanggil `onDrop` dengan path absolut
 * tiap file (diambil lewat preload, karena File.path sudah tidak ada di Electron).
 */
export function useFileDrop(onDrop: (paths: string[]) => void, isBlocked: () => boolean = () => false) {
  // Counter dipakai karena dragenter/dragleave juga terpicu saat kursor pindah antar elemen anak.
  const depth = ref(0)
  const dragging = computed(() => depth.value > 0)

  const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false

  function handleEnter(event: DragEvent): void {
    if (!hasFiles(event)) return
    event.preventDefault()
    depth.value++
  }

  function handleLeave(event: DragEvent): void {
    if (hasFiles(event)) depth.value = Math.max(0, depth.value - 1)
  }

  function handleOver(event: DragEvent): void {
    // Wajib preventDefault agar drop diizinkan dan Electron tidak membuka file-nya.
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = isBlocked() ? 'none' : 'copy'
  }

  function handleDrop(event: DragEvent): void {
    event.preventDefault()
    depth.value = 0
    const files = Array.from(event.dataTransfer?.files ?? [])
    const paths = files.map((file) => window.api.getPathForFile(file)).filter(Boolean)
    if (paths.length > 0) onDrop(paths)
  }

  const listeners = [
    ['dragenter', handleEnter],
    ['dragleave', handleLeave],
    ['dragover', handleOver],
    ['drop', handleDrop],
  ] as const

  onMounted(() => {
    for (const [type, handler] of listeners) window.addEventListener(type, handler)
  })
  onBeforeUnmount(() => {
    for (const [type, handler] of listeners) window.removeEventListener(type, handler)
  })

  return { dragging }
}
