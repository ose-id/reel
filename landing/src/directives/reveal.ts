// `v-reveal="jedaMs"`: elemen muncul saat masuk layar dan memudar lagi saat keluar, ke arah
// ia pergi (gaya di main.css). Memakai atribut data, bukan class, supaya tidak tertimpa
// `:class` milik Vue.
import type { Directive } from 'vue'

// Batas sedikit di dalam layar (di bawah header) supaya gerakan keluarnya masih terlihat.
const ZONE = '-90px 0px -40px 0px'

const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting, boundingClientRect, rootBounds } of entries) {
      // Elemen tersembunyi digeser menjauhi layar, jadi tidak bolak-balik melewati batas.
      const above = boundingClientRect.top < (rootBounds?.top ?? 0)
      ;(target as HTMLElement).dataset.reveal = isIntersecting ? 'shown' : above ? 'above' : ''
    }
  },
  { rootMargin: ZONE },
)

export const vReveal: Directive<HTMLElement, number | undefined> = {
  mounted(element, { value }) {
    element.dataset.reveal = ''
    if (value) element.style.transitionDelay = `${value}ms`
    observer.observe(element)
  },
  unmounted(element) {
    observer.unobserve(element)
  },
}
