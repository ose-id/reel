<script setup lang="ts">
import { LOUDNESS_CHOICES, type Loudness, loudnessLabel } from '@domain/audio'
import { computed } from 'vue'
import { t } from '../../i18n'
import OptionSection from '../ui/OptionSection.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'

/** Normalisasi volume, dipakai hasil audio maupun video. */
defineProps<{ disabled: boolean }>()
const model = defineModel<Loudness>({ required: true })

const options = computed(() =>
  LOUDNESS_CHOICES.map((value) => ({
    value,
    label: value === 'off' ? t.value.loudness.off : loudnessLabel(value),
  })),
)
</script>

<template>
  <OptionSection :title="t.loudness.title" :hint="t.loudness.hints[model]">
    <SegmentedControl v-model="model" :options="options" :disabled="disabled" :label="t.loudness.title" />
  </OptionSection>
</template>
