<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Plus, Sun, SunDim } from 'lucide-vue-next'
import { LIMITS, type ControlParams, type DeviceStatus } from '@/types/device'
import { luminance } from '@/utils/format'
import { EFFECTS, effectInfo } from '@/constants/effects'

const props = defineProps<{ status: DeviceStatus; disabled?: boolean }>()
const emit = defineEmits<{ change: [params: ControlParams] }>()

const PRESETS = [
  { name: 'Warm white', hex: '#FFC58A' },
  { name: 'Cool white', hex: '#F2F5FF' },
  { name: 'Amber', hex: '#FF8A1F' },
  { name: 'Red', hex: '#FF2020' },
  { name: 'Rose', hex: '#FF3D8B' },
  { name: 'Violet', hex: '#8B5CFF' },
  { name: 'Blue', hex: '#2F6BFF' },
  { name: 'Cyan', hex: '#22D3EE' },
  { name: 'Green', hex: '#2BD46A' },
]

const color = computed(() => props.status.color.toUpperCase())
/** Effects like Rainbow or Fire generate their own colours. */
const colorIgnored = computed(() => effectInfo(props.status.effect)?.usesColor === false)
const colorEffectNames = EFFECTS.filter((e) => e.usesColor)
  .map((e) => e.name)
  .join(', ')
  .replace(/, ([^,]*)$/, ' and $1')
const isPreset = computed(() => PRESETS.some((p) => p.hex === color.value))
const checkColor = (hex: string) => (luminance(hex) > 0.45 ? '#2a2140' : '#ffffff')
/** Slider accent: the LED colour, unless it's too pale or too dark to look cheerful. */
const trackColor = computed(() => {
  const l = luminance(color.value)
  return l > 0.7 || l < 0.06 ? 'var(--color-sun)' : color.value
})

function setColor(hex: string) {
  const upper = hex.toUpperCase()
  if (upper !== color.value) emit('change', { color: upper })
}

// Hex field
const hexDraft = ref(color.value)
const editingHex = ref(false)
watch(color, (c) => {
  if (!editingHex.value) hexDraft.value = c
})
function commitHex() {
  editingHex.value = false
  let v = hexDraft.value.trim()
  if (!v.startsWith('#')) v = `#${v}`
  if (/^#[0-9a-f]{3}$/i.test(v)) v = `#${[...v.slice(1)].map((c) => c + c).join('')}`
  const valid = /^#[0-9a-f]{6}$/i.test(v)
  if (valid) setColor(v)
  hexDraft.value = valid ? v.toUpperCase() : color.value
}

// Brightness
const { min, max } = LIMITS.brightness
const fill = computed(() => `${((props.status.brightness - min) / (max - min)) * 100}%`)
function onBrightness(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  if (value !== props.status.brightness) emit('change', { brightness: value })
}
</script>

<template>
  <section class="card" aria-labelledby="color-title">
    <div class="flex items-center justify-between">
      <h2 id="color-title" class="card-title">Colour</h2>
      <label class="flex items-center gap-2 text-xs font-bold text-fg-subtle">
        <span
          class="size-5 rounded-full shadow-inner ring-2 ring-white transition-colors duration-500"
          :style="{ backgroundColor: color }"
          aria-hidden="true"
        />
        <input
          v-model="hexDraft"
          class="w-[5.5rem] rounded-full bg-surface-2 px-2.5 py-1 font-mono text-xs font-bold text-fg-muted uppercase outline-none focus:bg-white focus:ring-2 focus:ring-grape/30"
          maxlength="7"
          spellcheck="false"
          autocomplete="off"
          aria-label="Hex colour"
          :disabled="disabled"
          @focus="editingHex = true"
          @blur="commitHex"
          @keydown.enter="($event.target as HTMLInputElement).blur()"
        />
      </label>
    </div>

    <!-- Presets + custom -->
    <div class="mt-5 grid grid-cols-5 gap-3 sm:gap-4" role="group" aria-label="Colour">
      <button
        v-for="(p, i) in PRESETS"
        :key="p.hex"
        type="button"
        class="spring grid aspect-square animate-pop place-items-center rounded-full shadow-md hover:-translate-y-1 hover:scale-110 active:scale-90 disabled:pointer-events-none disabled:opacity-40"
        :class="color === p.hex ? 'scale-110 ring-4 ring-white' : 'ring-1 ring-black/[0.06]'"
        :style="{ backgroundColor: p.hex, animationDelay: `${i * 40}ms`, boxShadow: `0 8px 18px -6px ${p.hex}` }"
        :title="p.name"
        :aria-label="p.name"
        :aria-pressed="color === p.hex"
        :disabled="disabled"
        @click="setColor(p.hex)"
      >
        <Transition name="tick">
          <Check v-if="color === p.hex" class="size-5" :stroke-width="3.5" :style="{ color: checkColor(p.hex) }" />
        </Transition>
      </button>

      <label
        class="spring relative grid aspect-square animate-pop cursor-pointer place-items-center rounded-full shadow-md hover:-translate-y-1 hover:scale-110 active:scale-90"
        :class="[!isPreset ? 'scale-110 ring-4 ring-white' : 'ring-1 ring-black/[0.06]', disabled && 'pointer-events-none opacity-40']"
        :style="[
          { animationDelay: `${PRESETS.length * 40}ms` },
          !isPreset
            ? { backgroundColor: color }
            : { background: 'conic-gradient(#f43f5e, #f59e0b, #84cc16, #22d3ee, #6366f1, #d946ef, #f43f5e)' },
        ]"
        title="Pick any colour"
      >
        <input
          type="color"
          class="absolute inset-0 size-full cursor-pointer rounded-full opacity-0"
          :value="color.toLowerCase()"
          :disabled="disabled"
          aria-label="Pick any colour"
          @input="setColor(($event.target as HTMLInputElement).value)"
        />
        <Check v-if="!isPreset" class="size-5" :stroke-width="3.5" :style="{ color: checkColor(color) }" />
        <Plus v-else class="size-5 text-white drop-shadow" :stroke-width="3.5" />
      </label>
    </div>

    <!-- Brightness -->
    <div class="mt-7">
      <div class="flex items-center justify-between text-sm font-bold">
        <span class="text-fg-muted">Brightness</span>
        <span class="rounded-full bg-surface-2 px-3 py-1 text-xs tabular-nums">{{ status.brightness }}%</span>
      </div>
      <div class="mt-1 flex items-center gap-3">
        <SunDim class="size-4 shrink-0 text-fg-subtle" :stroke-width="2.5" />
        <input
          type="range"
          class="range"
          :min="min"
          :max="max"
          step="1"
          :value="status.brightness"
          :disabled="disabled"
          :style="{ '--fill': fill, '--track-fill': trackColor }"
          aria-label="Brightness"
          :aria-valuetext="`${status.brightness} percent`"
          @input="onBrightness"
        />
        <Sun class="size-5 shrink-0 text-sun" :stroke-width="2.5" />
      </div>
      <p class="text-xs font-semibold text-fg-subtle">Max {{ max }}% to protect the power supply</p>
    </div>

    <Transition name="fade">
      <p
        v-if="colorIgnored"
        class="mt-4 rounded-2xl bg-grape/10 px-4 py-3 text-xs leading-relaxed font-semibold text-grape"
      >
        🌈 The {{ effectInfo(status.effect)?.name }} effect makes its own colours. The colour you pick here is
        used by {{ colorEffectNames }}.
      </p>
    </Transition>

    <Transition name="fade">
      <p
        v-if="!status.power"
        class="mt-4 rounded-2xl bg-sun/10 px-4 py-3 text-xs leading-relaxed font-semibold text-[#9a6200]"
      >
        💡 The light is off right now. Your colour and brightness are saved and will be used when it turns on.
      </p>
    </Transition>
  </section>
</template>

<style scoped>
.tick-enter-active {
  transition: transform 300ms var(--ease-spring);
}
.tick-enter-from {
  transform: scale(0) rotate(-45deg);
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 300ms ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
