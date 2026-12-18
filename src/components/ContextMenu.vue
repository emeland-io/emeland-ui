<script setup lang="ts">
import { nextTick, ref, watch, type Component } from 'vue'
import { IconCheck } from '@tabler/icons-vue'
import { useWindowKeydown } from '@/composables/useWindowKeydown'

export interface ContextMenuItem {
  id: string
  label: string
  icon?: Component
  hint?: string
  disabled?: boolean
  /** draws a divider above the item */
  separatorBefore?: boolean
  /** radio/check mark on the trailing edge (e.g. grid mode) */
  checked?: boolean
}

/**
 * Right-click menu anchored at a viewport point
 */
const props = withDefaults(
  defineProps<{
    open: boolean
    x: number
    y: number
    items: ContextMenuItem[]
    label?: string
  }>(),
  { label: 'Context menu' },
)

const emit = defineEmits<{
  select: [id: string]
  close: []
}>()

const menuEl = ref<HTMLElement | null>(null)
const pos = ref({ left: 0, top: 0 })
const cursor = ref(-1)

const MARGIN = 8

function clampIntoViewport() {
  const el = menuEl.value
  if (!el) return
  const { width, height } = el.getBoundingClientRect()
  const maxLeft = window.innerWidth - width - MARGIN
  const maxTop = window.innerHeight - height - MARGIN
  pos.value = {
    left: Math.max(MARGIN, Math.min(props.x, maxLeft)),
    top: Math.max(MARGIN, Math.min(props.y, maxTop)),
  }
}

watch(
  () => [props.open, props.x, props.y] as const,
  async ([open]) => {
    if (!open) return
    cursor.value = -1
    pos.value = { left: props.x, top: props.y }
    await nextTick()
    clampIntoViewport()
    menuEl.value?.focus({ preventScroll: true })
  },
)

function enabledIndexes(): number[] {
  return props.items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0)
}

function moveCursor(dir: 1 | -1) {
  const idx = enabledIndexes()
  if (idx.length === 0) return
  const at = idx.indexOf(cursor.value)
  const next = at < 0 ? (dir === 1 ? 0 : idx.length - 1) : (at + dir + idx.length) % idx.length
  cursor.value = idx[next]!
}

function activate(i: number) {
  const item = props.items[i]
  if (!item || item.disabled) return
  emit('select', item.id)
  emit('close')
}

function onKeydown(e: KeyboardEvent) {
  if (!props.open) return
  switch (e.key) {
    case 'Escape':
      e.preventDefault()
      e.stopImmediatePropagation()
      emit('close')
      break
    case 'ArrowDown':
    case 'ArrowUp':
      e.preventDefault()
      e.stopImmediatePropagation()
      moveCursor(e.key === 'ArrowDown' ? 1 : -1)
      break
    case 'Enter':
    case ' ':
      e.preventDefault()
      e.stopImmediatePropagation()
      activate(cursor.value)
      break
    case 'Tab':
      e.preventDefault()
      e.stopImmediatePropagation()
      break
  }
}
useWindowKeydown(onKeydown)

function onOutsidePointer(e: MouseEvent) {
  if (!props.open) return
  if (menuEl.value?.contains(e.target as Node)) return
  emit('close')
}

function onDismiss() {
  if (props.open) emit('close')
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      window.addEventListener('mousedown', onOutsidePointer, true)
      window.addEventListener('contextmenu', onOutsidePointer, true)
      window.addEventListener('blur', onDismiss)
      window.addEventListener('resize', onDismiss)
      window.addEventListener('scroll', onDismiss, true)
    } else {
      window.removeEventListener('mousedown', onOutsidePointer, true)
      window.removeEventListener('contextmenu', onOutsidePointer, true)
      window.removeEventListener('blur', onDismiss)
      window.removeEventListener('resize', onDismiss)
      window.removeEventListener('scroll', onDismiss, true)
    }
  },
)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      ref="menuEl"
      class="fixed z-[110] min-w-44 rounded-md border border-border-1 bg-bg-0 py-1 shadow-2xl outline-none"
      :style="{ left: `${pos.left}px`, top: `${pos.top}px` }"
      role="menu"
      :aria-label="label"
      tabindex="-1"
      @contextmenu.prevent
    >
      <template
        v-for="(item, i) in items"
        :key="item.id"
      >
        <div
          v-if="item.separatorBefore"
          class="my-1 h-px bg-border-1"
          role="separator"
        />
        <button
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-body transition-colors"
          :class="[
            item.disabled
              ? 'cursor-default text-text-4'
              : i === cursor
                ? 'bg-accent/10 text-text-1'
                : 'text-text-2 hover:bg-bg-2 hover:text-text-1',
          ]"
          :disabled="item.disabled"
          @mouseenter="!item.disabled && (cursor = i)"
          @click.stop="activate(i)"
        >
          <component
            :is="item.icon"
            v-if="item.icon"
            :size="14"
            :stroke-width="1.75"
            class="shrink-0 text-text-3"
          />
          <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
          <IconCheck
            v-if="item.checked"
            :size="14"
            :stroke-width="2"
            class="ml-4 shrink-0 text-accent"
          />
          <span
            v-else-if="item.hint"
            class="ml-4 max-w-40 shrink-0 truncate font-mono text-micro text-text-4"
          >
            {{ item.hint }}
          </span>
        </button>
      </template>
    </div>
  </Teleport>
</template>
