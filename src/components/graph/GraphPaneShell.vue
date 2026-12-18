<script setup lang="ts">
import { computed, reactive, ref, toRef } from 'vue'
import { IconListDetails, IconZoomScan } from '@tabler/icons-vue'
import FlowGraph from '@/components/graph/FlowGraph.vue'
import GraphLegend, { type LegendItem } from '@/components/graph/GraphLegend.vue'
import ContextMenu, { type ContextMenuItem } from '@/components/ContextMenu.vue'
import {
  applyGraphGridMenuAction,
  graphGridMenuItems,
  useGraphGrid,
} from '@/composables/useGraphGrid'
import {
  applyGraphEdgeFlowMenuAction,
  graphEdgeFlowMenuItem,
  useGraphEdgeFlow,
} from '@/composables/useGraphEdgeFlow'
import { FIT_VIEW_KEY } from '@/constants/shortcuts'
import type { GraphEdge, GraphNode, GraphNodeClick, GraphNodeContextMenu } from '@/types/graph'
import type { NodeStepIntoChrome } from '@/utils/nodeStepInto'

/**
 * Shared shell of the resource graph panes: FlowGraph wiring + legend,
 * with the pane's graph controls exposed to the parent view.
 * By default, right-click on the empty canvas offers Fit and Show/Hide legend.
 */
const props = withDefaults(
  defineProps<{
    nodes: GraphNode[]
    edges: GraphEdge[]
    selectedId?: string
    showControls?: boolean
    matchIds?: Set<string>
    focusIds?: Set<string>
    othersMode?: 'all' | 'dim' | 'hide'
    cursorId?: string
    suspendCursorFollow?: boolean
    pinnedIds?: Set<string>
    pathNodeIds?: Set<string>
    pathEdgeIds?: Set<string>
    legendColumns: LegendItem[][]
    /** When false the legend overlay is not rendered */
    showLegend?: boolean
    /**
     * Built-in empty-canvas menu (fit + legend). Disable when the parent view
     * provides its own pane context menu (e.g. Nodes).
     */
    builtinPaneMenu?: boolean
    /** Extra items appended to the built-in pane menu (e.g. layer toggles) */
    paneMenuExtras?: ContextMenuItem[]
    stepIntoById?: Record<string, NodeStepIntoChrome>
    hostNodeIds?: Set<string>
  }>(),
  {
    selectedId: '',
    showControls: true,
    matchIds: () => new Set<string>(),
    focusIds: undefined,
    othersMode: 'all',
    cursorId: '',
    suspendCursorFollow: false,
    pinnedIds: () => new Set<string>(),
    pathNodeIds: () => new Set<string>(),
    pathEdgeIds: () => new Set<string>(),
    showLegend: false,
    builtinPaneMenu: true,
    paneMenuExtras: () => [],
    stepIntoById: () => ({}),
    hostNodeIds: () => new Set<string>(),
  },
)

const emit = defineEmits<{
  'node-click': [click: GraphNodeClick]
  'node-context-menu': [menu: GraphNodeContextMenu]
  'pane-context-menu': [point: { x: number; y: number }]
  'update:showLegend': [visible: boolean]
  'pane-menu-action': [id: string]
  'step-into': [id: string]
  'retry-probe': [id: string]
}>()

const graph = ref<InstanceType<typeof FlowGraph> | null>(null)
const { grid } = useGraphGrid()
const { edgeFlow } = useGraphEdgeFlow()

const paneMenu = reactive({ open: false, x: 0, y: 0 })
const showLegend = toRef(props, 'showLegend')

const paneMenuItems = computed<ContextMenuItem[]>(() => [
  { id: 'fit', label: 'Fit to view', icon: IconZoomScan, hint: FIT_VIEW_KEY },
  {
    id: 'toggle-legend',
    label: showLegend.value ? 'Hide legend' : 'Show legend',
    icon: IconListDetails,
  },
  ...graphGridMenuItems(grid.value),
  graphEdgeFlowMenuItem(edgeFlow.value),
  ...props.paneMenuExtras.map((item, i) =>
    i === 0 ? { ...item, separatorBefore: item.separatorBefore ?? true } : item,
  ),
])

function onPaneContextMenu(point: { x: number; y: number }) {
  if (props.builtinPaneMenu) {
    paneMenu.x = point.x
    paneMenu.y = point.y
    paneMenu.open = true
    return
  }
  emit('pane-context-menu', point)
}

function onPaneMenuSelect(action: string) {
  switch (action) {
    case 'fit':
      graph.value?.fit()
      break
    case 'toggle-legend':
      emit('update:showLegend', !props.showLegend)
      break
    default:
      if (applyGraphGridMenuAction(action)) break
      if (applyGraphEdgeFlowMenuAction(action)) break
      emit('pane-menu-action', action)
      break
  }
}

defineExpose({
  fit: () => graph.value?.fit(),
  focusSelected: () => graph.value?.focusSelected(),
  focusNode: (id: string) => graph.value?.focusNode(id),
  followNode: (id: string) => graph.value?.followNode(id),
  focusMatches: () => graph.value?.focusMatches(),
  zoomIn: () => graph.value?.zoomIn(),
  zoomOut: () => graph.value?.zoomOut(),
})
</script>

<template>
  <div class="relative flex min-h-0 flex-1 flex-col">
    <FlowGraph
      ref="graph"
      :show-controls="showControls"
      :match-ids="matchIds"
      :focus-ids="focusIds"
      :others-mode="othersMode"
      :nodes="nodes"
      :edges="edges"
      :selected-id="selectedId"
      :cursor-id="cursorId"
      :suspend-cursor-follow="suspendCursorFollow"
      :pinned-ids="pinnedIds"
      :path-node-ids="pathNodeIds"
      :path-edge-ids="pathEdgeIds"
      :step-into-by-id="stepIntoById"
      :host-node-ids="hostNodeIds"
      class="min-h-0 flex-1"
      @node-click="emit('node-click', $event)"
      @node-context-menu="emit('node-context-menu', $event)"
      @pane-context-menu="onPaneContextMenu"
      @step-into="emit('step-into', $event)"
      @retry-probe="emit('retry-probe', $event)"
    />
    <GraphLegend
      v-if="showLegend"
      :columns="legendColumns"
      @hide="emit('update:showLegend', false)"
    />
    <ContextMenu
      v-if="builtinPaneMenu"
      :open="paneMenu.open"
      :x="paneMenu.x"
      :y="paneMenu.y"
      :items="paneMenuItems"
      label="Graph actions"
      @select="onPaneMenuSelect"
      @close="paneMenu.open = false"
    />
  </div>
</template>
