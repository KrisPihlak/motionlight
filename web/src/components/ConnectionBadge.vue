<script setup lang="ts">
import { computed } from 'vue'
import type { ConnectionState } from '@/types/device'

const props = defineProps<{ state: ConnectionState }>()

const meta = computed(
  () =>
    ({
      online: { label: 'Online', dot: 'bg-ok', text: 'text-ok' },
      connecting: { label: 'Connecting', dot: 'bg-warn animate-pulse', text: 'text-warn' },
      offline: { label: 'Offline', dot: 'bg-bad', text: 'text-bad' },
    })[props.state],
)
</script>

<template>
  <span
    class="inline-flex items-center gap-2 rounded-full bg-white/80 px-3.5 py-1.5 text-xs font-extrabold shadow-sm shadow-fg/5 backdrop-blur transition-colors duration-300"
    :class="meta.text"
    role="status"
    :aria-label="`Device ${meta.label}`"
  >
    <span class="relative flex size-2">
      <span
        v-if="state === 'online'"
        class="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-50 [animation-duration:2.4s]"
      />
      <span class="relative inline-flex size-2 rounded-full" :class="meta.dot" />
    </span>
    {{ meta.label }}
  </span>
</template>
