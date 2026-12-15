/** Operating mode reported by / accepted by the firmware. */
export type DeviceMode = 'auto' | 'manual'

/** Animation effects supported by the firmware. */
export const EFFECT_IDS = [
  'solid',
  'pulse',
  'rainbow',
  'color_fade',
  'chase',
  'theater',
  'fire',
  'sparkle',
] as const
export type EffectId = (typeof EFFECT_IDS)[number]

export function isEffectId(value: unknown): value is EffectId {
  return typeof value === 'string' && (EFFECT_IDS as readonly string[]).includes(value)
}

/** Response body of `GET /api/status`. */
export interface DeviceStatus {
  power: boolean
  mode: DeviceMode
  /** 1–70 (firmware-enforced power limit). */
  brightness: number
  /** `#RRGGBB` */
  color: string
  /**
   * Current animation. `null` when the firmware predates effects support
   * (the field is missing from the status response).
   */
  effect: EffectId | null
  /** Animation speed 1–100. */
  speed: number
  /** Animation intensity 1–100. */
  intensity: number
  timeoutSeconds: number
  motionDetected: boolean
  wifiConnected: boolean
  ip: string
}

/**
 * Parameters accepted by `POST /api/control`.
 * All fields are optional — send only what changed.
 */
export interface ControlParams {
  power?: boolean
  mode?: DeviceMode
  brightness?: number
  color?: string
  effect?: EffectId
  speed?: number
  intensity?: number
  timeoutSeconds?: number
}

/** Fields the user can change from the UI. */
export type ControlField = keyof ControlParams

export type ConnectionState = 'connecting' | 'online' | 'offline'

/** Firmware limits — keep in sync with the ESP32 sketch. */
export const LIMITS = {
  brightness: { min: 1, max: 70 },
  speed: { min: 1, max: 100 },
  intensity: { min: 1, max: 100 },
  timeoutSeconds: { min: 5, max: 3600 },
} as const
