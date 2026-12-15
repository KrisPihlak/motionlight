<script setup lang="ts">
import { computed } from 'vue'
import type { EffectId } from '@/types/device'
import { effectDuration } from '@/constants/effects'

/** A tiny animated LED strip that imitates a firmware effect. */
const props = withDefaults(defineProps<{ effect: EffectId; color: string; speed?: number; dots?: number }>(), {
  speed: 50,
  dots: 12,
})

const FIRE = ['#ff3b00', '#ff7a00', '#ffb000', '#ff5a00']

const duration = computed(() => effectDuration(props.effect, props.speed))

function dotStyle(i: number): Record<string, string> {
  const d = duration.value
  const n = props.dots
  switch (props.effect) {
    case 'solid':
      return { background: props.color }
    case 'pulse':
      return { background: props.color, animation: `fx-pulse ${d}s ease-in-out infinite` }
    case 'rainbow':
      return {
        background: `hsl(${(i * 360) / n} 95% 60%)`,
        animation: `fx-hue ${d}s linear infinite`,
      }
    case 'color_fade':
      return { background: 'hsl(0 95% 60%)', animation: `fx-hue ${d}s linear infinite` }
    case 'chase':
      return {
        background: props.color,
        animation: `fx-chase ${d}s linear infinite`,
        animationDelay: `${-d + (i * d) / n}s`,
      }
    case 'theater':
      return {
        background: props.color,
        animation: `fx-theater ${d}s steps(1, end) infinite`,
        animationDelay: `${-((i % 3) * d) / 3}s`,
      }
    case 'fire':
      return {
        background: FIRE[i % FIRE.length]!,
        animation: `fx-flicker ${(0.35 + ((i * 7) % 5) * 0.12) * d}s ease-in-out infinite alternate`,
        animationDelay: `${-((i * 3) % 7) * 0.1}s`,
      }
    case 'sparkle':
      return {
        background: props.color,
        animation: `fx-sparkle ${d * (0.8 + ((i * 5) % 7) * 0.15)}s linear infinite`,
        animationDelay: `${-((i * 11) % 13) * 0.17}s`,
      }
  }
}
</script>

<template>
  <div class="flex items-center justify-between gap-[3px]" aria-hidden="true">
    <span
      v-for="i in dots"
      :key="i"
      class="aspect-square flex-1 rounded-full transition-[background-color] duration-500"
      :style="dotStyle(i - 1)"
    />
  </div>
</template>
