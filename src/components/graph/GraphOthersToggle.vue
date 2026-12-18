<script setup lang="ts">
/**
 * Cycles how nodes outside the current selection/filter are shown in the graph.
 * all = full opacity, dim = translucent, hide = removed from the graph.
 */
export type GraphOthersMode = 'all' | 'dim' | 'hide'

const props = defineProps<{
  mode: GraphOthersMode
}>()

const emit = defineEmits<{
  'update:mode': [mode: GraphOthersMode]
}>()

const MODE_ORDER: GraphOthersMode[] = ['all', 'dim', 'hide']

const MODE_LABEL: Record<GraphOthersMode, string> = {
  all: 'all',
  dim: 'fade',
  hide: 'hide',
}

const MODE_TITLE: Record<GraphOthersMode, string> = {
  all: 'Every node at full opacity',
  dim: 'Unselected and filtered-out nodes are translucent',
  hide: 'Unselected and filtered-out nodes are hidden',
}

function cycle() {
  const i = MODE_ORDER.indexOf(props.mode)
  emit('update:mode', MODE_ORDER[(i + 1) % MODE_ORDER.length]!)
}
</script>

<template>
  <button
    class="flex items-center gap-1.5 rounded px-1.5 py-1 text-meta text-text-3 transition-colors hover:bg-bg-3 hover:text-text-1"
    :title="`${MODE_TITLE[mode]}. Click to cycle: all → fade → hide`"
    @click.stop="cycle"
    @dblclick.stop
  >
    Unselected
    <span
      class="inline-flex w-8 items-center justify-center rounded px-1 py-0.5 font-mono text-micro transition-colors"
      :class="mode === 'all' ? 'bg-bg-0 text-text-4' : 'bg-accent/15 text-accent-text'"
    >
      {{ MODE_LABEL[mode] }}
    </span>
  </button>
</template>
