<script setup lang="ts">
/** Opsi ya/tidak dengan keterangan opsional di bawahnya. */
defineProps<{ label: string; hint?: string; disabled?: boolean }>()
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="flex gap-2" :class="{ 'opacity-60': disabled }">
    <input v-model="model" type="checkbox" class="mt-0.5 size-3.5 shrink-0" :disabled="disabled">
    <span>
      {{ label }}
      <span v-if="hint" class="block text-xs leading-relaxed text-zinc-500">{{ hint }}</span>
    </span>
  </label>
</template>
