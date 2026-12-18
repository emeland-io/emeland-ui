<script setup lang="ts">
import { computed, ref } from 'vue'
import { useApiStore } from '@/stores/apis'
import { useComponentStore } from '@/stores/components'
import { useSystemStore } from '@/stores/systems'
import { useFindingsStore } from '@/stores/findings'
import { useInstanceContext } from '@/composables/useInstanceContext'
import { buildApiGraph } from '@/graph/apiGraph'
import { resolveApiContextFlows } from '@/utils/apiContexts'
import type { GraphNodeClick } from '@/types/graph'
import { prefixedId, stripPrefix } from '@/graph/ids'
import GraphPaneShell from '@/components/graph/GraphPaneShell.vue'
import { type LegendItem } from '@/components/graph/GraphLegend.vue'
import {
  API_PILL,
  COMPONENT_PENTAGON,
  INSTANCE_PENTAGON,
  UNMAPPED_RECT,
} from '@/components/graph/legendSwatches'
import type { Api, ApiInstance } from '@/types/api'

const props = withDefaults(
  defineProps<{
    apis: Api[]
    selectedId: string
    showComponents?: boolean
    showInstances?: boolean
    showUnmapped?: boolean
    showControls?: boolean
    matchIds?: Set<string>
    cursorId?: string
    suspendCursorFollow?: boolean
    showLegend?: boolean
  }>(),
  {
    showComponents: true,
    showInstances: false,
    showUnmapped: true,
    showControls: true,
    matchIds: () => new Set<string>(),
    cursorId: '',
    suspendCursorFollow: false,
    showLegend: false,
  },
)

const emit = defineEmits<{
  select: [id: string]
  'open-component': [id: string]
  'open-instance': [id: string]
  'update:showLegend': [visible: boolean]
}>()

const apiStore = useApiStore()
const componentStore = useComponentStore()
const systemStore = useSystemStore()
const findingsStore = useFindingsStore()

const { contextForInstance } = useInstanceContext()

function instanceContext(inst: ApiInstance): string | undefined {
  const resolved = contextForInstance(inst)
  return resolved.name ?? (resolved.unresolved ? resolved.id : undefined)
}

const contextFlows = computed(() =>
  resolveApiContextFlows({
    apis: props.apis,
    components: componentStore.components,
    componentInstances: componentStore.componentInstances,
    systemInstances: systemStore.systemInstances,
  }),
)

const anyCrosses = computed(() => [...contextFlows.value.values()].some((f) => f.crosses))

const graphModel = computed(() =>
  buildApiGraph({
    apis: props.apis,
    components: componentStore.components,
    systemName: (id) => systemStore.systemMap.get(id)?.displayName,
    findingCountOf: findingsStore.findingCountFor,
    findingKindsOf: findingsStore.findingKindsFor,
    crossesOf: (id) => contextFlows.value.get(id)?.crosses ?? false,
    crossCountOf: (id) => contextFlows.value.get(id)?.crossContexts.length ?? 0,
    instancesOf: (id) => apiStore.getInstancesForApi(id),
    instanceUnresolved: (inst) => contextForInstance(inst).unresolved,
    unmappedInstances: props.showUnmapped ? apiStore.unmappedInstances : [],
    instanceContext,
    systemInstanceName: (id) => systemStore.systemInstanceMap.get(id)?.displayName,
    showComponents: props.showComponents,
    showInstances: props.showInstances,
  }),
)

const legendColumns = computed<LegendItem[][]>(() => {
  const nodes: LegendItem[] = [{ swatch: API_PILL, label: 'api' }]
  if (props.showComponents) nodes.push({ swatch: COMPONENT_PENTAGON, label: 'component' })
  if (props.showInstances) nodes.push({ swatch: INSTANCE_PENTAGON, label: 'instance' })
  if (props.showInstances && props.showUnmapped && apiStore.unmappedInstances.length > 0)
    nodes.push({ swatch: UNMAPPED_RECT, label: 'unmapped' })
  if (anyCrosses.value) nodes.push({ swatch: { shape: 'crossing' }, label: 'crosses boundary' })

  const edges: LegendItem[] = props.showComponents
    ? [
        { swatch: { shape: 'arrow', dashed: true }, label: 'provides' },
        { swatch: { shape: 'arrow', dashed: true }, label: 'consumes' },
        { swatch: { shape: 'chip', type: 'System' }, label: 'system' },
      ]
    : [{ swatch: { shape: 'arrow', dashed: true }, label: 'via component' }]

  return [nodes, edges]
})

function onNodeClick({ id, kind }: GraphNodeClick) {
  if (kind === 'api') emit('select', stripPrefix('api', id))
  else if (kind === 'component') emit('open-component', stripPrefix('component', id))
  else if (kind === 'instance') emit('open-instance', stripPrefix('instance', id))
}
const shell = ref<InstanceType<typeof GraphPaneShell> | null>(null)
defineExpose({
  fit: () => shell.value?.fit(),
  focusSelected: () => shell.value?.focusSelected(),
  focusNode: (id: string) => shell.value?.focusNode(id),
  followNode: (id: string) => shell.value?.followNode(id),
  focusMatches: () => shell.value?.focusMatches(),
  zoomIn: () => shell.value?.zoomIn(),
  zoomOut: () => shell.value?.zoomOut(),
})
</script>

<template>
  <GraphPaneShell
    ref="shell"
    :show-controls="showControls"
    :match-ids="matchIds"
    :nodes="graphModel.nodes"
    :edges="graphModel.edges"
    :selected-id="prefixedId('api', selectedId)"
    :cursor-id="cursorId ? prefixedId('instance', cursorId) : ''"
    :suspend-cursor-follow="suspendCursorFollow"
    :legend-columns="legendColumns"
    :show-legend="showLegend"
    @update:show-legend="emit('update:showLegend', $event)"
    @node-click="onNodeClick"
  />
</template>
