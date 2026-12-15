<script setup lang="ts">
import { computed } from 'vue'
import { luminance } from '@/utils/format'

/** Soft drifting colour blobs; the main one follows the LED colour while the light is on. */
const props = defineProps<{ color?: string }>()

const main = computed(() => {
  // Very dark LED colours would muddy the page — fall back to a warm peach.
  if (!props.color || luminance(props.color) < 0.06) return '#ffc29a'
  return props.color
})
</script>

<template>
  <div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
    <div
      class="absolute -top-[20vh] -left-[15vw] size-[70vmax] animate-drift-a rounded-full opacity-35 blur-[90px] transition-[background-color] duration-1000"
      :style="{ backgroundColor: main }"
    />
    <div
      class="absolute -top-[10vh] -right-[20vw] size-[55vmax] animate-drift-b rounded-full bg-[#c9b8ff] opacity-40 blur-[90px]"
    />
    <div
      class="absolute -bottom-[25vh] left-[10vw] size-[60vmax] animate-drift-c rounded-full bg-[#9ee7ff] opacity-35 blur-[100px]"
    />
  </div>
</template>
