/**
 * Orthogonal channel routing for LR architecture graphs.
 *
 */

export type Box = { x: number; y: number; width: number; height: number }

export type ChannelRoute = { type: 'step'; centerX: number } | { type: 'skirt'; skirtY: number }

export const CHANNEL_FACE_CLEAR = 80
export const CHANNEL_SKIRT_CLEAR = 48
export const CHANNEL_STUB = 28
export const CHANNEL_RADIUS = 12

function freeBands(
  lo: number,
  hi: number,
  boxes: Box[],
  clear: number,
): { a: number; b: number }[] {
  if (hi <= lo) return []
  const blocked = boxes
    .map((g) => [g.x - clear, g.x + g.width + clear] as const)
    .filter(([a, b]) => b > lo && a < hi)
    .sort((p, q) => p[0] - q[0])
  const bands: { a: number; b: number }[] = []
  let cursor = lo
  for (const [a, b] of blocked) {
    if (a > cursor) bands.push({ a: cursor, b: Math.min(a, hi) })
    cursor = Math.max(cursor, b)
    if (cursor >= hi) break
  }
  if (cursor < hi) bands.push({ a: cursor, b: hi })
  return bands.filter((band) => band.b - band.a >= 16)
}

/** Intermediate cards between source right and target left. */
export function intermediatesBetween(source: Box, target: Box, boxes: Box[]): Box[] {
  const left = source.x + source.width
  const right = target.x
  return boxes.filter((g) => g.x + g.width > left + 2 && g.x < right - 2)
}

/** Cards whose body overlaps [lo, hi] on X, source/target included by the caller. */
function boxesOverlappingX(lo: number, hi: number, boxes: Box[]): Box[] {
  return boxes.filter((g) => g.x + g.width > lo && g.x < hi)
}

/**
 * Horizontal lane above or below every box. Slight bias below so forward
 * feeds keep the same side they had before.
 */
function skirtYFor(boxes: Box[], sourceY: number, targetY: number, skirtClear: number): number {
  let maxBottom = Math.max(sourceY, targetY)
  let minTop = Math.min(sourceY, targetY)
  for (const g of boxes) {
    maxBottom = Math.max(maxBottom, g.y + g.height)
    minTop = Math.min(minTop, g.y)
  }
  const below = maxBottom + skirtClear
  const above = minTop - skirtClear
  const midY = (sourceY + targetY) / 2
  return Math.abs(below - midY) <= Math.abs(above - midY) + 12 ? below : above
}

/**
 * Pick a route from source handle → target handle.
 * `sourceY`/`targetY` are handle Y (≈ node mid). Boxes are layout geom.
 */
export function planChannelRoute(input: {
  source: Box
  target: Box
  sourceY: number
  targetY: number
  obstacles: Box[]
  faceClear?: number
  skirtClear?: number
  trunkPad?: number
}): ChannelRoute {
  const faceClear = input.faceClear ?? CHANNEL_FACE_CLEAR
  const skirtClear = input.skirtClear ?? CHANNEL_SKIRT_CLEAR
  const trunkPad = input.trunkPad ?? 36
  const { source, target, sourceY, targetY } = input
  const sourceRight = source.x + source.width
  const targetLeft = target.x
  const midX = (sourceRight + targetLeft) / 2

  if (targetLeft < sourceRight) {
    const lo = Math.min(source.x, target.x)
    const hi = Math.max(sourceRight, target.x + target.width)
    const crossed = boxesOverlappingX(lo, hi, [source, target, ...input.obstacles])
    return { type: 'skirt', skirtY: skirtYFor(crossed, sourceY, targetY, skirtClear) }
  }

  const obstacles = intermediatesBetween(source, target, input.obstacles)
  if (obstacles.length === 0) {
    const lo = sourceRight + trunkPad
    const hi = targetLeft - trunkPad
    return { type: 'step', centerX: hi > lo ? (lo + hi) / 2 : midX }
  }

  // If the step's vertical would pass beside an intermediate (Y overlap), a
  // single elbow always wraps that card's corner (under → up the right face).
  // Skirt instead — verticals only next to source/target.
  const yLo = Math.min(sourceY, targetY)
  const yHi = Math.max(sourceY, targetY)
  const beside = obstacles.filter((g) => g.y < yHi + 8 && g.y + g.height > yLo - 8)

  if (beside.length === 0) {
    // Intermediates exist but sit clear of the step's Y-span — mid corridor is fine.
    const lo = sourceRight + trunkPad
    const hi = targetLeft - trunkPad
    const bands = freeBands(lo, hi, obstacles, faceClear)
    if (bands.length > 0) {
      const band = bands.reduce((a, b) => (b.b - b.a > a.b - a.a ? b : a))
      return { type: 'step', centerX: (band.a + band.b) / 2 }
    }
    return { type: 'step', centerX: midX }
  }

  return { type: 'skirt', skirtY: skirtYFor(obstacles, sourceY, targetY, skirtClear) }
}

function bend(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
  r: number,
): string {
  const d1 = Math.hypot(b.x - a.x, b.y - a.y)
  const d2 = Math.hypot(c.x - b.x, c.y - b.y)
  const rUse = Math.min(r, d1 / 2, d2 / 2)
  if (rUse < 1 || (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) {
    return `L ${b.x} ${b.y}`
  }
  if (a.y === b.y) {
    const xDir = a.x < c.x ? -1 : 1
    const yDir = a.y < c.y ? 1 : -1
    return `L ${b.x + rUse * xDir} ${b.y} Q ${b.x} ${b.y} ${b.x} ${b.y + rUse * yDir}`
  }
  const xDir = a.x < c.x ? 1 : -1
  const yDir = a.y < c.y ? -1 : 1
  return `L ${b.x} ${b.y + rUse * yDir} Q ${b.x} ${b.y} ${b.x + rUse * xDir} ${b.y}`
}

function polyline(pts: { x: number; y: number }[], radius = CHANNEL_RADIUS): string {
  if (pts.length === 0) return ''
  // Drop near-duplicate points
  const cleaned: { x: number; y: number }[] = [pts[0]!]
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]!
    const prev = cleaned[cleaned.length - 1]!
    if (Math.abs(p.x - prev.x) < 0.5 && Math.abs(p.y - prev.y) < 0.5) continue
    cleaned.push(p)
  }
  if (cleaned.length === 1) return `M ${cleaned[0]!.x} ${cleaned[0]!.y}`
  let d = `M ${cleaned[0]!.x} ${cleaned[0]!.y}`
  for (let i = 1; i < cleaned.length; i++) {
    const prev = cleaned[i - 1]!
    const cur = cleaned[i]!
    const next = cleaned[i + 1]
    if (next) d += bend(prev, cur, next, radius)
    else d += ` L ${cur.x} ${cur.y}`
  }
  return d
}

/** Build SVG path for a planned route between handle coordinates. */
export function channelPath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  route: ChannelRoute,
  stub = CHANNEL_STUB,
): string {
  if (targetX < sourceX && route.type === 'step') {
    const skirtY = Math.min(sourceY, targetY) - CHANNEL_SKIRT_CLEAR
    return channelPath(sourceX, sourceY, targetX, targetY, { type: 'skirt', skirtY }, stub)
  }

  if (Math.abs(sourceY - targetY) < 1 && route.type === 'step') {
    return `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`
  }

  if (route.type === 'skirt') {
    let xOut = sourceX + stub
    let xIn = targetX - stub
    if (targetX >= sourceX && xOut > xIn) {
      const mid = (sourceX + targetX) / 2
      xOut = mid
      xIn = mid
    }
    return polyline([
      { x: sourceX, y: sourceY },
      { x: xOut, y: sourceY },
      { x: xOut, y: route.skirtY },
      { x: xIn, y: route.skirtY },
      { x: xIn, y: targetY },
      { x: targetX, y: targetY },
    ])
  }

  let centerX = route.centerX
  const gap = targetX - sourceX
  if (gap > CHANNEL_FACE_CLEAR * 2) {
    centerX = Math.min(
      Math.max(centerX, sourceX + CHANNEL_FACE_CLEAR),
      targetX - CHANNEL_FACE_CLEAR,
    )
  }
  const p1x = Math.min(sourceX + stub, centerX)
  const p4x = Math.max(targetX - stub, centerX)
  return polyline([
    { x: sourceX, y: sourceY },
    { x: p1x, y: sourceY },
    { x: centerX, y: sourceY },
    { x: centerX, y: targetY },
    { x: p4x, y: targetY },
    { x: targetX, y: targetY },
  ])
}
