import { ref, watchEffect } from 'vue'
import { IconBorderNone, IconGrid3x3, IconGridDots } from '@tabler/icons-vue'
import type { ContextMenuItem } from '@/components/ContextMenu.vue'
import { safeStorage } from '@/utils/storage'

export type GraphGridMode = 'lines' | 'dots' | 'off'

const STORAGE_KEY = 'emeland-graph-grid'
const MODES: GraphGridMode[] = ['lines', 'dots', 'off']

function readStored(): GraphGridMode {
  const v = safeStorage()?.getItem(STORAGE_KEY)
  return v && (MODES as string[]).includes(v) ? (v as GraphGridMode) : 'lines'
}

const grid = ref<GraphGridMode>(readStored())

watchEffect(() => {
  safeStorage()?.setItem(STORAGE_KEY, grid.value)
})

const GRID_OPTIONS: {
  mode: GraphGridMode
  label: string
  icon: typeof IconGrid3x3
}[] = [
  { mode: 'lines', label: 'Squares', icon: IconGrid3x3 },
  { mode: 'dots', label: 'Dots', icon: IconGridDots },
  { mode: 'off', label: 'Off', icon: IconBorderNone },
]

/** Pane-menu radio group for the shared graph grid preference. */
export function graphGridMenuItems(current: GraphGridMode): ContextMenuItem[] {
  return GRID_OPTIONS.map((opt, i) => ({
    id: `grid-${opt.mode}`,
    label: opt.label,
    icon: opt.icon,
    checked: current === opt.mode,
    separatorBefore: i === 0,
  }))
}

export function applyGraphGridMenuAction(action: string): boolean {
  if (!action.startsWith('grid-')) return false
  const mode = action.slice('grid-'.length) as GraphGridMode
  if (!(MODES as string[]).includes(mode)) return false
  grid.value = mode
  return true
}

export function useGraphGrid() {
  function setGrid(mode: GraphGridMode) {
    grid.value = mode
  }
  return { grid, setGrid }
}
