<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { WifiOff } from 'lucide-vue-next'
import AppHeader from '@/components/AppHeader.vue'
import AmbientBackground from '@/components/AmbientBackground.vue'
import LightCard from '@/components/LightCard.vue'
import ColorCard from '@/components/ColorCard.vue'
import EffectsCard from '@/components/EffectsCard.vue'
import DeviceSettingsCard from '@/components/DeviceSettingsCard.vue'
import { useDevice } from '@/composables/useDevice'

const { state, status, isOnline, control, connect } = useDevice()

const controlsDisabled = computed(() => !isOnline.value)
const settingsOpen = ref(false)
const ambient = computed(() => (status.value?.power ? status.value.color : undefined))

// Close settings once a (new) connection succeeds.
watch(
  () => state.connection,
  (c, prev) => {
    if (c === 'online' && prev === 'connecting' && settingsOpen.value) settingsOpen.value = false
  },
)
</script>

<template>
  <AmbientBackground :color="ambient" />

  <div class="mx-auto w-full max-w-5xl px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-24 sm:px-6 sm:pt-10">
    <AppHeader
      :connection="state.connection"
      :settings-open="settingsOpen"
      @toggle-settings="settingsOpen = !settingsOpen"
    />

    <main class="mt-7">
      <Transition name="drop">
        <div v-if="settingsOpen" id="device-settings" class="mb-5">
          <DeviceSettingsCard
            :base-url="state.baseUrl"
            :connection="state.connection"
            :status="status"
            :last-updated="state.lastUpdated"
            :last-error="state.lastError"
            @connect="connect"
          />
        </div>
      </Transition>

      <Transition name="drop">
        <div
          v-if="state.connection === 'offline'"
          class="mb-5 flex items-start gap-3 rounded-3xl border border-bad/15 bg-white/85 px-5 py-4 text-sm shadow-lg shadow-bad/10 backdrop-blur"
          role="alert"
        >
          <span class="grid size-9 shrink-0 place-items-center rounded-full bg-bad/10 text-bad">
            <WifiOff class="size-4" :stroke-width="2.5" />
          </span>
          <div class="flex-1">
            <p class="font-extrabold">Can't reach the lights</p>
            <p class="mt-0.5 font-semibold text-fg-muted">
              {{ state.lastError || 'No response' }} at
              <span class="font-mono text-xs">{{ state.baseUrl }}</span>. Retrying…
            </p>
          </div>
          <button
            v-if="!settingsOpen"
            type="button"
            class="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-bold text-fg-muted hover:text-fg"
            @click="settingsOpen = true"
          >
            Change address
          </button>
        </div>
      </Transition>

      <div
        v-if="status"
        class="grid grid-cols-1 items-start gap-5 transition-opacity duration-300 lg:grid-cols-2 lg:gap-6"
        :class="{ 'opacity-60': controlsDisabled }"
      >
        <div class="flex flex-col gap-5 lg:gap-6">
          <LightCard class="animate-rise" :status="status" :disabled="controlsDisabled" @change="control" />
          <EffectsCard
            class="animate-rise [animation-delay:120ms]"
            :status="status"
            :disabled="controlsDisabled"
            @change="control"
          />
        </div>
        <ColorCard
          class="animate-rise [animation-delay:200ms]"
          :status="status"
          :disabled="controlsDisabled"
          @change="control"
        />
      </div>

      <div v-else class="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6" aria-hidden="true">
        <div class="card h-80 animate-pulse" />
        <div class="card h-80 animate-pulse" />
      </div>
    </main>
  </div>
</template>

<style scoped>
.drop-enter-active,
.drop-leave-active {
  transition: all 350ms var(--ease-spring);
}
.drop-enter-from,
.drop-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.98);
}
</style>
