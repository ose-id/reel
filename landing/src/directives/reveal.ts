// `v-reveal="jedaMs"`: elemen muncul saat masuk layar dan memudar lagi saat keluar, ke arah
// ia pergi (gaya di main.css). Memakai atribut data, bukan class, supaya tidak tertimpa
// `:class` milik Vue.
//
// Keadaannya dihitung dari posisi tata letak pada setiap gulir, bukan dari perubahan yang
// dilaporkan IntersectionObserver, jadi gulir cepat bolak-balik tidak bisa meninggalkan elemen
// tersembunyi.
import type { Directive } from 'vue'

// Batas sedikit di dalam layar (di bawah header) supaya gerakan keluarnya masih terlihat.
const TOP_LIMIT = 90
const BOTTOM_LIMIT = 40

const elements = new Set<HTMLElement>()
let listening = false
let frame = 0

/** Jarak dari awal dokumen, tanpa geseran animasi (`offsetTop` mengabaikan `translate`). */
function layoutTop(element: HTMLElement): number {
  let top = 0
  for (let node: Element | null = element; node instanceof HTMLElement; node = node.offsetParent) top += node.offsetTop
  return top
}

function update(targets: Iterable<HTMLElement> = elements): void {
  // Semua dibaca dulu, baru ditulis, supaya browser tidak menghitung ulang gaya tiap elemen.
  const states = Array.from(targets, (element) => {
    const top = layoutTop(element) - window.scrollY
    const above = top + element.offsetHeight < TOP_LIMIT
    const below = top > window.innerHeight - BOTTOM_LIMIT
    return { element, state: above ? 'above' : below ? '' : 'shown' }
  })
  for (const { element, state } of states) element.dataset.reveal = state
}

function schedule(): void {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    update()
  })
}

// Dipasang saat pertama dipakai: modul ini juga diimpor saat prerender, tanpa browser.
function listen(): void {
  if (listening) return
  listening = true
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  // Tata letak juga bergeser tanpa gulir: ganti bahasa, FAQ dibuka, gambar termuat.
  new ResizeObserver(schedule).observe(document.body)
}

export const vReveal: Directive<HTMLElement, number | undefined> = {
  mounted(element, { value }) {
    listen()
    elements.add(element)
    // Langsung dihitung: yang sudah terlihat (HTML hasil prerender) tidak disembunyikan dulu.
    update([element])
    if (value) element.style.transitionDelay = `${value}ms`
  },
  unmounted(element) {
    elements.delete(element)
  },
  getSSRProps: () => ({}),
}
