import { ref, watchEffect } from 'vue'
import { IconWaveSine } from '@tabler/icons-vue'
import type { ContextMenuItem } from '@/components/ContextMenu.vue'
import { safeStorage } from '@/utils/storage'

/** Dash-flow on active/pinned relationship edges. Shared across resource graphs */
const STORAGE_KEY = 'emeland-graph-edge-flow'

function readStored(): boolean {
  const v = safeStorage()?.getItem(STORAGE_KEY)
  // default on — selection/pins should read as living relations
  if (v === null || v === undefined) return true
  return v === '1' || v === 'true'
}

const edgeFlow = ref(readStored())

watchEffect(() => {
  safeStorage()?.setItem(STORAGE_KEY, edgeFlow.value ? '1' : '0')
})

/** Pane-menu check item for the shared edge-flow preference */
export function graphEdgeFlowMenuItem(enabled: boolean): ContextMenuItem {
  return {
    id: 'edge-flow',
    label: 'Animate relations',
    icon: IconWaveSine,
    checked: enabled,
    separatorBefore: true,
  }
}

export function applyGraphEdgeFlowMenuAction(action: string): boolean {
  if (action !== 'edge-flow') return false
  edgeFlow.value = !edgeFlow.value
  return true
}

export function useGraphEdgeFlow() {
  function setEdgeFlow(on: boolean) {
    edgeFlow.value = on
  }
  function toggleEdgeFlow() {
    edgeFlow.value = !edgeFlow.value
  }
  return { edgeFlow, setEdgeFlow, toggleEdgeFlow }
}
