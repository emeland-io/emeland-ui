<script setup lang="ts">
import { IconRefresh, IconLoader2, IconLock } from '@tabler/icons-vue'
import { nodeStepIntoTitle, type NodeStepIntoAffordance } from '@/utils/nodeStepInto'

defineProps<{
  affordance: NodeStepIntoAffordance
  size?: number
}>()

const emit = defineEmits<{
  retry: []
}>()

function onClick(e: MouseEvent, affordance: NodeStepIntoAffordance) {
  e.stopPropagation()
  e.preventDefault()
  if (affordance === 'denied' || affordance === 'unreachable') emit('retry')
}
</script>

<template>
  <button
    v-if="affordance !== 'none'"
    type="button"
    class="flex shrink-0 items-center justify-center rounded p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/40"
    :class="{
      'text-text-3 hover:bg-bg-2 hover:text-text-2': affordance === 'denied',
      'text-warning hover:bg-warning/15': affordance === 'unreachable',
      'cursor-wait text-text-4': affordance === 'probing',
    }"
    :disabled="affordance === 'probing'"
    :title="nodeStepIntoTitle(affordance)"
    :aria-label="nodeStepIntoTitle(affordance)"
    data-testid="node-step-into-affordance"
    :data-affordance="affordance"
    @click="onClick($event, affordance)"
    @mousedown.stop
    @pointerdown.stop
  >
    <IconLoader2
      v-if="affordance === 'probing'"
      :size="size ?? 12"
      :stroke-width="2"
      class="animate-spin"
    />
    <IconLock
      v-else-if="affordance === 'denied'"
      :size="size ?? 12"
      :stroke-width="2"
    />
    <IconRefresh
      v-else
      :size="size ?? 12"
      :stroke-width="2"
    />
  </button>
</template>
