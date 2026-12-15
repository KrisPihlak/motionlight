<script setup lang="ts">
import { computed } from 'vue'
import { Settings } from 'lucide-vue-next'
import ConnectionBadge from './ConnectionBadge.vue'
import type { ConnectionState } from '@/types/device'

defineProps<{ connection: ConnectionState; settingsOpen: boolean }>()
defineEmits<{ toggleSettings: [] }>()

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 5) return 'Good night'
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
})
</script>

<template>
  <header class="flex items-center justify-between gap-4">
    <div class="animate-rise">
      <p class="text-sm font-bold text-fg-muted">{{ greeting }} 👋</p>
      <h1 class="text-3xl font-black tracking-tight sm:text-4xl">Lights</h1>
    </div>

    <div class="flex items-center gap-2">
      <ConnectionBadge :state="connection" />
      <button
        type="button"
        class="grid size-10 place-items-center rounded-full bg-white/80 shadow-sm shadow-fg/5 backdrop-blur transition-all duration-300 hover:text-fg"
        :class="settingsOpen ? 'rotate-90 text-fg' : 'text-fg-muted'"
        aria-label="Device settings"
        title="Device settings"
        :aria-expanded="settingsOpen"
        aria-controls="device-settings"
        @click="$emit('toggleSettings')"
      >
        <Settings class="size-5" />
      </button>
    </div>
  </header>
</template>
