<script setup lang="ts">
import { useToasts } from '../composables/useToasts'
import { t } from '../i18n'

const { toasts, dismiss } = useToasts()

const KIND_CLASS = {
  info: 'border-l-zinc-400',
  success: 'border-l-emerald-600',
  error: 'border-l-red-600',
} as const
</script>

<template>
  <div class="pointer-events-none fixed right-4 bottom-14 z-50 flex w-80 flex-col gap-1.5" aria-live="polite">
    <TransitionGroup
      enter-from-class="translate-y-1 opacity-0"
      leave-to-class="opacity-0"
      enter-active-class="transition duration-150"
      leave-active-class="transition duration-100"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="pointer-events-auto flex items-start gap-3 border border-l-4 border-zinc-200 bg-white px-3 py-2 shadow-md dark:border-zinc-700 dark:bg-zinc-900"
        :class="KIND_CLASS[toast.kind]"
        :role="toast.kind === 'error' ? 'alert' : 'status'"
      >
        <p class="flex-1 break-words select-text">{{ toast.message }}</p>
        <button
          type="button"
          class="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
          :aria-label="t.toasts.close"
          @click="dismiss(toast.id)"
        >
          ×
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
