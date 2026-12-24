<script setup lang="ts">
/** Tautan berbentuk tombol: `dark` aksi utama, `light` di atas biru, `ghost` pendukung. */
withDefaults(defineProps<{ href: string; variant?: 'dark' | 'light' | 'ghost'; size?: 'sm' | 'lg' }>(), {
  variant: 'dark',
  size: 'lg',
})

const VARIANTS = {
  dark: 'bg-ink text-white hover:bg-black/80',
  light: 'bg-white text-ink hover:bg-white/90',
  ghost: 'text-white ring-1 ring-white/25 ring-inset hover:bg-white/10',
}
const SIZES = { sm: 'h-9 px-4 text-sm', lg: 'h-12 px-6 text-sm sm:text-base' }
</script>

<template>
  <a
    :href="href"
    class="inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap transition-colors"
    :class="[VARIANTS[variant], SIZES[size]]"
  >
    <slot />
  </a>
</template>
