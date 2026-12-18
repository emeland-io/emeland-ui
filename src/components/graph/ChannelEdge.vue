<script setup lang="ts">
import { computed } from 'vue'
import { BaseEdge, Position } from '@vue-flow/core'
import { channelPath, type ChannelRoute } from '@/utils/channelRoute'

const props = withDefaults(
  defineProps<{
    id: string
    sourceX: number
    sourceY: number
    targetX: number
    targetY: number
    sourcePosition?: Position
    targetPosition?: Position
    markerEnd?: string
    data?: { route?: ChannelRoute; flow?: boolean }
  }>(),
  {
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    markerEnd: '',
    data: () => ({}),
  },
)

defineOptions({ inheritAttrs: false })

const path = computed(() => {
  const route: ChannelRoute = props.data?.route ?? {
    type: 'step',
    centerX: (props.sourceX + props.targetX) / 2,
  }
  return channelPath(props.sourceX, props.sourceY, props.targetX, props.targetY, route)
})

const flowing = computed(() => !!props.data?.flow)
</script>

<template>
  <path
    class="channel-edge-halo"
    :d="path"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <BaseEdge
    :id="id"
    :path="path"
    :marker-end="markerEnd"
    :style="flowing ? { stroke: 'transparent', strokeWidth: 2 } : undefined"
  />
  <path
    v-if="flowing"
    class="channel-edge-flow"
    :d="path"
    fill="none"
  />
</template>

<style scoped>
.channel-edge-halo {
  stroke: var(--graph-edge-halo, transparent);
  stroke-width: 5;
  pointer-events: none;
}
.channel-edge-flow {
  stroke: var(--color-accent);
  pointer-events: none;
}
</style>
