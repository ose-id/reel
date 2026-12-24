<script setup lang="ts">
import { content } from '@/content'
import { vReveal } from '@/directives/reveal'
import AudioArt from './ui/AudioArt.vue'
import FlowDiagram from './ui/FlowDiagram.vue'
import QueueDemo from './ui/QueueDemo.vue'
import SectionBlock from './ui/SectionBlock.vue'
import UseCaseCard from './ui/UseCaseCard.vue'
</script>

<template>
  <SectionBlock id="features" :title="content.features.title" :lead="content.features.lead">
    <div class="grid gap-3 lg:grid-cols-5">
      <UseCaseCard v-reveal v-bind="content.features.audio" class="lg:col-span-2">
        <AudioArt />
      </UseCaseCard>

      <UseCaseCard
        v-reveal="120"
        :title="content.features.camera.title"
        :body="content.features.camera.body"
        class="lg:col-span-3"
      >
        <FlowDiagram :steps="content.features.camera.flow" />
      </UseCaseCard>

      <UseCaseCard
        v-reveal
        :title="content.features.queue.title"
        :body="content.features.queue.body"
        class="lg:col-span-5"
      >
        <QueueDemo />
      </UseCaseCard>
    </div>

    <dl class="mt-14 border-t border-ink">
      <div
        v-for="(item, index) in content.features.promises"
        :key="index"
        v-reveal="index * 80"
        class="grid gap-1 border-b border-zinc-200 py-5 md:grid-cols-2 md:gap-12"
      >
        <dt class="text-xl font-semibold">{{ item.title }}</dt>
        <dd class="text-zinc-600 md:justify-self-end md:self-center">{{ item.body }}</dd>
      </div>
    </dl>
  </SectionBlock>
</template>
