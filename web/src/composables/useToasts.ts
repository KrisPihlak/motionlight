import { reactive } from 'vue'

export interface Toast {
  id: number
  kind: 'error' | 'success' | 'info'
  message: string
}

const toasts = reactive<Toast[]>([])
let nextId = 1

function dismiss(id: number) {
  const i = toasts.findIndex((t) => t.id === id)
  if (i !== -1) toasts.splice(i, 1)
}

function push(kind: Toast['kind'], message: string, ttl = 4500) {
  // Collapse identical consecutive messages instead of stacking duplicates.
  const existing = toasts.find((t) => t.message === message && t.kind === kind)
  if (existing) dismiss(existing.id)
  const id = nextId++
  toasts.push({ id, kind, message })
  if (toasts.length > 3) toasts.shift()
  setTimeout(() => dismiss(id), ttl)
}

export function useToasts() {
  return {
    toasts,
    dismiss,
    error: (m: string) => push('error', m, 6000),
    success: (m: string) => push('success', m, 2500),
    info: (m: string) => push('info', m),
  }
}
