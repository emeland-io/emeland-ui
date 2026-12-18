<script setup lang="ts">
import { computed, ref, watch, nextTick, useId, onScopeDispose } from 'vue'
import { useWindowKeydown } from '@/composables/useWindowKeydown'
import { IconAlertTriangle, IconCircleOff, IconArrowsExchange, IconPinned } from '@tabler/icons-vue'
import NodeStepIntoAffordance from '@/components/nodes/NodeStepIntoAffordance.vue'
import type { NodeStepIntoChrome } from '@/utils/nodeStepInto'
import {
  VueFlow,
  useVueFlow,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeMouseEvent,
  type EdgeMouseEvent,
} from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/controls/dist/style.css'
import FlowHandles from './FlowHandles.vue'
import ChannelEdge from './ChannelEdge.vue'
import NodeTooltip from './NodeTooltip.vue'
import MappingTag from '@/components/MappingTag.vue'
import TypeGlyph from '@/components/TypeGlyph.vue'
import type {
  GraphNode,
  GraphEdge,
  GraphNodeKind,
  SystemNodeData,
  InstanceNodeData,
  ContextNodeData,
  ContextItemNodeData,
  ApiNodeData,
  ComponentNodeData,
  CapabilityNodeData,
  OrderNodeData,
  LandscapeNodeData,
  NodeInstanceRef,
} from '@/types/graph'
import { categoryColorForNames } from '@/constants/nodeCategory'
import { ZOOM_IN_KEYS, ZOOM_OUT_KEYS, FIT_VIEW_KEY } from '@/constants/shortcuts'
import { UNMAPPED_FRAME_ID } from '@/graph/ids'
import { useGraphGrid } from '@/composables/useGraphGrid'
import { useGraphEdgeFlow } from '@/composables/useGraphEdgeFlow'
import { isEditableTarget } from '@/utils/dom'
import { planChannelRoute, type ChannelRoute } from '@/utils/channelRoute'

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
    /** Step-into / retry chrome for landscape nodes. */
    stepIntoById?: Record<string, NodeStepIntoChrome>
    /** Nodes advertising the landscape currently on screen (host modelsrv). */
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
    stepIntoById: () => ({}),
    hostNodeIds: () => new Set<string>(),
  },
)

const emit = defineEmits<{
  'node-click': [payload: { id: string; kind: GraphNodeKind; additive?: boolean }]
  'node-context-menu': [payload: { id: string; kind: GraphNodeKind; x: number; y: number }]
  'pane-context-menu': [point: { x: number; y: number }]
  'step-into': [id: string]
  'retry-probe': [id: string]
}>()

const flowId = `flow-${useId()}`
const { grid } = useGraphGrid()
const { edgeFlow } = useGraphEdgeFlow()
const {
  fitView,
  zoomIn,
  zoomOut,
  onNodesInitialized,
  viewport,
  dimensions,
  findNode,
  screenToFlowCoordinate,
  setCenter,
} = useVueFlow(flowId)

const MAX_ZOOM = 1.5
const FOCUS_ZOOM_STEP = 1.4

// shift+click focuses the clicked point, zooming progressively deeper
// (Fit to view is the way back out)
function focusFlowPoint(x: number, y: number) {
  const zoom = Math.min(viewport.value.zoom * FOCUS_ZOOM_STEP, MAX_ZOOM)
  setCenter(x, y, { zoom, duration: 300 })
}

function onPaneClick(event: MouseEvent) {
  if (!event.shiftKey) return
  const point = screenToFlowCoordinate({ x: event.clientX, y: event.clientY })
  focusFlowPoint(point.x, point.y)
}

function onPaneContextMenu(event: MouseEvent) {
  event.preventDefault()
  emit('pane-context-menu', { x: event.clientX, y: event.clientY })
}

// graph keyboard shortcuts: shift+enter focuses the cursor/selected node
// (keyboard twin of shift+click); +/- zoom in/out, 0 fits to view — like the
// toolbar buttons
function onGraphKeys(e: KeyboardEvent) {
  if (isEditableTarget(e.target)) return

  if (e.key === 'Enter' && e.shiftKey) {
    const id = props.cursorId || props.selectedId
    if (!id || !nodeGeom.value.has(id)) return
    e.preventDefault()
    e.stopImmediatePropagation()
    fitView({ nodes: [id], padding: 0.4, duration: 300, maxZoom: MAX_ZOOM })
    return
  }

  // ctrl/cmd combos belong to the browser (zoom), not the graph
  if (e.metaKey || e.ctrlKey || e.altKey) return

  if (ZOOM_IN_KEYS.includes(e.key)) {
    e.preventDefault()
    e.stopImmediatePropagation()
    zoomIn({ duration: 200 })
  } else if (ZOOM_OUT_KEYS.includes(e.key)) {
    e.preventDefault()
    e.stopImmediatePropagation()
    zoomOut({ duration: 200 })
  } else if (e.key === FIT_VIEW_KEY) {
    e.preventDefault()
    e.stopImmediatePropagation()
    fit()
  }
}

useWindowKeydown(onGraphKeys)

const isEmpty = computed(() => props.nodes.length === 0)

const fit = (animated = true) => {
  if (isEmpty.value) return
  // More padding + maxZoom so the architecture board opens zoomed out, not cropped.
  return fitView({ padding: 0.45, duration: animated ? 300 : 0, maxZoom: 0.85 })
}

// Zoom to the current selection and the pins, falls back to fitting everything.
function focusSelected() {
  if (isEmpty.value) return
  const present = new Set(props.nodes.map((n) => n.id))
  const ids = [...props.pinnedIds, props.selectedId].filter((id) => id && present.has(id))
  if (ids.length === 0) return fit()
  return fitView({ nodes: ids, padding: ids.length > 1 ? 0.5 : 0.6, duration: 300, maxZoom: 1.4 })
}

function focusNode(id: string) {
  if (isEmpty.value || !props.nodes.some((n) => n.id === id)) return
  return fitView({ nodes: [id], padding: 0.6, duration: 300, maxZoom: 1.4 })
}

function focusMatches() {
  if (isEmpty.value || props.matchIds.size === 0) return
  const ids = props.nodes.map((n) => n.id).filter((id) => props.matchIds.has(id))
  if (ids.length === 0) return
  return fitView({ nodes: ids, padding: 0.9, duration: 400, maxZoom: 1.1 })
}

defineExpose({ fit, focusSelected, focusNode, followNode, focusMatches, zoomIn, zoomOut })

// Follow the selection / the instance cursor: pan the node into view only
// when it is not fully visible — never yank the viewport while the node is
// already on screen. Pan only, zoom stays.
const VISIBILITY_MARGIN = 24

function isFullyVisible(id: string): boolean {
  const geom = nodeGeom.value.get(id)
  if (!geom) return true // unknown node: nothing to follow
  const h = findNode(id)?.dimensions.height ?? 60
  const { x, y, zoom } = viewport.value
  const W = dimensions.value.width
  const H = dimensions.value.height
  if (W === 0 || H === 0) return true // hidden/collapsed graph: stay quiet
  const left = x + geom.x * zoom
  const top = y + geom.y * zoom
  return (
    left >= VISIBILITY_MARGIN &&
    top >= VISIBILITY_MARGIN &&
    left + geom.width * zoom <= W - VISIBILITY_MARGIN &&
    top + h * zoom <= H - VISIBILITY_MARGIN
  )
}

function followNode(id: string) {
  if (!id || isFullyVisible(id)) return
  const geom = nodeGeom.value.get(id)
  if (!geom) return
  const h = findNode(id)?.dimensions.height ?? 60
  setCenter(geom.x + geom.width / 2, geom.y + h / 2, { zoom: viewport.value.zoom, duration: 300 })
}

watch(
  () => props.selectedId,
  (id) => nextTick(() => followNode(id)),
)
watch(
  () => props.cursorId,
  (id) => {
    if (props.suspendCursorFollow) return
    nextTick(() => followNode(id))
  },
)

onNodesInitialized(() => fit(false))
watch(
  () => props.nodes.map((n) => n.id).join('|'),
  () => nextTick(() => fit(false)),
)

const neighbourIds = computed(() => {
  const ids = new Set<string>()
  if (!props.selectedId) return ids
  const adj = new Map<string, string[]>()
  for (const e of props.edges) {
    adj.set(e.source, [...(adj.get(e.source) ?? []), e.target])
    adj.set(e.target, [...(adj.get(e.target) ?? []), e.source])
  }
  const frontier = [props.selectedId]
  for (let hop = 0; hop < 2; hop++) {
    const next: string[] = []
    for (const cur of frontier) {
      for (const n of adj.get(cur) ?? []) {
        if (n === props.selectedId || ids.has(n)) continue
        ids.add(n)
        next.push(n)
      }
    }
    frontier.length = 0
    frontier.push(...next)
  }
  return ids
})

const unmappedLaneIds = computed(() => {
  const ids = new Set<string>()
  for (const n of props.nodes) {
    if (n.id === UNMAPPED_FRAME_ID || n.id.startsWith(`${UNMAPPED_FRAME_ID}:`)) {
      ids.add(n.id)
      continue
    }
    if ((n.data as InstanceNodeData | undefined)?.unmapped) {
      ids.add(n.id)
      continue
    }
    if (
      n.parentId &&
      (n.parentId === UNMAPPED_FRAME_ID || n.parentId.startsWith(`${UNMAPPED_FRAME_ID}:`))
    ) {
      ids.add(n.id)
    }
  }
  return ids
})

function isNodeDimmed(id: string): boolean {
  if (props.othersMode !== 'dim') return false
  // keep the unmapped triage lane readable while the main graph is focused
  if (unmappedLaneIds.value.has(id)) return false
  if (props.pinnedIds.size > 0) {
    if (props.pinnedIds.has(id) || props.pathNodeIds.has(id)) return false
    if (props.selectedId) return id !== props.selectedId && !neighbourIds.value.has(id)
    return true
  }
  if (props.selectedId) {
    return id !== props.selectedId && !neighbourIds.value.has(id)
  }
  const focus = props.focusIds
  if (focus && focus.size > 0) return !focus.has(id)
  return false
}

const flowNodes = computed<Node[]>(() =>
  props.nodes.map((n) => ({
    id: n.id,
    type: n.kind,
    position: n.position,
    parentNode: n.parentId,
    class: [
      props.matchIds.has(n.id) ? 'node-match' : '',
      props.pinnedIds.has(n.id) ? 'node-pinned' : '',
      n.id === props.cursorId ? 'node-cursor' : '',
      isNodeDimmed(n.id) ? 'node-dim' : '',
    ]
      .filter(Boolean)
      .join(' '),
    draggable: false,
    selectable: n.selectable ?? true,
    zIndex: n.kind === 'context' ? 0 : 2,
    style: n.size
      ? { width: `${n.size.width}px`, ...(n.size.height ? { height: `${n.size.height}px` } : {}) }
      : undefined,
    data: n.data,
  })),
)

// node geometry (frame members are positioned relative to their frame)
const nodeGeom = computed(() => {
  const byId = new Map(props.nodes.map((n) => [n.id, n]))
  const geom = new Map<string, { x: number; y: number; width: number; height: number }>()
  const resolve = (n: GraphNode): { x: number; y: number } => {
    const cached = geom.get(n.id)
    if (cached) return cached
    const parentNode = n.parentId ? byId.get(n.parentId) : undefined
    const parent = parentNode ? resolve(parentNode) : { x: 0, y: 0 }
    return { x: parent.x + n.position.x, y: parent.y + n.position.y }
  }
  for (const n of props.nodes) {
    const p = resolve(n)
    geom.set(n.id, {
      x: p.x,
      y: p.y,
      width: n.size?.width ?? 200,
      height: n.size?.height ?? 68,
    })
  }
  return geom
})

const LANE_GAP = 16

const edgePlan = computed(() => {
  const geom = nodeGeom.value
  const absPos = (id: string) => geom.get(id) ?? { x: 0, y: 0, width: 200, height: 68 }
  const kindOf = (id: string) => props.nodes.find((n) => n.id === id)?.kind

  const out = new Map<string, GraphEdge[]>()
  const inc = new Map<string, GraphEdge[]>()
  for (const e of props.edges) {
    out.set(e.source, [...(out.get(e.source) ?? []), e])
    inc.set(e.target, [...(inc.get(e.target) ?? []), e])
  }

  const edgeHandles = new Map<string, { sourceHandle?: string; targetHandle?: string }>()
  const planSide = (perNode: Map<string, GraphEdge[]>, side: 'source' | 'target') => {
    const plan = new Map<string, string[]>()
    for (const [nodeId, edges] of perNode) {
      const sorted = [...edges].sort((a, b) => {
        const otherA = absPos(side === 'source' ? a.target : a.source)
        const otherB = absPos(side === 'source' ? b.target : b.source)
        return otherA.y - otherB.y || otherA.x - otherB.x || a.id.localeCompare(b.id)
      })
      const ids = sorted.map((_, i) => `${side}-${i}`)
      plan.set(nodeId, ids)
      sorted.forEach((e, i) => {
        const h = edgeHandles.get(e.id) ?? {}
        h[side === 'source' ? 'sourceHandle' : 'targetHandle'] = ids[i]
        edgeHandles.set(e.id, h)
      })
    }
    return plan
  }

  const allBoxes = [...geom.entries()].filter(([id]) => kindOf(id) !== 'context').map(([, g]) => g)

  const routes = new Map<string, ChannelRoute>()
  const raw: { id: string; route: ChannelRoute }[] = []
  for (const e of props.edges) {
    if (!geom.has(e.source) || !geom.has(e.target)) continue
    const s = absPos(e.source)
    const t = absPos(e.target)
    const obstacles = allBoxes.filter((g) => g !== s && g !== t)
    raw.push({
      id: e.id,
      route: planChannelRoute({
        source: s,
        target: t,
        sourceY: s.y + s.height / 2,
        targetY: t.y + t.height / 2,
        obstacles,
      }),
    })
  }

  const skirtGroups = new Map<number, typeof raw>()
  const stepGroups = new Map<number, typeof raw>()
  for (const item of raw) {
    if (item.route.type === 'skirt') {
      const key = Math.round(item.route.skirtY / 8)
      skirtGroups.set(key, [...(skirtGroups.get(key) ?? []), item])
    } else {
      const key = Math.round(item.route.centerX / 24)
      stepGroups.set(key, [...(stepGroups.get(key) ?? []), item])
    }
  }
  for (const group of skirtGroups.values()) {
    group
      .sort((a, b) => a.id.localeCompare(b.id))
      .forEach((item, i) => {
        const base = item.route.type === 'skirt' ? item.route.skirtY : 0
        const stagger = (i - (group.length - 1) / 2) * LANE_GAP
        routes.set(item.id, { type: 'skirt', skirtY: base + stagger })
      })
  }
  for (const group of stepGroups.values()) {
    group
      .sort((a, b) => a.id.localeCompare(b.id))
      .forEach((item, i) => {
        const base = item.route.type === 'step' ? item.route.centerX : 0
        const stagger = (i - (group.length - 1) / 2) * LANE_GAP
        routes.set(item.id, { type: 'step', centerX: base + stagger })
      })
  }

  return { source: planSide(out, 'source'), target: planSide(inc, 'target'), edgeHandles, routes }
})

function handlesOf(nodeId: string, side: 'source' | 'target'): string[] {
  return edgePlan.value[side].get(nodeId) ?? [`${side}-0`]
}

const hoveredEdgeId = ref('')
const hoveredNodeId = ref('')

function onEdgeMouseEnter({ edge }: EdgeMouseEvent) {
  hoveredEdgeId.value = edge.id
}

function onEdgeMouseLeave() {
  hoveredEdgeId.value = ''
}

function onNodeMouseEnter({ node }: NodeMouseEvent) {
  hoveredNodeId.value = node.id
}

function onNodeMouseLeave() {
  hoveredNodeId.value = ''
}

const tooltipNodeId = ref('')
let tooltipTimer: ReturnType<typeof setTimeout> | undefined
watch(hoveredNodeId, (id) => {
  clearTimeout(tooltipTimer)
  tooltipNodeId.value = ''
  const node = props.nodes.find((n) => n.id === id)
  if (node && node.kind !== 'context') {
    tooltipTimer = setTimeout(() => (tooltipNodeId.value = id), 250)
  }
})
// avoid a dangling timer writing to a detached ref after unmount
onScopeDispose(() => clearTimeout(tooltipTimer))

const tooltipEl = ref<HTMLElement | null>(null)
const tooltipSize = ref({ w: 288, h: 80 })
watch(
  tooltipNodeId,
  async (id) => {
    if (!id) return
    await nextTick()
    if (tooltipEl.value) {
      tooltipSize.value = { w: tooltipEl.value.offsetWidth, h: tooltipEl.value.offsetHeight }
    }
  },
  { flush: 'post' },
)

const TOOLTIP_GAP = 10
const TOOLTIP_MARGIN = 8

// depends only on nodes, so panning/zooming (which drives `tooltip` via viewport)
// doesn't reallocate this map every frame while a tooltip is open
const nodeById = computed(() => new Map(props.nodes.map((n) => [n.id, n])))

const tooltip = computed(() => {
  const node = props.nodes.find((n) => n.id === tooltipNodeId.value)
  const geom = nodeGeom.value.get(tooltipNodeId.value)
  if (!node || !geom) return null
  const byId = nodeById.value
  const embedded = (node.data as { instanceNames?: NodeInstanceRef[] }).instanceNames
  const instances = (
    embedded ??
    props.edges
      .filter((e) => e.source === node.id)
      .map((e) => byId.get(e.target))
      .filter((n) => n?.kind === 'instance')
      .map((n) => ({ name: n!.data.label, unresolved: undefined }))
  )
    .slice()
    .sort((a, b) => (b.unresolved ? 1 : 0) - (a.unresolved ? 1 : 0) || a.name.localeCompare(b.name))

  // provider/consumer names are emitted by the builders (ApiNodeData / LandscapeNodeData)
  const apiData = node.data as {
    providers?: string[]
    consumers?: string[]
    colocated?: string[]
  }
  const providers = apiData.providers ?? []
  const consumers = apiData.consumers ?? []
  const colocated = apiData.colocated ?? []

  // Place the tooltip where it fits: above, below, right or left of the node
  const { x, y, zoom } = viewport.value
  const { w, h } = tooltipSize.value
  const W = dimensions.value.width
  const H = dimensions.value.height
  const nodeLeft = x + geom.x * zoom
  const nodeTop = y + geom.y * zoom
  const nodeW = geom.width * zoom
  const nodeH = (findNode(node.id)?.dimensions.height ?? 64) * zoom
  const centerX = nodeLeft + nodeW / 2
  const centerY = nodeTop + nodeH / 2

  const candidates = [
    { left: centerX - w / 2, top: nodeTop - TOOLTIP_GAP - h, space: nodeTop - TOOLTIP_MARGIN },
    {
      left: centerX - w / 2,
      top: nodeTop + nodeH + TOOLTIP_GAP,
      space: H - TOOLTIP_MARGIN - (nodeTop + nodeH),
    },
    {
      left: nodeLeft + nodeW + TOOLTIP_GAP,
      top: centerY - h / 2,
      space: W - TOOLTIP_MARGIN - (nodeLeft + nodeW),
    },
    {
      left: nodeLeft - TOOLTIP_GAP - w,
      top: centerY - h / 2,
      space: nodeLeft - TOOLTIP_MARGIN,
    },
  ]
  const fits = (c: (typeof candidates)[number]) =>
    c.left >= TOOLTIP_MARGIN &&
    c.top >= TOOLTIP_MARGIN &&
    c.left + w <= W - TOOLTIP_MARGIN &&
    c.top + h <= H - TOOLTIP_MARGIN
  const placement =
    candidates.find(fits) ?? candidates.reduce((best, c) => (c.space > best.space ? c : best))
  const clamp = (v: number, min: number, max: number) =>
    Math.min(Math.max(v, min), Math.max(min, max))
  const left = clamp(placement.left, TOOLTIP_MARGIN, W - w - TOOLTIP_MARGIN)
  const top = clamp(placement.top, TOOLTIP_MARGIN, H - h - TOOLTIP_MARGIN)

  return {
    node,
    instances,
    providers,
    consumers,
    colocated,
    incoming: edgePlan.value.target.get(node.id)?.length ?? 0,
    outgoing: edgePlan.value.source.get(node.id)?.length ?? 0,
    style: { left: `${left}px`, top: `${top}px` },
  }
})

const flowEdges = computed<Edge[]>(() => {
  const neigh = neighbourIds.value
  const selected = props.selectedId
  const inFocus = (id: string) => !!selected && (id === selected || neigh.has(id))
  return props.edges.map((e) => {
    const isActive =
      props.pathEdgeIds.has(e.id) ||
      (selected
        ? inFocus(e.source) && inFocus(e.target)
        : e.source === selected || e.target === selected)
    const isHovered =
      hoveredEdgeId.value === e.id ||
      e.source === hoveredNodeId.value ||
      e.target === hoveredNodeId.value
    const isDim =
      props.othersMode === 'dim' && (!!selected || props.pinnedIds.size > 0) && !isActive
    // Flow overlay on selection / pin paths (ChannelEdge); never dash the marker path
    const animateFlow = edgeFlow.value && isActive
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: edgePlan.value.edgeHandles.get(e.id)?.sourceHandle ?? e.sourceHandle,
      targetHandle: edgePlan.value.edgeHandles.get(e.id)?.targetHandle ?? e.targetHandle,
      type: 'channel',
      data: { route: edgePlan.value.routes.get(e.id), flow: animateFlow },
      class: [
        e.kind === 'consumes'
          ? 'edge-consumes'
          : e.kind === 'provides'
            ? 'edge-provides'
            : e.kind === 'subscribes'
              ? 'edge-subscribes'
              : '',
        isActive ? 'edge-active' : '',
        isHovered ? 'edge-hovered' : '',
        isDim ? 'edge-dim' : '',
        animateFlow ? 'edge-flowing' : '',
      ]
        .filter(Boolean)
        .join(' '),
      zIndex: isActive || isHovered ? 3 : 1,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color:
          isActive || isHovered
            ? 'var(--color-accent)'
            : isDim
              ? 'color-mix(in srgb, var(--graph-edge) 45%, transparent)'
              : 'var(--graph-edge)',
      },
    }
  })
})

function isOwnedBySelection(data: unknown): boolean {
  const parent = (data as InstanceNodeData).parent
  return !!parent && parent === props.selectedId
}

function onNodeClick({ event, node }: NodeMouseEvent) {
  // shift+click really focuses the node/frame: frames fill the view, single
  // nodes get max zoom — instead of selecting/opening it
  if (event.shiftKey) {
    fitView({ nodes: [node.id], padding: 0.4, duration: 300, maxZoom: MAX_ZOOM })
    return
  }
  // clicking a frame focuses its group; for the unmapped bucket this doubles as
  // the triage entry — zoom to the group, then inspect individual unmapped nodes
  if (node.type === 'context') {
    fitView({ nodes: [node.id], padding: 0.3, duration: 300, maxZoom: 1.2 })
  }
  emit('node-click', {
    id: node.id,
    kind: node.type as GraphNodeKind,
    additive: event.metaKey || event.ctrlKey,
  })
}

function onNodeContextMenu({ event, node }: NodeMouseEvent) {
  event.preventDefault()
  const point = event instanceof MouseEvent ? event : (event.touches[0] ?? event.changedTouches[0])
  if (!point) return
  emit('node-context-menu', {
    id: node.id,
    kind: node.type as GraphNodeKind,
    x: point.clientX,
    y: point.clientY,
  })
}
</script>

<template>
  <div class="emel-flow relative h-full w-full">
    <div
      v-if="isEmpty"
      class="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 text-text-4"
    >
      <IconCircleOff
        :size="20"
        :stroke-width="1.5"
      />
      <span class="text-label">Nothing to show for the current filters</span>
    </div>
    <VueFlow
      :id="flowId"
      :nodes="flowNodes"
      :edges="flowEdges"
      :fit-view-on-init="false"
      :min-zoom="0.15"
      :max-zoom="MAX_ZOOM"
      :nodes-draggable="false"
      :elevate-edges-on-select="false"
      @pane-click="onPaneClick"
      @pane-context-menu="onPaneContextMenu"
      @node-click="onNodeClick"
      @node-context-menu="onNodeContextMenu"
      @node-mouse-enter="onNodeMouseEnter"
      @node-mouse-leave="onNodeMouseLeave"
      @edge-mouse-enter="onEdgeMouseEnter"
      @edge-mouse-leave="onEdgeMouseLeave"
    >
      <Background
        v-if="grid !== 'off'"
        :variant="grid"
        :gap="grid === 'dots' ? 28 : 88"
        :size="grid === 'dots' ? 1.5 : 1"
        color="var(--graph-grid)"
      />
      <Controls
        v-if="showControls"
        :show-interactive="false"
        position="bottom-left"
      />

      <template #edge-channel="edgeProps">
        <ChannelEdge v-bind="edgeProps" />
      </template>

      <!-- Context / unmapped frame -->
      <template #node-context="{ data }">
        <div
          class="frame h-full w-full cursor-pointer"
          :class="`frame--${(data as ContextNodeData).variant ?? 'context'}`"
        >
          <div
            class="frame-tab mx-2 mt-2 inline-flex max-w-[calc(100%-16px)] items-center gap-1.5 rounded-sm px-1.5 py-0.5 font-mono text-micro font-semibold uppercase tracking-wide"
            :title="
              (data as ContextNodeData).title ??
              ((data as ContextNodeData).variant === 'unmapped'
                ? 'Unmapped instances with no resolvable parent — click to focus and inspect'
                : 'Click to focus this group')
            "
          >
            <IconAlertTriangle
              v-if="(data as ContextNodeData).variant === 'unmapped'"
              :size="11"
              :stroke-width="2.5"
              class="shrink-0"
            />
            <span class="truncate">{{ (data as ContextNodeData).label }}</span>
            <span
              v-if="(data as ContextNodeData).count"
              class="frame-count shrink-0 rounded-full px-1 py-px tabular-nums"
            >
              {{ (data as ContextNodeData).count }}
            </span>
          </div>
        </div>
      </template>

      <!-- Context node -->
      <template #node-context-node="{ id, data }">
        <div
          class="node-cut node-comp w-full cursor-pointer px-3 py-2"
          :class="id === selectedId ? 'node-comp-selected' : ''"
        >
          <div class="flex items-center gap-2">
            <span class="truncate text-body font-medium text-text-1">
              {{ (data as ContextItemNodeData).label }}
            </span>
            <span
              v-if="(data as ContextItemNodeData).findings"
              class="node-findings ml-auto flex shrink-0 items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-1.5 py-0.5 font-mono text-micro tabular-nums text-warning"
            >
              <IconAlertTriangle
                :size="10"
                :stroke-width="2"
              />
              {{ (data as ContextItemNodeData).findings }}
            </span>
          </div>
          <div class="mt-0.5 flex items-center gap-1.5 font-mono text-micro text-text-2">
            <span
              v-if="(data as ContextItemNodeData).type"
              class="shrink-0 rounded-sm bg-bg-0 px-1 text-text-3"
            >
              C
            </span>
            <span class="truncate">{{ (data as ContextItemNodeData).type }}</span>
            <span
              v-if="(data as ContextItemNodeData).instances"
              class="ml-auto shrink-0 tabular-nums"
            >
              {{ (data as ContextItemNodeData).instances }} inst
            </span>
          </div>
        </div>
        <FlowHandles
          type="target"
          :position="Position.Left"
          :handles="handlesOf(id, 'target')"
        />
        <FlowHandles
          type="source"
          :position="Position.Right"
          :handles="handlesOf(id, 'source')"
        />
      </template>

      <!-- System node -->
      <template #node-system="{ id, data }">
        <div
          class="node-cut node-comp w-full cursor-pointer px-3 py-2"
          :class="id === selectedId ? 'node-comp-selected' : ''"
        >
          <div class="flex items-center gap-2">
            <span class="truncate text-body font-medium text-text-1">
              {{ (data as SystemNodeData).label }}
            </span>
            <span
              v-if="(data as SystemNodeData).findings"
              class="node-findings ml-auto flex shrink-0 items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-1.5 py-0.5 font-mono text-micro tabular-nums text-warning"
            >
              <IconAlertTriangle
                :size="10"
                :stroke-width="2"
              />
              {{ (data as SystemNodeData).findings }}
            </span>
          </div>
          <div class="mt-0.5 flex items-center gap-1.5 font-mono text-micro text-text-2">
            <span class="shrink-0 rounded-sm bg-bg-0 px-1 text-text-3">
              {{ (data as SystemNodeData).abstract ? 'A' : 'C' }}
            </span>
            <span class="truncate">
              {{ (data as SystemNodeData).abstract ? 'Abstract' : 'Concrete' }}
            </span>
            <span
              v-if="(data as SystemNodeData).version"
              class="shrink-0"
            >
              v{{ (data as SystemNodeData).version }}
            </span>
          </div>
        </div>
        <FlowHandles
          type="target"
          :position="Position.Left"
          :handles="handlesOf(id, 'target')"
        />
        <FlowHandles
          type="source"
          :position="Position.Right"
          :handles="handlesOf(id, 'source')"
        />
      </template>

      <template #node-instance="{ id, data }">
        <!-- unmapped instance: no resolvable parent, rendered as a standalone node -->
        <div
          v-if="(data as InstanceNodeData).unmapped"
          class="node-inst-unmapped flex h-full w-full cursor-pointer flex-col justify-center px-3 py-2"
          :class="id === selectedId ? 'node-inst-unmapped-selected' : ''"
        >
          <div class="flex items-center gap-2">
            <div class="min-w-0 flex-1 truncate text-body text-text-1">
              {{ (data as InstanceNodeData).label }}
            </div>
            <MappingTag
              :state="(data as InstanceNodeData).unresolved ? 'unresolved' : 'unmapped'"
            />
          </div>
          <div
            v-if="(data as InstanceNodeData).systemInstance || (data as InstanceNodeData).context"
            class="mt-0.5 flex items-center gap-1 overflow-hidden font-mono text-micro text-text-2"
          >
            <template v-if="(data as InstanceNodeData).systemInstance">
              <TypeGlyph type="SystemInstance" />
              <span
                class="min-w-0 shrink truncate"
                :title="(data as InstanceNodeData).systemInstance"
              >
                {{ (data as InstanceNodeData).systemInstance }}
              </span>
            </template>
            <template v-if="(data as InstanceNodeData).context">
              <TypeGlyph type="Context" />
              <span class="min-w-0 flex-1 truncate">{{ (data as InstanceNodeData).context }}</span>
            </template>
          </div>
        </div>
        <div
          v-else
          class="node-cut node-inst w-full cursor-pointer"
          :class="
            id === selectedId
              ? 'node-inst-selected'
              : isOwnedBySelection(data)
                ? 'node-inst-owned'
                : ''
          "
        >
          <div class="node-cut-inner px-3 py-2">
            <div class="truncate text-body text-text-1">{{ (data as InstanceNodeData).label }}</div>
            <div
              v-if="(data as InstanceNodeData).context"
              class="mt-0.5 flex items-center gap-1 font-mono text-micro text-text-2"
            >
              <TypeGlyph type="Context" />
              <span class="truncate">{{ (data as InstanceNodeData).context }}</span>
            </div>
            <div
              v-else-if="(data as InstanceNodeData).system"
              class="mt-0.5 flex items-center gap-1 font-mono text-micro text-text-2"
            >
              <TypeGlyph type="System" />
              <span class="truncate">{{ (data as InstanceNodeData).system }}</span>
            </div>
          </div>
        </div>
        <FlowHandles
          type="target"
          :position="Position.Left"
          :handles="handlesOf(id, 'target')"
        />
      </template>

      <template #node-api="{ id, data }">
        <div
          class="flex h-full w-full cursor-pointer items-center gap-2 rounded-full border bg-bg-1 px-4 py-2 transition-colors"
          :class="id === selectedId || neighbourIds.has(id) ? 'border-accent' : 'border-text-4'"
        >
          <span class="min-w-0 flex-1 truncate text-body text-text-1">
            {{ (data as ApiNodeData).label }}
          </span>
          <span
            v-if="(data as ApiNodeData).findings"
            class="flex shrink-0 items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-1.5 py-0.5 font-mono text-micro tabular-nums text-warning"
          >
            <IconAlertTriangle
              :size="10"
              :stroke-width="2"
            />
            {{ (data as ApiNodeData).findings }}
          </span>
          <span
            v-if="(data as ApiNodeData).crosses"
            class="flex shrink-0 items-center gap-1 rounded-full border border-border-2 bg-bg-2 px-1.5 py-0.5 font-mono text-micro tabular-nums text-text-3"
            title="Crosses a context boundary"
          >
            <IconArrowsExchange
              :size="10"
              :stroke-width="2"
            />
            {{ (data as ApiNodeData).crossCount }}
          </span>
          <span
            v-if="(data as ApiNodeData).version"
            class="shrink-0 font-mono text-micro text-text-4"
          >
            v{{ (data as ApiNodeData).version }}
          </span>
        </div>
        <FlowHandles
          type="target"
          :position="Position.Left"
          :handles="handlesOf(id, 'target')"
        />
        <FlowHandles
          type="source"
          :position="Position.Right"
          :handles="handlesOf(id, 'source')"
        />
      </template>

      <!-- Component node -->
      <template #node-component="{ id, data }">
        <div
          class="node-cut node-comp w-full cursor-pointer px-3 py-2"
          :class="id === selectedId ? 'node-comp-selected' : ''"
        >
          <div>
            <div class="flex items-center gap-2">
              <span class="truncate text-body font-medium text-text-1">
                {{ (data as ComponentNodeData).label }}
              </span>
              <span
                v-if="(data as ComponentNodeData).findings"
                class="node-findings ml-auto flex shrink-0 items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-1.5 py-0.5 font-mono text-micro tabular-nums text-warning"
              >
                <IconAlertTriangle
                  :size="10"
                  :stroke-width="2"
                />
                {{ (data as ComponentNodeData).findings }}
              </span>
            </div>
            <div
              v-if="(data as ComponentNodeData).system"
              class="mt-0.5 flex items-center gap-1 font-mono text-micro text-text-2"
            >
              <span class="shrink-0 rounded-sm bg-bg-0 px-1 text-text-3">S</span>
              <span class="truncate">{{ (data as ComponentNodeData).system }}</span>
            </div>
          </div>
        </div>
        <FlowHandles
          type="target"
          :position="Position.Left"
          :handles="handlesOf(id, 'target')"
        />
        <FlowHandles
          type="source"
          :position="Position.Right"
          :handles="handlesOf(id, 'source')"
        />
      </template>
      <!-- Capability node: catalog pill -->
      <template #node-capability="{ id, data }">
        <div
          class="flex h-full w-full cursor-pointer items-center gap-2 rounded-full border bg-bg-1 px-4 py-2 transition-colors"
          :class="id === selectedId || neighbourIds.has(id) ? 'border-accent' : 'border-text-4'"
        >
          <span class="min-w-0 flex-1 truncate text-body text-text-1">
            {{ (data as CapabilityNodeData).label }}
          </span>
          <span
            v-if="(data as CapabilityNodeData).findings"
            class="flex shrink-0 items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-1.5 py-0.5 font-mono text-micro tabular-nums text-warning"
          >
            <IconAlertTriangle
              :size="10"
              :stroke-width="2"
            />
            {{ (data as CapabilityNodeData).findings }}
          </span>
          <span
            v-if="
              (data as CapabilityNodeData).lifecycle &&
              (data as CapabilityNodeData).lifecycle !== 'available'
            "
            class="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-micro"
            :class="
              (data as CapabilityNodeData).lifecycle === 'deprecated'
                ? 'bg-warning/15 text-warning'
                : (data as CapabilityNodeData).lifecycle === 'terminated'
                  ? 'bg-error/15 text-error'
                  : 'bg-bg-2 text-text-3'
            "
          >
            {{ (data as CapabilityNodeData).lifecycle }}
          </span>
          <span
            v-if="(data as CapabilityNodeData).version"
            class="shrink-0 font-mono text-micro text-text-4"
          >
            v{{ (data as CapabilityNodeData).version }}
          </span>
        </div>
        <FlowHandles
          type="target"
          :position="Position.Left"
          :handles="handlesOf(id, 'target')"
        />
        <FlowHandles
          type="source"
          :position="Position.Right"
          :handles="handlesOf(id, 'source')"
        />
      </template>

      <!-- Order node: paper sheet tinted by fulfillment; item detail lives in the tooltip -->
      <template #node-order="{ id, data }">
        <div
          class="node-sheet relative h-full w-full cursor-pointer"
          :class="[
            `node-sheet--${((data as OrderNodeData).status ?? 'open').toLowerCase()}`,
            id === selectedId ? 'node-sheet-selected' : '',
          ]"
        >
          <div class="node-sheet-inner flex h-full flex-col gap-1 px-3 py-2">
            <div class="flex items-start gap-1.5 pr-3">
              <div
                v-if="(data as OrderNodeData).statusLabel"
                class="min-w-0 flex-1 font-mono text-micro font-medium tracking-wider"
                :class="{
                  'text-text-3': (data as OrderNodeData).status === 'Open',
                  'text-warning': (data as OrderNodeData).status === 'Partial',
                  'text-accent-text': (data as OrderNodeData).status === 'Fulfilled',
                }"
              >
                {{ (data as OrderNodeData).statusLabel }}
              </div>
              <span
                v-if="(data as OrderNodeData).findings"
                class="node-findings ml-auto flex shrink-0 items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-1.5 py-0.5 font-mono text-micro tabular-nums text-warning"
              >
                <IconAlertTriangle
                  :size="10"
                  :stroke-width="2"
                />
                {{ (data as OrderNodeData).findings }}
              </span>
            </div>
            <div class="break-words pr-3 text-body font-medium leading-snug text-text-1">
              {{ (data as OrderNodeData).label }}
            </div>
            <div class="mt-auto flex min-w-0 items-center gap-1.5">
              <span
                v-if="(data as OrderNodeData).orderedAt"
                class="shrink-0 font-mono text-micro tabular-nums text-text-3"
              >
                {{ (data as OrderNodeData).orderedAt!.slice(0, 10) }}
              </span>
              <div
                v-if="(data as OrderNodeData).orderItems?.length"
                class="ml-auto flex min-w-0 items-center justify-end gap-1 overflow-hidden"
              >
                <span
                  v-for="(item, i) in (data as OrderNodeData).orderItems"
                  :key="i"
                  class="h-1.5 w-1.5 shrink-0 rounded-full"
                  :class="item.fulfilled ? 'bg-accent' : 'bg-text-4'"
                  :title="item.fulfilled ? `${item.label} · fulfilled` : `${item.label} · open`"
                />
              </div>
            </div>
          </div>
          <span class="node-sheet-fold" />
        </div>
        <FlowHandles
          type="target"
          :position="Position.Left"
          :handles="handlesOf(id, 'target')"
        />
        <FlowHandles
          type="source"
          :position="Position.Right"
          :handles="handlesOf(id, 'source')"
        />
      </template>

      <!-- Landscape node (subscription graph) -->
      <template #node-node="{ id, data }">
        <div
          v-if="(data as LandscapeNodeData).unresolved"
          class="node-proc node-proc--unresolved flex h-full w-full flex-col justify-center px-3 py-2"
          :class="id === selectedId ? 'node-proc-selected' : ''"
        >
          <div class="flex items-center gap-2">
            <div
              class="min-w-0 flex-1 truncate font-mono text-micro text-text-2"
              :title="(data as LandscapeNodeData).url"
            >
              {{ (data as LandscapeNodeData).host }}
            </div>
            <MappingTag state="unresolved" />
          </div>
        </div>
        <div
          v-else
          class="node-proc flex h-full w-full cursor-pointer flex-col justify-center px-3 py-1.5"
          :class="[
            (data as LandscapeNodeData).url ? '' : 'node-proc--silent',
            id === selectedId ? 'node-proc-selected' : '',
            pinnedIds.has(id) ? 'node-proc-pinned' : '',
            hostNodeIds.has(id) ? 'node-proc-host' : '',
          ]"
        >
          <div class="flex items-center gap-2">
            <IconPinned
              v-if="pinnedIds.has(id)"
              :size="12"
              :stroke-width="2"
              class="shrink-0 text-accent"
            />
            <span class="min-w-0 flex-1 truncate text-body font-medium text-text-1">
              {{ (data as LandscapeNodeData).label }}
            </span>
            <span
              v-if="hostNodeIds.has(id)"
              class="shrink-0 rounded bg-bg-1/80 px-1 py-0.5 font-mono text-micro font-semibold uppercase tracking-wide text-accent-text ring-1 ring-accent/45"
              title="This landscape (SELF)"
            >
              SELF
            </span>
            <NodeStepIntoAffordance
              :affordance="(stepIntoById[id] ?? { affordance: 'none' }).affordance"
              :size="12"
              @retry="emit('retry-probe', id)"
            />
            <span
              v-if="(data as LandscapeNodeData).findings"
              class="node-findings flex shrink-0 items-center gap-1 rounded-full border border-warning/40 bg-warning/15 px-1.5 py-0.5 font-mono text-micro tabular-nums text-warning"
            >
              <IconAlertTriangle
                :size="10"
                :stroke-width="2"
              />
              {{ (data as LandscapeNodeData).findings }}
            </span>
          </div>
          <div class="mt-1 flex items-center gap-1.5 font-mono text-micro">
            <span
              v-if="(data as LandscapeNodeData).type"
              class="shrink-0 rounded px-1.5 py-0.5"
              :class="
                categoryColorForNames(
                  (data as LandscapeNodeData).type,
                  (data as LandscapeNodeData).label,
                )
              "
            >
              {{ (data as LandscapeNodeData).type }}
            </span>
            <span
              v-if="(data as LandscapeNodeData).host"
              class="min-w-0 truncate text-text-1"
              :title="(data as LandscapeNodeData).url"
            >
              {{ (data as LandscapeNodeData).host }}
            </span>
            <span
              v-else
              class="italic text-text-2"
            >
              no url
            </span>
          </div>
        </div>
        <FlowHandles
          type="target"
          :position="Position.Left"
          :handles="handlesOf(id, 'target')"
        />
        <FlowHandles
          type="source"
          :position="Position.Right"
          :handles="handlesOf(id, 'source')"
        />
      </template>
    </VueFlow>

    <div
      v-if="tooltip"
      ref="tooltipEl"
      class="tooltip-wrap pointer-events-none absolute z-20"
      :style="tooltip.style"
    >
      <NodeTooltip
        :node="tooltip.node"
        :incoming="tooltip.incoming"
        :outgoing="tooltip.outgoing"
        :instances="tooltip.instances"
        :providers="tooltip.providers"
        :consumers="tooltip.consumers"
        :colocated="tooltip.colocated"
      />
    </div>
  </div>
</template>

<style scoped>
.emel-flow {
  --graph-canvas: #10131a;
  --graph-node: #343c4d;
  --graph-node-edge: #6b758a;
  --graph-edge: #9aa3b5;
  --graph-edge-halo: color-mix(in srgb, var(--graph-canvas) 88%, transparent);
  --graph-grid: color-mix(in srgb, var(--color-text-1) 8%, transparent);
  background: var(--graph-canvas);
}

.emel-flow :deep(.vue-flow__node.node-match) {
  box-shadow:
    0 0 0 4px var(--graph-canvas),
    0 0 0 7px var(--color-match);
  border-radius: 4px;
}

.emel-flow :deep(.vue-flow__node .node-proc-selected),
.emel-flow :deep(.vue-flow__node .node-comp-selected) {
  box-shadow:
    0 0 0 3px var(--graph-canvas),
    0 0 0 7px var(--color-accent);
}

.emel-flow :deep(.vue-flow__node.node-dim) {
  opacity: 0.35;
  transition: opacity 150ms;
}
@media (prefers-reduced-motion: reduce) {
  .emel-flow :deep(.vue-flow__node.node-dim) {
    transition: none;
  }
}

/* instance keyboard cursor: a plain dot in the search-match yellow */
.emel-flow :deep(.vue-flow__node.node-cursor)::after {
  content: '';
  position: absolute;
  top: -14px;
  left: 50%;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-match);
  transform: translateX(-50%);
  pointer-events: none;
}

.emel-flow :deep(.vue-flow__background pattern path),
.emel-flow :deep(.vue-flow__background pattern line) {
  stroke: var(--graph-grid);
}
.emel-flow :deep(.vue-flow__background pattern circle) {
  fill: var(--graph-grid);
}

.node-cut {
  clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 0 100%);
}

.frame {
  border-radius: 8px;
  transition:
    background-color 150ms,
    border-color 150ms;
}

.frame--context {
  background: color-mix(in srgb, var(--color-text-4) 4%, transparent);
}
.frame--context:hover {
  background: color-mix(in srgb, var(--color-text-4) 7%, transparent);
}

.frame--unmapped {
  border: 1.5px dashed var(--color-warning);
  background: var(--color-bg-1);
}
.frame--unmapped:hover {
  border-color: var(--color-warning);
  background: color-mix(in srgb, var(--color-warning) 10%, var(--color-bg-1));
}

.frame--group {
  border: 1.5px dashed var(--color-text-3);
  background: var(--color-bg-2);
}
.frame--group:hover {
  border-color: var(--color-warning);
  background: color-mix(in srgb, var(--color-warning) 10%, var(--color-bg-2));
}
.frame--group .frame-tab:hover {
  background: color-mix(in srgb, var(--color-warning) 20%, var(--color-bg-0));
  color: var(--color-text-1);
}

.frame-tab {
  background: color-mix(in srgb, var(--color-text-3) 12%, var(--color-bg-0));
  color: var(--color-text-3);
  transition:
    background-color 150ms,
    color 150ms;
}
.frame--context .frame-tab:hover {
  background: color-mix(in srgb, var(--color-text-3) 20%, var(--color-bg-0));
  color: var(--color-text-2);
}
.frame--unmapped .frame-tab {
  background: color-mix(in srgb, var(--color-warning) 16%, var(--color-bg-0));
  color: var(--color-warning);
}
.frame--unmapped .frame-tab:hover {
  background: color-mix(in srgb, var(--color-warning) 26%, var(--color-bg-0));
}

.frame-count {
  background: color-mix(in srgb, var(--color-text-3) 22%, var(--color-bg-0));
}
.frame--unmapped .frame-count {
  background: color-mix(in srgb, var(--color-warning) 26%, var(--color-bg-0));
}

.node-cut-inner {
  clip-path: polygon(
    2px 2px,
    calc(100% - 15px) 2px,
    calc(100% - 2px) 15px,
    calc(100% - 2px) calc(100% - 2px),
    2px calc(100% - 2px)
  );
}

.node-comp,
.node-inst,
.node-inst > .node-cut-inner {
  transition: background-color 150ms;
}

.node-comp {
  --node-comp-fill: var(--color-text-4);
  background: var(--node-comp-fill);
}
.node-comp:hover {
  background: color-mix(in srgb, var(--node-comp-fill) 80%, var(--color-accent));
}
.node-comp-selected,
.node-comp-selected:hover {
  background: color-mix(in srgb, var(--node-comp-fill) 45%, var(--color-accent));
}

.node-comp-selected .node-findings {
  background-color: var(--color-bg-1);
  border-color: var(--color-warning);
}

.node-inst {
  background: var(--graph-node-edge);
}
.node-inst > .node-cut-inner {
  background: var(--graph-node);
}
.node-inst:hover > .node-cut-inner {
  background: color-mix(in srgb, var(--graph-node) 90%, var(--color-accent));
}
.node-inst-owned {
  background: var(--color-accent);
}
.node-inst-owned > .node-cut-inner {
  background: color-mix(in srgb, var(--graph-node) 86%, var(--color-accent));
}
.node-inst-selected {
  background: var(--color-accent);
}
.node-inst-selected > .node-cut-inner,
.node-inst-selected:hover > .node-cut-inner {
  background: color-mix(in srgb, var(--graph-node) 68%, var(--color-accent));
}

/* order nodes: paper sheet with a folded top-right corner, tinted by status */
.node-sheet {
  --sheet-edge: var(--graph-node-edge);
  --sheet-tint: var(--graph-node);
  clip-path: polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 0 100%);
  background: var(--sheet-edge);
  transition: background-color 150ms;
}
.node-sheet--partial {
  --sheet-edge: color-mix(in srgb, var(--color-warning) 60%, var(--graph-node-edge));
  --sheet-tint: color-mix(in srgb, var(--graph-node) 94%, var(--color-warning));
}
.node-sheet--fulfilled {
  --sheet-edge: color-mix(in srgb, var(--color-accent) 60%, var(--graph-node-edge));
  --sheet-tint: color-mix(in srgb, var(--graph-node) 94%, var(--color-accent));
}
.node-sheet-inner {
  clip-path: polygon(
    1.5px 1.5px,
    calc(100% - 16.7px) 1.5px,
    calc(100% - 1.5px) 16.7px,
    calc(100% - 1.5px) calc(100% - 1.5px),
    1.5px calc(100% - 1.5px)
  );
  background: var(--sheet-tint);
  transition: background-color 150ms;
}
.node-sheet:hover .node-sheet-inner {
  background: color-mix(in srgb, var(--sheet-tint) 92%, var(--color-accent));
}
.node-sheet-selected {
  background: var(--color-accent);
}
.node-sheet-selected .node-sheet-inner,
.node-sheet-selected:hover .node-sheet-inner {
  background: color-mix(in srgb, var(--sheet-tint) 80%, var(--color-accent));
}
.node-sheet-fold {
  position: absolute;
  top: 0;
  right: 0;
  width: 16px;
  height: 16px;
  clip-path: polygon(0 0, 0 100%, 100% 100%);
  background: var(--sheet-edge);
  pointer-events: none;
  transition: background-color 150ms;
}
.node-sheet-selected .node-sheet-fold {
  background: var(--color-accent);
}
.node-sheet-selected .node-findings {
  background-color: var(--color-bg-1);
  border-color: var(--color-warning);
}

.node-proc {
  border: 1.5px solid var(--graph-node-edge);
  border-radius: 6px;
  background: var(--graph-node);
  color: var(--color-text-1);
  transition:
    background-color 150ms,
    border-color 150ms;
}
.node-proc:hover {
  background: color-mix(in srgb, var(--graph-node) 90%, var(--color-accent));
}
.node-proc-selected,
.node-proc-selected:hover {
  border: 2px solid var(--color-accent);
  background: color-mix(in srgb, var(--graph-node) 82%, var(--color-accent));
}
.node-proc-selected .node-findings {
  background-color: var(--graph-node);
  border-color: var(--color-warning);
}
.node-proc-pinned,
.node-proc-pinned:hover {
  border-color: var(--color-accent);
  box-shadow: inset 0 0 0 1px var(--color-accent);
}
.node-proc-host:not(.node-proc-selected),
.node-proc-host:not(.node-proc-selected):hover {
  /* strong fill, distinct from selection’s solid accent rim */
  border: 1.5px solid color-mix(in srgb, var(--color-accent) 55%, var(--graph-node-edge));
  background: color-mix(in srgb, var(--color-accent) 28%, var(--graph-node));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-accent) 35%, transparent);
}
.node-proc--silent {
  border-style: dashed;
}
.node-proc--unresolved,
.node-proc--unresolved:hover {
  border: 1.5px dashed var(--color-text-3);
  background: color-mix(in srgb, var(--color-bg-2) 70%, transparent);
  cursor: default;
}

/* unmapped instances — same solid card weight as mapped instances */
.node-inst-unmapped {
  border: 1.5px dashed var(--color-text-3);
  border-radius: 6px;
  background: var(--graph-node);
  transition:
    border-color 150ms,
    background-color 150ms;
}
.node-inst-unmapped:hover {
  border-color: var(--color-text-2);
  background: color-mix(in srgb, var(--graph-node) 90%, var(--color-accent));
}
.node-inst-unmapped-selected,
.node-inst-unmapped-selected:hover {
  border: 2px solid var(--color-accent);
  background: color-mix(in srgb, var(--graph-node) 82%, var(--color-accent));
}

.emel-flow :deep(.vue-flow__node) {
  animation: flow-fade-in 180ms ease-out;
  transition: box-shadow 200ms;
}
.emel-flow :deep(.vue-flow__edge) {
  animation: flow-fade-in 240ms ease-out 60ms backwards;
  cursor: default;
}
@keyframes flow-fade-in {
  from {
    opacity: 0;
  }
}

.tooltip-wrap {
  width: 288px;
  max-width: calc(100% - 16px);
  max-height: calc(100% - 16px);
  overflow-x: hidden;
  overflow-y: auto;
  animation: flow-fade-in 150ms ease-out;
}
@media (prefers-reduced-motion: reduce) {
  .emel-flow :deep(.vue-flow__node),
  .emel-flow :deep(.vue-flow__edge) {
    animation: none;
  }
}

.emel-flow :deep(.vue-flow__edge-path) {
  stroke: var(--graph-edge);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
  transition:
    stroke 150ms,
    stroke-width 150ms,
    stroke-opacity 150ms;
}
.emel-flow :deep(.vue-flow__edge.edge-hovered .vue-flow__edge-path),
.emel-flow :deep(.vue-flow__edge.edge-active .vue-flow__edge-path) {
  stroke: var(--color-accent);
  stroke-width: 2;
}
.emel-flow :deep(.vue-flow__edge.edge-flowing .channel-edge-flow) {
  stroke-width: 2;
  stroke-dasharray: 12 10;
  animation: channel-edge-flow 0.85s linear infinite;
}
@keyframes channel-edge-flow {
  to {
    stroke-dashoffset: -22; /* 12+10 */
  }
}
@media (prefers-reduced-motion: reduce) {
  .emel-flow :deep(.vue-flow__edge.edge-flowing .channel-edge-flow) {
    animation: none;
  }
}
.emel-flow :deep(.vue-flow__edge.edge-flowing .vue-flow__edge-path) {
  stroke: transparent !important;
}
.emel-flow :deep(.vue-flow__edge.edge-dim .vue-flow__edge-path) {
  stroke-opacity: 0.45;
}
.emel-flow :deep(.vue-flow__handle) {
  width: 6px;
  height: 6px;
  border: none;
  background: var(--color-border-2, rgba(120, 140, 130, 0.7));
}
.emel-flow :deep(.vue-flow__controls) {
  box-shadow: none;
}
.emel-flow :deep(.vue-flow__controls-button) {
  border: 1px solid var(--color-border-2, rgba(120, 140, 130, 0.4));
  background: var(--color-bg-1, #1a1a1a);
  fill: var(--color-text-3, #999);
  transition: background-color 150ms;
}
.emel-flow :deep(.vue-flow__controls-button:hover) {
  background: var(--color-bg-2, #222);
}

/*
 * Light theme graph: soft workspace canvas, white cards, quiet gray relations.
 * Edge halo (ChannelEdge) separates strokes from the grid without thickening ink.
 */
[data-theme='light'] .emel-flow {
  /* Neutral paper — must not read like list selection (accent wash) */
  --graph-canvas: #f2f3f5;
  --graph-node: #ffffff;
  --graph-node-edge: color-mix(in srgb, var(--color-text-1) 24%, var(--graph-node));
  --graph-edge: var(--color-text-3);
  --graph-edge-halo: var(--graph-canvas);
  --graph-grid: color-mix(in srgb, var(--color-text-1) 9%, transparent);
  background: var(--graph-canvas);
}
[data-theme='light'] .emel-flow :deep(.vue-flow__edge-path) {
  stroke: var(--graph-edge);
}
[data-theme='light'] .emel-flow :deep(.vue-flow__edge.edge-hovered .vue-flow__edge-path),
[data-theme='light'] .emel-flow :deep(.vue-flow__edge.edge-active .vue-flow__edge-path) {
  stroke: var(--color-accent);
  stroke-width: 2;
}
[data-theme='light'] .emel-flow :deep(.vue-flow__edge.edge-flowing .channel-edge-flow) {
  stroke-width: 2;
}
[data-theme='light'] .emel-flow :deep(.vue-flow__edge.edge-hovered .channel-edge-halo),
[data-theme='light'] .emel-flow :deep(.vue-flow__edge.edge-active .channel-edge-halo) {
  stroke-width: 6;
}
[data-theme='light'] .node-comp {
  --node-comp-fill: var(--graph-node);
  filter: drop-shadow(0 0 0.55px color-mix(in srgb, var(--color-text-1) 40%, transparent))
    drop-shadow(0 1px 2px color-mix(in srgb, var(--color-text-1) 7%, transparent));
}
[data-theme='light'] .node-inst {
  background: var(--graph-node-edge);
}
[data-theme='light'] .node-inst > .node-cut-inner {
  background: var(--graph-node);
}
[data-theme='light'] .node-inst:hover > .node-cut-inner {
  background: color-mix(in srgb, var(--graph-node) 90%, var(--color-accent));
}
[data-theme='light'] .node-inst-owned > .node-cut-inner,
[data-theme='light'] .node-inst-selected > .node-cut-inner,
[data-theme='light'] .node-inst-selected:hover > .node-cut-inner {
  background: color-mix(in srgb, var(--graph-node) 72%, var(--color-accent));
}
[data-theme='light'] .node-proc,
[data-theme='light'] .node-inst-unmapped {
  background: var(--graph-node);
  border-color: var(--graph-node-edge);
}
[data-theme='light'] .node-proc:hover,
[data-theme='light'] .node-inst-unmapped:hover {
  background: color-mix(in srgb, var(--graph-node) 90%, var(--color-accent));
}
[data-theme='light'] .node-proc-selected,
[data-theme='light'] .node-proc-selected:hover,
[data-theme='light'] .node-inst-unmapped-selected,
[data-theme='light'] .node-inst-unmapped-selected:hover {
  background: var(--graph-node);
}
[data-theme='light'] .node-proc-host:not(.node-proc-selected),
[data-theme='light'] .node-proc-host:not(.node-proc-selected):hover {
  border-color: color-mix(in srgb, var(--color-accent) 50%, var(--graph-node-edge));
  background: color-mix(in srgb, var(--color-accent) 18%, var(--graph-node));
}
[data-theme='light'] .node-sheet {
  --sheet-edge: var(--graph-node-edge);
  --sheet-tint: var(--graph-node);
}
[data-theme='light'] .frame--context {
  background: color-mix(in srgb, var(--color-text-1) 8%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-text-1) 16%, transparent);
}
[data-theme='light'] .frame--context:hover {
  background: color-mix(in srgb, var(--color-text-1) 12%, transparent);
}
[data-theme='light'] .frame--context .frame-tab {
  background: var(--graph-node);
  color: var(--color-text-2);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-text-1) 12%, transparent);
}
[data-theme='light'] .frame--unmapped {
  background: var(--graph-node);
}
[data-theme='light'] .frame--group {
  background: color-mix(in srgb, var(--graph-canvas) 55%, var(--graph-node));
}
</style>
