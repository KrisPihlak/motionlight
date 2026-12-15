<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, X } from 'lucide-vue-next'
import { useToasts } from '@/composables/useToasts'

const { toasts, dismiss } = useToasts()
const icons = { error: CircleAlert, success: CircleCheck, info: Info }
const tone = { error: 'text-bad', success: 'text-ok', info: 'text-sky' }
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-end"
    aria-live="polite"
  >
    <TransitionGroup name="toast">
      <div
        v-for="t in toasts"
        :key="t.id"
        class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-white bg-white/95 px-4 py-3 text-sm font-semibold shadow-xl shadow-fg/15 backdrop-blur"
        :role="t.kind === 'error' ? 'alert' : 'status'"
      >
        <component :is="icons[t.kind]" class="mt-0.5 size-4 shrink-0" :class="tone[t.kind]" />
        <p class="flex-1 leading-snug">{{ t.message }}</p>
        <button
          type="button"
          class="-m-1 rounded-md p-1 text-fg-subtle hover:text-fg"
          aria-label="Dismiss"
          @click="dismiss(t.id)"
        >
          <X class="size-4" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: all 260ms var(--ease-out-soft);
}
.toast-enter-from {
  opacity: 0;
  transform: translateY(12px) scale(0.98);
}
.toast-leave-to {
  opacity: 0;
  transform: translateX(16px);
}
.toast-leave-active {
  position: absolute;
}
</style>
