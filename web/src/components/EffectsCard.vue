<script setup lang="ts">
import { computed } from 'vue'
import { Rabbit, Turtle, WandSparkles } from 'lucide-vue-next'
import EffectPreview from './EffectPreview.vue'
import { EFFECTS, effectInfo } from '@/constants/effects'
import { LIMITS, type ControlParams, type DeviceStatus, type EffectId } from '@/types/device'

const props = defineProps<{ status: DeviceStatus; disabled?: boolean }>()
const emit = defineEmits<{ change: [params: ControlParams] }>()

/** Older firmware doesn't report `effect` at all. */
const supported = computed(() => props.status.effect !== null)
const current = computed(() => effectInfo(props.status.effect))
const locked = computed(() => props.disabled || !supported.value)

function select(id: EffectId) {
  if (id !== props.status.effect) emit('change', { effect: id })
}

function percent(value: number, key: 'speed' | 'intensity') {
  const { min, max } = LIMITS[key]
  return `${((value - min) / (max - min)) * 100}%`
}

function onSlider(key: 'speed' | 'intensity', e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (value === props.status[key]) return
  emit('change', key === 'speed' ? { speed: value } : { intensity: value })
}
</script>

<template>
  <section class="card" aria-labelledby="effects-title">
    <div class="flex items-center justify-between gap-3">
      <h2 id="effects-title" class="card-title">Effects</h2>
      <Transition name="swap" mode="out-in">
        <p v-if="current" :key="current.id" class="truncate text-xs font-bold text-fg-muted">
          {{ current.description }}
        </p>
      </Transition>
    </div>

    <p
      v-if="!supported"
      class="mt-4 flex items-start gap-2 rounded-2xl bg-grape/10 px-4 py-3 text-xs leading-relaxed font-semibold text-grape"
    >
      <WandSparkles class="mt-px size-4 shrink-0" />
      Your controller's firmware doesn't support effects yet. Upload the updated firmware and the effects here
      will start working.
    </p>

    <div class="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4" role="radiogroup" aria-label="Effect">
      <button
        v-for="(fx, i) in EFFECTS"
        :key="fx.id"
        type="button"
        role="radio"
        class="spring group flex animate-pop flex-col gap-2.5 rounded-2xl p-3 text-left hover:-translate-y-0.5 active:scale-95 disabled:pointer-events-none"
        :class="[
          status.effect === fx.id ? 'bg-white shadow-lg ring-2 shadow-fg/10 ring-fg' : 'bg-surface-2 hover:bg-white',
          !supported && 'opacity-60',
        ]"
        :style="{ animationDelay: `${i * 35}ms` }"
        :aria-checked="status.effect === fx.id"
        :title="fx.description"
        :disabled="locked"
        @click="select(fx.id)"
      >
        <EffectPreview
          :effect="fx.id"
          :color="status.color"
          :speed="status.effect === fx.id ? status.speed : 50"
          :dots="8"
        />
        <span class="text-xs font-extrabold" :class="status.effect === fx.id ? 'text-fg' : 'text-fg-muted'">
          {{ fx.name }}
        </span>
      </button>
    </div>

    <!-- Speed / intensity: only for animated effects -->
    <Transition name="expand">
      <div v-if="supported && current?.animated" class="overflow-hidden">
        <div class="mt-6 space-y-4">
          <div>
            <div class="flex items-center justify-between text-sm font-bold">
              <span class="text-fg-muted">Speed</span>
              <span class="rounded-full bg-surface-2 px-3 py-1 text-xs tabular-nums">{{ status.speed }}</span>
            </div>
            <div class="flex items-center gap-3">
              <Turtle class="size-4 shrink-0 text-fg-subtle" :stroke-width="2.5" />
              <input
                type="range"
                class="range"
                :min="LIMITS.speed.min"
                :max="LIMITS.speed.max"
                step="1"
                :value="status.speed"
                :disabled="locked"
                :style="{ '--fill': percent(status.speed, 'speed'), '--track-fill': 'var(--color-grape)' }"
                aria-label="Animation speed"
                @input="onSlider('speed', $event)"
              />
              <Rabbit class="size-5 shrink-0 text-grape" :stroke-width="2.5" />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-sm font-bold">
              <span class="text-fg-muted">Intensity</span>
              <span class="rounded-full bg-surface-2 px-3 py-1 text-xs tabular-nums">{{ status.intensity }}</span>
            </div>
            <div class="flex items-center gap-3">
              <span class="w-4 shrink-0 text-center text-xs font-black text-fg-subtle">–</span>
              <input
                type="range"
                class="range"
                :min="LIMITS.intensity.min"
                :max="LIMITS.intensity.max"
                step="1"
                :value="status.intensity"
                :disabled="locked"
                :style="{ '--fill': percent(status.intensity, 'intensity'), '--track-fill': 'var(--color-coral)' }"
                aria-label="Animation intensity"
                @input="onSlider('intensity', $event)"
              />
              <span class="w-5 shrink-0 text-center text-sm font-black text-coral">+</span>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.expand-enter-active,
.expand-leave-active {
  transition:
    opacity 300ms ease,
    max-height 400ms var(--ease-out-soft);
  max-height: 14rem;
}
.expand-enter-from,
.expand-leave-to {
  opacity: 0;
  max-height: 0;
}
.swap-enter-active,
.swap-leave-active {
  transition:
    opacity 200ms ease,
    transform 250ms var(--ease-spring);
}
.swap-enter-from {
  opacity: 0;
  transform: translateY(4px);
}
.swap-leave-to {
  opacity: 0;
}
</style>
