<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Lightbulb, Power, Radar } from 'lucide-vue-next'
import { LIMITS, type ControlParams, type DeviceStatus } from '@/types/device'
import { clamp } from '@/services/esp32Api'
import { formatDuration, rgba } from '@/utils/format'
import { effectDuration } from '@/constants/effects'

const props = defineProps<{ status: DeviceStatus; disabled?: boolean }>()
const emit = defineEmits<{ change: [params: ControlParams] }>()

/**
 * The firmware has two settings (power + mode), but users think in three states.
 *  Off  → power=0 (firmware switches to manual)
 *  On   → power=1 (firmware switches to manual)
 *  Auto → mode=auto (motion sensor controls power)
 */
type LightMode = 'off' | 'on' | 'auto'

const OPTIONS: { value: LightMode; label: string; icon: typeof Power; tint: string }[] = [
  { value: 'off', label: 'Off', icon: Power, tint: 'text-fg' },
  { value: 'on', label: 'On', icon: Lightbulb, tint: 'text-sun' },
  { value: 'auto', label: 'Auto', icon: Radar, tint: 'text-sky' },
]
const TIMEOUT_PRESETS = [15, 30, 60, 300, 900, 3600]

const selected = computed<LightMode>(() =>
  props.status.mode === 'auto' ? 'auto' : props.status.power ? 'on' : 'off',
)
const selectedIndex = computed(() => OPTIONS.findIndex((o) => o.value === selected.value))

function select(mode: LightMode) {
  if (mode === selected.value) return
  emit('change', mode === 'auto' ? { mode: 'auto' } : { power: mode === 'on' })
}

const explanation = computed(() => {
  const s = props.status
  if (s.mode !== 'auto') return s.power ? 'Stays on until you turn it off' : 'Stays off until you turn it on'
  if (s.motionDetected) return 'Motion detected — hello there!'
  return s.power
    ? `Turns off ${formatDuration(s.timeoutSeconds)} after the last motion`
    : 'Waiting for motion…'
})

/** Lamp preview: the real LED colour (or an imitation of the effect), glow scaled by brightness. */
const intensity = computed(() => props.status.brightness / LIMITS.brightness.max)
const effect = computed(() => props.status.effect ?? 'solid')
const fxSeconds = computed(() => effectDuration(effect.value, props.status.speed))
const lampColor = computed(() => {
  if (effect.value === 'fire') return '#FF6A00'
  if (effect.value === 'rainbow' || effect.value === 'color_fade') return '#FF3B5C'
  return props.status.color
})
const lampStyle = computed(() => {
  if (!props.status.power) return {}
  const c = lampColor.value
  const highlight = 'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.9), transparent 45%)'
  const body =
    effect.value === 'rainbow'
      ? 'conic-gradient(from 0deg, #ff4d4d, #ffd23f, #4dff88, #3fd2ff, #6b5bff, #ff4dd8, #ff4d4d)'
      : `radial-gradient(circle at 35% 30%, ${c} 20%, ${rgba(c, 0.85)} 70%)`
  const d = fxSeconds.value
  const animation =
    effect.value === 'rainbow' || effect.value === 'color_fade'
      ? `breathe 4s ease-in-out infinite, fx-hue ${d}s linear infinite`
      : effect.value === 'fire'
        ? `fx-flicker ${0.35 * d}s ease-in-out infinite alternate`
        : 'breathe 4s ease-in-out infinite'
  return {
    background: `${highlight}, ${body}`,
    boxShadow: `0 20px 50px -10px ${rgba(c, 0.45 + 0.4 * intensity.value)}, inset 0 -8px 20px ${rgba('#000000', 0.12)}`,
    animation,
  }
})
const haloStyle = computed(() => {
  const d = fxSeconds.value
  const animation =
    effect.value === 'pulse'
      ? `fx-pulse ${d}s ease-in-out infinite`
      : effect.value === 'rainbow' || effect.value === 'color_fade'
        ? `fx-hue-blur ${d}s linear infinite`
        : undefined
  return {
    backgroundColor: lampColor.value,
    opacity: 0.25 + 0.45 * intensity.value,
    ...(animation && { animation }),
  }
})

// Custom timeout (seconds), committed on blur / Enter.
const customDraft = ref(String(props.status.timeoutSeconds))
const editingCustom = ref(false)
watch(
  () => props.status.timeoutSeconds,
  (t) => {
    if (!editingCustom.value) customDraft.value = String(t)
  },
)
function setTimeoutSeconds(seconds: number) {
  const s = clamp(Math.round(seconds), LIMITS.timeoutSeconds.min, LIMITS.timeoutSeconds.max)
  if (s !== props.status.timeoutSeconds) emit('change', { timeoutSeconds: s })
  return s
}
function commitCustom() {
  editingCustom.value = false
  const n = Number(customDraft.value)
  customDraft.value = String(n > 0 ? setTimeoutSeconds(n) : props.status.timeoutSeconds)
}
</script>

<template>
  <section class="card" aria-labelledby="light-title">
    <h2 id="light-title" class="card-title">Light</h2>

    <!-- Lamp + state -->
    <div class="mt-5 flex items-center gap-6 sm:gap-8">
      <div class="relative shrink-0" aria-hidden="true">
        <Transition name="halo">
          <div
            v-if="status.power"
            class="absolute -inset-5 animate-breathe rounded-full blur-2xl transition-[background-color,opacity] duration-700"
            :style="haloStyle"
          />
        </Transition>
        <div
          class="relative grid size-28 place-items-center rounded-full transition-all duration-700 ease-out-soft sm:size-32"
          :class="!status.power && 'bg-surface-2 shadow-[inset_0_4px_12px_rgba(60,40,90,0.08)]'"
          :style="lampStyle"
        >
          <Power v-if="!status.power" class="size-9 text-fg-subtle/70" :stroke-width="2.25" />
        </div>
        <!-- motion ripple -->
        <span
          v-if="status.mode === 'auto' && status.motionDetected"
          class="absolute inset-0 animate-ping rounded-full border-4 border-sky/50 [animation-duration:1.8s]"
        />
      </div>

      <div class="min-w-0" aria-live="polite">
        <Transition name="swap" mode="out-in">
          <p :key="String(status.power)" class="text-5xl font-black tracking-tight sm:text-6xl">
            {{ status.power ? 'On' : 'Off' }}
          </p>
        </Transition>
        <Transition name="swap" mode="out-in">
          <p :key="explanation" class="mt-1 text-sm font-semibold text-fg-muted">{{ explanation }}</p>
        </Transition>
      </div>
    </div>

    <!-- Off / On / Auto -->
    <div class="relative mt-7 grid grid-cols-3 rounded-full bg-surface-2 p-1.5" role="radiogroup" aria-label="Light mode">
      <span
        class="absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-0.75rem)/3)] rounded-full bg-white shadow-md shadow-fg/10 transition-transform duration-500 ease-[var(--ease-spring)]"
        :style="{ transform: `translateX(${selectedIndex * 100}%)` }"
        aria-hidden="true"
      />
      <button
        v-for="o in OPTIONS"
        :key="o.value"
        type="button"
        role="radio"
        class="group relative z-10 flex items-center justify-center gap-2 rounded-full py-3 text-sm font-extrabold transition-colors duration-200 disabled:opacity-50"
        :class="selected === o.value ? 'text-fg' : 'text-fg-subtle hover:text-fg-muted'"
        :aria-checked="selected === o.value"
        :disabled="disabled"
        @click="select(o.value)"
      >
        <component
          :is="o.icon"
          class="spring size-[18px] group-active:scale-75"
          :class="selected === o.value ? [o.tint, 'scale-110'] : ''"
          :stroke-width="2.5"
        />
        {{ o.label }}
      </button>
    </div>

    <!-- Auto settings -->
    <Transition name="expand">
      <div v-if="selected === 'auto'" class="overflow-hidden">
        <div class="mt-5 rounded-3xl bg-sky/[0.07] p-4 sm:p-5">
          <div class="flex items-center justify-between text-sm font-bold">
            <span class="text-fg-muted">Motion sensor</span>
            <span
              class="flex items-center gap-2 rounded-full px-3 py-1 text-xs transition-colors duration-300"
              :class="status.motionDetected ? 'bg-ok/15 text-ok' : 'bg-white text-fg-subtle'"
            >
              <span class="relative flex size-2">
                <span v-if="status.motionDetected" class="absolute size-full animate-ping rounded-full bg-ok" />
                <span class="relative size-2 rounded-full" :class="status.motionDetected ? 'bg-ok' : 'bg-fg-subtle/50'" />
              </span>
              {{ status.motionDetected ? 'Motion!' : 'All quiet' }}
            </span>
          </div>

          <div class="mt-4 flex items-center justify-between text-sm font-bold">
            <span class="text-fg-muted">Turn off after</span>
            <span class="tabular-nums">{{ formatDuration(status.timeoutSeconds) }}</span>
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Turn off after">
            <button
              v-for="t in TIMEOUT_PRESETS"
              :key="t"
              type="button"
              class="chip"
              :class="status.timeoutSeconds !== t && 'bg-white'"
              :aria-pressed="status.timeoutSeconds === t"
              :disabled="disabled"
              @click="setTimeoutSeconds(t)"
            >
              {{ formatDuration(t) }}
            </button>
            <span class="relative w-24">
              <input
                v-model="customDraft"
                type="number"
                inputmode="numeric"
                class="input rounded-full border py-1.5 pr-8 pl-3 text-xs tabular-nums"
                :min="LIMITS.timeoutSeconds.min"
                :max="LIMITS.timeoutSeconds.max"
                :disabled="disabled"
                aria-label="Custom delay in seconds"
                title="Custom delay (5–3600 seconds)"
                @focus="editingCustom = true"
                @blur="commitCustom"
                @keydown.enter="($event.target as HTMLInputElement).blur()"
              />
              <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-bold text-fg-subtle">s</span>
            </span>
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
  max-height: 22rem;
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
    transform 300ms var(--ease-spring);
}
.swap-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.96);
}
.swap-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.halo-enter-active,
.halo-leave-active {
  transition: opacity 700ms ease;
}
.halo-enter-from,
.halo-leave-to {
  opacity: 0 !important;
}
</style>
