<script setup lang="ts">
/**
 * Tombol standar aplikasi.
 * - primary: aksi utama (satu per layar), mis. "Mulai"
 * - secondary: aksi biasa, mis. "Batalkan"
 * - link: aksi ringan di dalam teks, mis. "Ubah…"
 */
withDefaults(defineProps<{ variant?: 'primary' | 'secondary' | 'link'; disabled?: boolean }>(), {
  variant: 'secondary',
  disabled: false,
})

const VARIANT_CLASS = {
  primary:
    'h-7 px-3 bg-zinc-900 font-medium text-white hover:bg-zinc-700 disabled:bg-zinc-200 disabled:text-zinc-400 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white dark:disabled:bg-zinc-800 dark:disabled:text-zinc-600',
  secondary:
    'h-7 px-3 border border-zinc-300 hover:bg-zinc-100 disabled:border-zinc-200 disabled:text-zinc-400 disabled:hover:bg-transparent dark:border-zinc-700 dark:hover:bg-zinc-900 dark:disabled:border-zinc-800 dark:disabled:text-zinc-600',
  link: 'underline decoration-zinc-400 underline-offset-2 hover:decoration-zinc-900 disabled:opacity-50 disabled:hover:decoration-zinc-400 dark:hover:decoration-zinc-100',
} as const
</script>

<template>
  <button type="button" class="disabled:cursor-not-allowed" :class="VARIANT_CLASS[variant]" :disabled="disabled">
    <slot />
  </button>
</template>
