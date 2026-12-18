import { describe, it, expect } from 'vitest'
import { layoutDag, spreadIsolateColumns } from '@/graph/layoutDag'

describe('spreadIsolateColumns', () => {
  it('lays edge-less nodes into multiple columns instead of one tall stack', () => {
    const nodes = Array.from({ length: 8 }, (_, i) => ({
      id: `n${i}`,
      kind: 'node' as const,
      data: { label: `n${i}` },
    }))
    const laid = layoutDag({ nodes, edges: [], direction: 'LR' })
    const wide = spreadIsolateColumns(laid, { maxRows: 4 })

    const xs = new Set(wide.nodes.map((n) => Math.round(n.position.x)))
    expect(xs.size).toBeGreaterThan(1)

    const spanX =
      Math.max(...wide.nodes.map((n) => n.position.x)) -
      Math.min(...wide.nodes.map((n) => n.position.x))
    const spanY =
      Math.max(...wide.nodes.map((n) => n.position.y)) -
      Math.min(...wide.nodes.map((n) => n.position.y))
    expect(spanX).toBeGreaterThan(spanY)
  })

  it('keeps connected pipeline positions and parks isolates to the right', () => {
    const laid = layoutDag({
      nodes: [
        { id: 'a', kind: 'node', data: { label: 'a' } },
        { id: 'b', kind: 'node', data: { label: 'b' } },
        { id: 'lonely', kind: 'node', data: { label: 'lonely' } },
      ],
      edges: [{ id: 'e', source: 'a', target: 'b', kind: 'subscribes' }],
      direction: 'LR',
      rankSep: 260,
    })
    const a = laid.nodes.find((n) => n.id === 'a')!
    const wide = spreadIsolateColumns(laid, { maxRows: 4 })
    expect(wide.nodes.find((n) => n.id === 'a')!.position).toEqual(a.position)
    const lonely = wide.nodes.find((n) => n.id === 'lonely')!
    const b = wide.nodes.find((n) => n.id === 'b')!
    expect(lonely.position.x).toBeGreaterThan(b.position.x)
  })
})
