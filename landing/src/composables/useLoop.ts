import { onBeforeUnmount, ref, type ShallowRef, watch } from 'vue'
import { useInView } from './useInView'

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Memanggil `onFrame(detik)` terus-menerus selama elemen terlihat. Tidak berjalan jika
 * pengguna meminta gerakan dikurangi.
 */
export function useFrameLoop(element: Readonly<ShallowRef<Element | null>>, onFrame: (seconds: number) => void): void {
  const inView = useInView(element)
  let frame = 0

  const tick = (time: number) => {
    onFrame(time / 1000)
    frame = requestAnimationFrame(tick)
  }
  watch(inView, (visible) => {
    cancelAnimationFrame(frame)
    if (visible && !prefersReducedMotion()) frame = requestAnimationFrame(tick)
  })
  onBeforeUnmount(() => cancelAnimationFrame(frame))
}

/** Angka 0..1 yang berulang tiap `periodSeconds`, untuk ilustrasi yang berjalan terus. */
export function useLoop(element: Readonly<ShallowRef<Element | null>>, periodSeconds: number, resting = 0.44) {
  const progress = ref(resting)
  useFrameLoop(element, (seconds) => {
    progress.value = (seconds % periodSeconds) / periodSeconds
  })
  return progress
}
