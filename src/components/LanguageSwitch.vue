<script setup lang="ts">
import { LOCALE_OPTIONS, locale } from '@shared/locale'
import { t } from '../i18n'
import SegmentedControl from './ui/SegmentedControl.vue'
</script>

<template>
  <SegmentedControl v-model="locale" class="text-xs" :options="LOCALE_OPTIONS" :label="t.app.language" />
</template>
