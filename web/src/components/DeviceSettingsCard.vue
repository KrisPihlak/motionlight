<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { CircleAlert, Cpu, LoaderCircle, Wifi, WifiOff } from 'lucide-vue-next'
import type { ConnectionState, DeviceStatus } from '@/types/device'
import { formatAgo } from '@/utils/format'

const props = defineProps<{
  baseUrl: string
  connection: ConnectionState
  status: DeviceStatus | null
  lastUpdated: number
  lastError: string
}>()
const emit = defineEmits<{ connect: [url: string] }>()

const draft = ref(props.baseUrl)
watch(
  () => props.baseUrl,
  (v) => (draft.value = v),
)

function submit(url = draft.value) {
  if (props.connection === 'connecting' && url === props.baseUrl) return
  draft.value = url
  emit('connect', url)
}

const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => (clock = setInterval(() => (now.value = Date.now()), 1000)))
onBeforeUnmount(() => clearInterval(clock))

const mixedContent = computed(
  () => location.protocol === 'https:' && /^http:/i.test(draft.value.trim() || 'http:'),
)
const connecting = computed(() => props.connection === 'connecting')
</script>

<template>
  <section class="card" aria-labelledby="device-title">
<h2 id="device-title" class="card-title flex items-center gap-2"><Cpu class="size-4" /> Device</h2>

    <form class="mt-5 flex gap-2" @submit.prevent="submit()">
      <label class="sr-only" for="base-url">ESP32 address</label>
      <input
        id="base-url"
        v-model="draft"
        class="input font-mono"
        placeholder="192.168.0.19"
        inputmode="url"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
      />
      <button type="submit" class="btn btn-primary shrink-0" :disabled="connecting || !draft.trim()">
        <LoaderCircle v-if="connecting" class="size-4 animate-spin" />
        Connect
      </button>
    </form>

    <p v-if="mixedContent" class="mt-2 flex items-start gap-1.5 text-xs font-semibold text-[#9a6200]">
      <CircleAlert class="mt-px size-3.5 shrink-0" />
      This page is served over HTTPS, so the browser will block plain-HTTP requests to the ESP32. Open the app over
      http:// instead.
    </p>


    <dl class="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-5 text-sm font-semibold">
      <div>
        <dt class="text-xs text-fg-subtle">IP address</dt>
        <dd class="mt-0.5 font-mono">{{ status?.ip || '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-fg-subtle">Wi-Fi</dt>
        <dd class="mt-0.5 flex items-center gap-1.5">
          <template v-if="status && connection === 'online'">
            <component :is="status.wifiConnected ? Wifi : WifiOff" class="size-3.5" />
            {{ status.wifiConnected ? 'Connected' : 'Disconnected' }}
          </template>
          <template v-else>—</template>
        </dd>
      </div>
      <div>
        <dt class="text-xs text-fg-subtle">Last update</dt>
        <dd class="mt-0.5 tabular-nums">{{ lastUpdated ? formatAgo(lastUpdated, now) : '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-fg-subtle">API</dt>
        <dd class="mt-0.5 truncate font-mono text-xs leading-5" :title="baseUrl">{{ baseUrl }}</dd>
      </div>
      <div v-if="lastError && connection !== 'online'" class="col-span-2">
        <dt class="text-xs text-fg-subtle">Last error</dt>
        <dd class="mt-0.5 font-bold text-bad">{{ lastError }}</dd>
      </div>
    </dl>

    <p class="mt-4 text-xs leading-relaxed text-fg-subtle">
      Tip: reserve a fixed IP for the ESP32 in your router (DHCP reservation) so this address doesn't change.
    </p>
  </section>
</template>
