import { onBeforeUnmount, onMounted, type ShallowRef } from 'vue'
import type { MeadowLayer } from '@/utils/meadow'
import { createMeadowRenderer, type MeadowRenderer, type Pointer } from '@/utils/meadowRenderer'
import { useFrameLoop } from './useLoop'
import { pointerPosition } from './usePointer'

// Rumput tidak butuh setajam teks; dibatasi agar ringan di layar berkerapatan tinggi.
const MAX_SCALE = 1.5
/** Porsi jarak yang ditempuh tiap frame; di bawah 1 membuat rumput bergerak dengan kelembaman. */
const FOLLOW = 0.14

/** Padang rumput bergerak di `canvas`: tertiup angin dan menyingkir dari kursor atau jari. */
export function useMeadow(canvas: Readonly<ShallowRef<HTMLCanvasElement | null>>, layer: MeadowLayer): void {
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

  onMounted(() => {
    const element = canvas.value
    if (!element) return
    renderer = createMeadowRenderer(element, layer)
    if (!renderer) return
    observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = element
      if (!clientWidth || !clientHeight) return
      renderer?.resize(clientWidth, clientHeight, Math.min(window.devicePixelRatio, MAX_SCALE))
      renderer?.draw(lastTime, pointer)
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
