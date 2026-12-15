<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import ControlPanel from '@/views/ControlPanel.vue'
import ToastStack from '@/components/ToastStack.vue'
import { useDevice } from '@/composables/useDevice'

const { startPolling, stopPolling } = useDevice()

onMounted(startPolling)
onBeforeUnmount(stopPolling)
</script>

<template>
  <ControlPanel />
  <ToastStack />
</template>
