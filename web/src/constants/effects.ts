import type { EffectId } from '@/types/device'

export interface EffectInfo {
  id: EffectId
  name: string
  description: string
  /** Whether the selected colour is used by this effect. */
  usesColor: boolean
  /** Whether speed / intensity have any effect. */
  animated: boolean
}

export const EFFECTS: EffectInfo[] = [
  { id: 'solid', name: 'Solid', description: 'Steady selected colour', usesColor: true, animated: false },
  { id: 'pulse', name: 'Breathe', description: 'Gently pulses your colour', usesColor: true, animated: true },
  { id: 'rainbow', name: 'Rainbow', description: 'Rainbow flowing along the strip', usesColor: false, animated: true },
  { id: 'color_fade', name: 'Colour fade', description: 'Slowly cycles through colours', usesColor: false, animated: true },
  { id: 'chase', name: 'Chase', description: 'A light running with a fading tail', usesColor: true, animated: true },
  { id: 'theater', name: 'Theater', description: 'Marching dotted lights', usesColor: true, animated: true },
  { id: 'fire', name: 'Fire', description: 'Warm, flickering flames', usesColor: false, animated: true },
  { id: 'sparkle', name: 'Sparkle', description: 'White twinkles over your colour', usesColor: true, animated: true },
]

export const effectInfo = (id: EffectId | null) => EFFECTS.find((e) => e.id === id)

const BASE_SECONDS: Record<EffectId, number> = {
  solid: 1,
  pulse: 2.2,
  rainbow: 3,
  color_fade: 6,
  chase: 1.4,
  theater: 0.9,
  fire: 1,
  sparkle: 1.6,
}

/**
 * Cycle length (seconds) for an effect's on-screen animation.
 * Faster speed → shorter cycle (≈2.2× slower at speed 1, ≈5× faster at 100).
 * Only an approximation of the firmware's timing.
 */
export function effectDuration(id: EffectId, speed: number): number {
  return BASE_SECONDS[id] * (2.2 - 2 * (speed / 100))
}
