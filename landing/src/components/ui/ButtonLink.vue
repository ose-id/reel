<script setup lang="ts">
/** Tautan berbentuk tombol: `dark` aksi utama, `light` di atas biru, `ghost` pendukung. */
withDefaults(defineProps<{ href: string; variant?: 'dark' | 'light' | 'ghost'; size?: 'sm' | 'lg' }>(), {
  variant: 'dark',
  size: 'lg',
})

// Tombol utama terangkat sedikit saat disorot; ganti warnanya saja terlalu samar di atas biru.
const LIFT = 'hover:shadow-lg hover:shadow-black/30 motion-safe:hover:-translate-y-0.5'
const VARIANTS = {
  dark: `bg-ink text-white hover:bg-night ${LIFT}`,
  light: `bg-white text-ink hover:bg-sky-100 ${LIFT}`,
  ghost: 'text-white ring-1 ring-white/25 ring-inset hover:bg-white/10',
}
const SIZES = { sm: 'h-9 px-4 text-sm', lg: 'h-12 px-6 text-sm sm:text-base' }
</script>

<template>
  <a
    :href="href"
    class="inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap transition"
    :class="[VARIANTS[variant], SIZES[size]]"
  >
    <slot />
  </a>
</template>
