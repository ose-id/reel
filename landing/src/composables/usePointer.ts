// Satu pendengar kursor untuk seluruh halaman; hiasan seperti rumput tidak menerima event sendiri.
let position: { x: number; y: number } | null = null

const move = (event: PointerEvent) => {
  position = { x: event.clientX, y: event.clientY }
}
const leave = () => {
  position = null
}
// Jari yang diangkat tidak meninggalkan kursor.
const release = (event: PointerEvent) => {
  if (event.pointerType !== 'mouse') leave()
}

// Modul ini juga diimpor saat prerender, tanpa browser.
if (typeof window !== 'undefined') {
  window.addEventListener('pointermove', move, { passive: true })
  window.addEventListener('pointerdown', move, { passive: true })
  window.addEventListener('pointerup', release, { passive: true })
  window.addEventListener('pointercancel', leave, { passive: true })
  document.documentElement.addEventListener('pointerleave', leave)
}

/** Posisi kursor terakhir dalam koordinat layar, atau `null` jika tidak ada. */
export const pointerPosition = () => position
