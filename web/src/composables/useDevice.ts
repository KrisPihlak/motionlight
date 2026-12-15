import { computed, reactive, readonly } from 'vue'
import type { ConnectionState, ControlField, ControlParams, DeviceStatus } from '@/types/device'
import {
  DEFAULT_BASE_URL,
  DeviceError,
  getStatus,
  normalizeBaseUrl,
  sendControl,
} from '@/services/esp32Api'
import { useToasts } from './useToasts'

const STORAGE_KEY = 'esp32-led.baseUrl'
const POLL_INTERVAL_MS = 2000
/** Consecutive poll failures before an online device is shown as offline. */
const OFFLINE_AFTER_FAILURES = 2

const toast = useToasts()

function loadBaseUrl(): string {
  // `?device=192.168.0.19` overrides and persists the address.
  const fromQuery = normalizeBaseUrl(new URLSearchParams(location.search).get('device') ?? '')
  if (fromQuery) {
    saveBaseUrl(fromQuery)
    return fromQuery
  }
  let stored = ''
  try {
    stored = localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    /* storage unavailable */
  }
  // Ignore the old simulator setting from earlier builds.
  return (stored !== 'demo' && normalizeBaseUrl(stored)) || DEFAULT_BASE_URL
}

function saveBaseUrl(url: string) {
  try {
    localStorage.setItem(STORAGE_KEY, url)
  } catch {
    /* storage unavailable (private mode etc.) — keep in memory only */
  }
}

const initialUrl = loadBaseUrl()

const state = reactive({
  baseUrl: initialUrl,
  connection: 'connecting' as ConnectionState,
  /** Last status confirmed by the device (source of truth). */
  device: null as DeviceStatus | null,
  /** Local values shown while a change is being sent / confirmed. */
  overrides: {} as Partial<DeviceStatus>,
  lastUpdated: 0,
  lastError: '',
})

// ---- Internal bookkeeping (non-reactive) ----------------------------------

/** Bumped whenever a control request starts/finishes; polls that span a bump are stale. */
let epoch = 0
let failures = 0
let pollTimer: ReturnType<typeof setTimeout> | undefined
let polling = false
/** Fields with a request currently in flight (ref-counted). */
const inflight = new Map<keyof DeviceStatus, number>()
/** Per-field "latest value wins" queues so rapid slider moves coalesce. */
const senders = new Map<ControlField, { busy: boolean; queued?: ControlParams }>()

const markInflight = (fields: (keyof DeviceStatus)[], delta: 1 | -1) => {
  for (const f of fields) {
    const n = (inflight.get(f) ?? 0) + delta
    if (n <= 0) inflight.delete(f)
    else inflight.set(f, n)
  }
}

function applyStatus(status: DeviceStatus) {
  state.device = status
  state.lastUpdated = Date.now()
  state.lastError = ''
  failures = 0
  state.connection = 'online'
  // Drop overrides the device has now had a chance to confirm.
  for (const key of Object.keys(state.overrides) as (keyof DeviceStatus)[]) {
    if (!inflight.has(key)) delete state.overrides[key]
  }
}

async function refresh(): Promise<boolean> {
  const url = state.baseUrl
  if (!url) return false
  const startEpoch = epoch
  try {
    const status = await getStatus(url)
    // Ignore results from a different device or that predate a control change.
    if (url !== state.baseUrl || startEpoch !== epoch) return true
    applyStatus(status)
    return true
  } catch (err) {
    if (url !== state.baseUrl) return false
    failures++
    state.lastError = err instanceof Error ? err.message : String(err)
    if (state.connection !== 'online' || failures >= OFFLINE_AFTER_FAILURES) {
      state.connection = 'offline'
    }
    return false
  }
}

function schedulePoll(delay = POLL_INTERVAL_MS) {
  clearTimeout(pollTimer)
  if (!polling) return
  pollTimer = setTimeout(async () => {
    if (!document.hidden) await refresh()
    schedulePoll()
  }, delay)
}

function startPolling() {
  if (polling) return
  polling = true
  document.addEventListener('visibilitychange', onVisibility)
  schedulePoll(0)
}

function stopPolling() {
  polling = false
  clearTimeout(pollTimer)
  document.removeEventListener('visibilitychange', onVisibility)
}

function onVisibility() {
  if (!document.hidden) schedulePoll(0)
}

// ---- Control --------------------------------------------------------------

/** Status fields a control request is expected to affect. */
function affectedFields(params: ControlParams): (keyof DeviceStatus)[] {
  const fields = Object.keys(params) as (keyof DeviceStatus)[]
  if (params.power !== undefined) fields.push('mode') // firmware: power ⇒ manual
  return fields
}

async function runSend(field: ControlField, params: ControlParams) {
  const sender = senders.get(field) ?? { busy: false }
  senders.set(field, sender)
  if (sender.busy) {
    sender.queued = params
    return
  }
  sender.busy = true
  const fields = affectedFields(params)
  markInflight(fields, 1)
  epoch++
  let ok = false
  try {
    await sendControl(state.baseUrl, params)
    ok = true
  } catch (err) {
    const msg =
      err instanceof DeviceError && err.kind !== 'http'
        ? err.message
        : `Couldn't update ${field}: ${err instanceof Error ? err.message : err}`
    toast.error(msg)
  } finally {
    epoch++
    markInflight(fields, -1)
    sender.busy = false
  }

  const next = sender.queued
  sender.queued = undefined
  if (next) {
    void runSend(field, next)
    return
  }
  if (!ok) {
    // Roll back the optimistic value for this field.
    for (const f of fields) if (!inflight.has(f)) delete state.overrides[f]
  }
  // Reconcile with the device — status is the source of truth.
  await refresh()
  schedulePoll()
}

function control(params: ControlParams) {
  if (!state.baseUrl) return
  const field = Object.keys(params)[0] as ControlField | undefined
  if (!field) return
  // Optimistic UI
  const o = state.overrides
  if (params.power !== undefined) {
    o.power = params.power
    o.mode = 'manual'
  }
  if (params.mode !== undefined) o.mode = params.mode
  if (params.brightness !== undefined) o.brightness = params.brightness
  if (params.color !== undefined) o.color = params.color.toUpperCase()
  if (params.effect !== undefined) o.effect = params.effect
  if (params.speed !== undefined) o.speed = params.speed
  if (params.intensity !== undefined) o.intensity = params.intensity
  if (params.timeoutSeconds !== undefined) o.timeoutSeconds = params.timeoutSeconds
  void runSend(field, params)
}

// ---- Connection setup -----------------------------------------------------

/** Validate, persist and connect to a new base URL. Resolves to whether the device answered. */
async function connect(input: string): Promise<boolean> {
  const url = normalizeBaseUrl(input)
  if (!url) {
    toast.error('Enter a valid address, e.g. 192.168.1.50 or http://esp32.local')
    return false
  }
  const changed = url !== state.baseUrl
  state.baseUrl = url
  saveBaseUrl(url)
  if (changed) {
    state.device = null
    state.overrides = {}
    failures = 0
  }
  state.connection = 'connecting'
  const ok = await refresh()
  if (ok) toast.success('Connected to device')
  else toast.error(`Can't reach ${url}: ${state.lastError}`)
  startPolling()
  schedulePoll()
  return ok
}

const view = computed<DeviceStatus | null>(() =>
  state.device ? { ...state.device, ...state.overrides } : null,
)

export function useDevice() {
  return {
    state: readonly(state),
    /** Device status merged with pending local changes — bind the UI to this. */
    status: view,
    isOnline: computed(() => state.connection === 'online'),
    control,
    connect,
    refresh,
    startPolling,
    stopPolling,
  }
}
