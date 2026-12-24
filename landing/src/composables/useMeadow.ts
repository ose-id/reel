import { onBeforeUnmount, type ShallowRef, watch } from 'vue'
import type { MeadowLayer } from '@/utils/meadow/geometry'
import { createMeadowRenderer, type MeadowRenderer, type Pointer } from '@/utils/meadow/renderer'
import { useInView } from './useInView'
import { useFrameLoop } from './useLoop'
import { pointerPosition } from './usePointer'

// Rumput tidak butuh setajam teks; dibatasi agar ringan di layar berkerapatan tinggi.
const DEFAULT_MAX_SCALE = 1.5
/** Geometri dibuat sedikit sebelum terlihat, bukan semuanya saat halaman dibuka. */
const PRELOAD_MARGIN = '400px'
/** Porsi jarak yang ditempuh tiap frame; di bawah 1 membuat rumput bergerak dengan kelembaman. */
const FOLLOW = 0.14

/** Padang rumput bergerak di `canvas`: tertiup angin dan menyingkir dari kursor atau jari. */
export function useMeadow(
  canvas: Readonly<ShallowRef<HTMLCanvasElement | null>>,
  layer: MeadowLayer,
  maxScale = DEFAULT_MAX_SCALE,
): void {
  let renderer: MeadowRenderer | null = null
  let observer: ResizeObserver | undefined
  let lastTime = 0
  const pointer: Pointer = { x: 0, y: 0, strength: 0 }

  function followPointer(element: HTMLCanvasElement) {
    const position = pointerPosition()
    let inside = 0
    if (position) {
      const rect = element.getBoundingClientRect()
      const x = position.x - rect.left
      const y = position.y - rect.top
      inside = x >= 0 && x <= rect.width && y >= 0 && y <= rect.height ? 1 : 0
      // Saat baru masuk, mulai dari posisi kursor, bukan meluncur dari tempat lama.
      const follow = pointer.strength < 0.02 ? 1 : FOLLOW
      pointer.x += (x - pointer.x) * follow
      pointer.y += (y - pointer.y) * follow
    }
    pointer.strength += (inside - pointer.strength) * FOLLOW
  }

  const near = useInView(canvas, PRELOAD_MARGIN)
  /** Ukuran berubah saat jauh dari layar; dibangun ulang nanti saja. */
  let stale = false

  function fit(element: HTMLCanvasElement) {
    const { clientWidth, clientHeight } = element
    if (!clientWidth || !clientHeight) return
    stale = false
    renderer?.resize(clientWidth, clientHeight, Math.min(window.devicePixelRatio, maxScale))
    renderer?.draw(lastTime, pointer)
  }

  watch(near, (visible) => {
    const element = canvas.value
    if (!visible || !element) return
    if (renderer) {
      if (stale) fit(element)
      return
    }
    renderer = createMeadowRenderer(element, layer)
    if (!renderer) return
    // Observer selalu memanggil sekali saat mulai, jadi ukuran awal ikut diatur di sini.
    observer = new ResizeObserver(() => {
      if (near.value) fit(element)
      else stale = true
    })
    observer.observe(element)
  })

  useFrameLoop(canvas, (seconds) => {
    lastTime = seconds
    if (canvas.value) followPointer(canvas.value)
    renderer?.draw(seconds, pointer)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    renderer?.destroy()
    renderer = null
  })
}
