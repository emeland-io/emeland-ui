import { describe, expect, it } from 'vitest'
import { channelPath, planChannelRoute, type Box } from '@/utils/channelRoute'

const node = (x: number, y: number, w = 272, h = 68): Box => ({ x, y, width: w, height: h })

function segmentInside(d: string, box: Box, axis: 'v' | 'h'): boolean {
  const tokens = d
    .replace(/([MLQ])/g, ' $1 ')
    .trim()
    .split(/\s+/)
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i < tokens.length; i++) {
    const cmd = tokens[i]
    if (cmd === 'M' || cmd === 'L') {
      pts.push({ x: Number(tokens[++i]), y: Number(tokens[++i]) })
    } else if (cmd === 'Q') {
      i += 2
      pts.push({ x: Number(tokens[++i]), y: Number(tokens[++i]) })
    }
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    const vertical = Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) > 4
    const horizontal = Math.abs(a.y - b.y) < 1 && Math.abs(a.x - b.x) > 4
    if (axis === 'v' && !vertical) continue
    if (axis === 'h' && !horizontal) continue
    const minX = Math.min(a.x, b.x)
    const maxX = Math.max(a.x, b.x)
    const minY = Math.min(a.y, b.y)
    const maxY = Math.max(a.y, b.y)
    const overlaps =
      maxX > box.x + 2 &&
      minX < box.x + box.width - 2 &&
      maxY > box.y + 2 &&
      minY < box.y + box.height - 2
    if (overlaps) return true
  }
  return false
}

const verticalInside = (d: string, box: Box) => segmentInside(d, box, 'v')
const horizontalInside = (d: string, box: Box) => segmentInside(d, box, 'h')

describe('planChannelRoute', () => {
  it('uses a mid step when the span is empty', () => {
    const source = node(0, 100)
    const target = node(500, 100)
    const route = planChannelRoute({
      source,
      target,
      sourceY: 134,
      targetY: 134,
      obstacles: [],
    })
    expect(route.type).toBe('step')
    if (route.type === 'step') {
      expect(route.centerX).toBeGreaterThan(272)
      expect(route.centerX).toBeLessThan(500)
    }
  })

  it('skirts instead of climbing the right face of a bypassed node', () => {
    // Matches the red-circle bug: source below-left, target above-right,
    // intermediate card in between — a mid/late vertical hugs its right side.
    const source = node(0, 200)
    const bypassed = node(400, 100) // staging-policy-filter
    const target = node(900, 40)
    const route = planChannelRoute({
      source,
      target,
      sourceY: 234, // below bypassed
      targetY: 74, // above bypassed
      obstacles: [bypassed],
    })
    expect(route.type).toBe('skirt')
    if (route.type === 'skirt') {
      // Must clear the bypassed card, not run along its side.
      expect(route.skirtY).toBeGreaterThan(bypassed.y + bypassed.height)
    }
  })

  it('skirt path never places a vertical on the bypassed node x-range', () => {
    const source = node(0, 200)
    const bypassed = node(400, 100)
    const target = node(900, 40)
    const route = planChannelRoute({
      source,
      target,
      sourceY: 234,
      targetY: 74,
      obstacles: [bypassed],
    })
    expect(route.type).toBe('skirt')
    const d = channelPath(272, 234, 900, 74, route)
    // Vertical segments in the path are only at stub x near source/target —
    // no "L centerX" inside the bypassed node's [x, x+width].
    expect(d).not.toMatch(new RegExp(`L ${bypassed.x + bypassed.width}\\b`))
    expect(route.type === 'skirt' && route.skirtY > bypassed.y + bypassed.height).toBe(true)
  })

  it('skirts a right-to-left edge around the cards it would otherwise cut', () => {
    const target = node(24, 368)
    const bypassed = node(1688, 367)
    const source = node(3352, 739)
    const route = planChannelRoute({
      source,
      target,
      sourceY: 773,
      targetY: 402,
      obstacles: [bypassed],
    })
    expect(route.type).toBe('skirt')
    const d = channelPath(source.x + source.width, 773, target.x, 402, route)
    for (const box of [source, target, bypassed]) {
      expect(verticalInside(d, box)).toBe(false)
      expect(horizontalInside(d, box)).toBe(false)
    }
  })

  it('keeps a step when a clear early corridor exists with no body cross', () => {
    // Bypassed node is far below both handles — vertical in the first gap is fine.
    const source = node(0, 0)
    const bypassed = node(400, 400)
    const target = node(900, 0)
    const route = planChannelRoute({
      source,
      target,
      sourceY: 34,
      targetY: 34,
      obstacles: [bypassed],
    })
    expect(route.type).toBe('step')
  })
})
