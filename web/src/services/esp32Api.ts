import { LIMITS, isEffectId, type ControlParams, type DeviceStatus } from '@/types/device'
/** ESP32 API server on the local network. Can be changed from the Device card. */
export const DEFAULT_BASE_URL = import.meta.env.DEV
  ? 'http://192.168.0.19'
  : window.location.origin

const REQUEST_TIMEOUT_MS = 4000
const HEX_COLOR = /^#[0-9a-f]{6}$/i

export class DeviceError extends Error {
  constructor(
    message: string,
    readonly kind: 'network' | 'timeout' | 'http' | 'invalid',
  ) {
    super(message)
    this.name = 'DeviceError'
  }
}

/**
 * Turns user input like `192.168.0.19` or `http://esp.local/`
 * into a canonical base URL (no trailing slash). Returns `null` if unusable.
 */
export function normalizeBaseUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  const withScheme = /^[a-z]+:\/\//i.test(raw) ? raw : `http://${raw}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`
  } catch {
    return null
  }
}

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/**
 * Validates and serialises control params into a form body.
 * Throws before sending anything, because the firmware applies params in
 * sequence and may partially apply a request with one bad value.
 */
export function encodeControlParams(params: ControlParams): URLSearchParams {
  const body = new URLSearchParams()

  const setInt = (key: keyof typeof LIMITS, value: number | undefined, label: string) => {
    if (value === undefined) return
    const { min, max } = LIMITS[key]
    const n = Math.round(value)
    if (!Number.isFinite(n) || n < min || n > max) {
      throw new DeviceError(`${label} must be ${min}–${max}`, 'invalid')
    }
    body.set(key, String(n))
  }

  if (params.power !== undefined) body.set('power', params.power ? '1' : '0')
  if (params.mode !== undefined) {
    if (params.mode !== 'auto' && params.mode !== 'manual') {
      throw new DeviceError(`Invalid mode: ${params.mode}`, 'invalid')
    }
    body.set('mode', params.mode)
  }
  setInt('brightness', params.brightness, 'Brightness')
  if (params.color !== undefined) {
    if (!HEX_COLOR.test(params.color)) {
      throw new DeviceError(`Invalid colour: ${params.color}`, 'invalid')
    }
    body.set('color', params.color.toUpperCase())
  }
  if (params.effect !== undefined) {
    if (!isEffectId(params.effect)) throw new DeviceError(`Unknown effect: ${params.effect}`, 'invalid')
    body.set('effect', params.effect)
  }
  setInt('speed', params.speed, 'Speed')
  setInt('intensity', params.intensity, 'Intensity')
  setInt('timeoutSeconds', params.timeoutSeconds, 'Timeout (seconds)')
  return body
}

/** Reads an optional 1–100 style number, falling back when missing (older firmware). */
function numberOr(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback
}

function parseStatus(data: unknown): DeviceStatus {
  const d = data as Partial<Record<keyof DeviceStatus, unknown>> | null
  if (
    !d ||
    typeof d.power !== 'boolean' ||
    (d.mode !== 'auto' && d.mode !== 'manual') ||
    typeof d.brightness !== 'number' ||
    typeof d.color !== 'string' ||
    typeof d.timeoutSeconds !== 'number'
  ) {
    throw new DeviceError('Device returned an unexpected status payload', 'invalid')
  }
  return {
    power: d.power,
    mode: d.mode,
    brightness: d.brightness,
    color: HEX_COLOR.test(d.color) ? d.color.toUpperCase() : '#FFFFFF',
    // Older firmware has no effect fields. An unrecognised effect name is shown as "Solid".
    effect: typeof d.effect === 'string' ? (isEffectId(d.effect) ? d.effect : 'solid') : null,
    speed: numberOr(d.speed, 50, LIMITS.speed.min, LIMITS.speed.max),
    intensity: numberOr(d.intensity, 50, LIMITS.intensity.min, LIMITS.intensity.max),
    timeoutSeconds: d.timeoutSeconds,
    motionDetected: d.motionDetected === true,
    wifiConnected: d.wifiConnected !== false,
    ip: typeof d.ip === 'string' ? d.ip : '',
  }
}

async function request(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new DeviceError(text.trim() || `Device responded with HTTP ${res.status}`, 'http')
    }
    return res
  } catch (err) {
    if (err instanceof DeviceError) throw err
    if (controller.signal.aborted) throw new DeviceError('Device did not respond in time', 'timeout')
    throw new DeviceError('Device is unreachable', 'network')
  } finally {
    clearTimeout(timer)
  }
}

/** `GET /api/status` */
export async function getStatus(baseUrl: string): Promise<DeviceStatus> {
  const res = await request(`${baseUrl}/api/status`)
  let json: unknown
  try {
    json = await res.json()
  } catch {
    throw new DeviceError('Device returned invalid JSON', 'invalid')
  }
  return parseStatus(json)
}

/** `POST /api/control` with a form-urlencoded body containing only the given fields. */
export async function sendControl(baseUrl: string, params: ControlParams): Promise<void> {
  const body = encodeControlParams(params)
  if ([...body.keys()].length === 0) return
  // URLSearchParams body → browser sets application/x-www-form-urlencoded
  // (a CORS "simple request", so no preflight is needed).
  await request(`${baseUrl}/api/control`, { method: 'POST', body })
}
