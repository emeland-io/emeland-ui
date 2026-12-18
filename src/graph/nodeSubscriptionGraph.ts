import type { Node } from '@/types/node'
import type { GraphModel, GraphEdge, LandscapeNodeData } from '@/types/graph'
import { layoutDag, spreadIsolateColumns, type DagNode } from './layoutDag'
import { findingData } from './helpers'
import { shortNodeUrl, splitNodeUrl } from '@/utils/nodeUrl'

/** Prefix for placeholder nodes that advertise a subscription URL with no live peer. */
export const UNRESOLVED_URL_PREFIX = 'url:'

export function unresolvedUrlId(url: string): string {
  return `${UNRESOLVED_URL_PREFIX}${url}`
}

export function isUnresolvedUrlId(id: string): boolean {
  return id.startsWith(UNRESOLVED_URL_PREFIX)
}

export interface NodeSubscriptionGraphInput {
  nodes: Node[]
  findingCountOf?: (nodeId: string) => number
  findingKindsOf?: (nodeId: string) => string[]
}

/**
 * First DNS label of the host (policy-filter.localtest.me → policy-filter).
 */
export function urlHostLabel(url: string): string {
  const host = splitNodeUrl(url).host.split(':')[0] ?? ''
  return host.split('.')[0]?.toLowerCase() ?? ''
}

/**
 * Pick a single canonical advertiser for a subscription URL so the graph reads
 * as architecture (one edge per hop) instead of a hairball when seed-only
 * nodes share a peer URL (staging-policy-filter, injectors, …).
 */
export function pickCanonicalAdvertisers(url: string, candidates: Node[]): Node[] {
  if (candidates.length <= 1) return candidates

  const label = urlHostLabel(url)

  function score(n: Node): number {
    const name = n.displayName
    const type = n.nodeType?.displayName ?? ''
    const nameL = name.toLowerCase()
    const typeL = type.toLowerCase()
    let s = 0

    if (label) {
      if (nameL === label) s += 100
      if (nameL === `emeland-${label}`) s += 95
      if (nameL.endsWith(`-${label}`) || nameL.startsWith(`${label}-`)) s += 55
      if (typeL === label) s += 85
      if (label === 'emeland' && typeL === 'web-ui-server') s += 100
      if (label === 'model-server' && nameL === 'emeland-model-server') s += 95
      if (label === 'replica' && nameL === 'emeland-replica') s += 95
      if (label === 'sandbox' && nameL === 'emeland-sandbox') s += 95
    }

    if (/injector/i.test(type) || /injector/i.test(name)) s -= 45
    if (/^staging-/i.test(name)) s -= 35
    if (/^partner-/i.test(name)) s -= 25
    if (/^edge-/i.test(name)) s -= 20
    // seed sensors that borrow a peer URL must not win as the hop target
    if (/sensor$/i.test(type) && label && nameL !== label && nameL !== `emeland-${label}`) s -= 30

    return s
  }

  let best = candidates[0]!
  let bestScore = score(best)
  for (let i = 1; i < candidates.length; i++) {
    const n = candidates[i]!
    const sc = score(n)
    if (sc > bestScore || (sc === bestScore && n.displayName.localeCompare(best.displayName) < 0)) {
      best = n
      bestScore = sc
    }
  }
  return [best]
}

/**
 * Directed subscription graph: each landscape node is a vertex; each entry in
 * `subscriptions` is an edge keyed by peer base URL, resolved to the
 * canonical live node advertising that URL (or an unresolved placeholder).
 */
export function buildNodeSubscriptionGraph({
  nodes,
  findingCountOf,
  findingKindsOf,
}: NodeSubscriptionGraphInput): GraphModel {
  const all = nodes ?? []
  // several records can advertise one URL (an in-process injector, a restarted peer)
  const byUrl = new Map<string, Node[]>()
  for (const n of all) {
    if (n.url) byUrl.set(n.url, [...(byUrl.get(n.url) ?? []), n])
  }

  const labelById = new Map<string, string>()
  const dagNodes: DagNode[] = all.map((n) => {
    labelById.set(n.nodeId, n.displayName)
    const peers = n.url ? (byUrl.get(n.url) ?? []) : []
    const colocated = peers
      .filter((p) => p.nodeId !== n.nodeId)
      .map((p) => p.displayName)
      .sort((a, b) => a.localeCompare(b))
    return {
      id: n.nodeId,
      kind: 'node' as const,
      selectable: true,
      data: {
        label: n.displayName,
        description: n.description || undefined,
        type: n.nodeType?.displayName || undefined,
        url: n.url || undefined,
        host: n.url ? shortNodeUrl(n.url) : undefined,
        ...(colocated.length ? { colocated } : {}),
        ...findingData(n.nodeId, findingCountOf, findingKindsOf),
      } satisfies LandscapeNodeData,
    }
  })

  const edges: GraphEdge[] = []
  const unresolved = new Map<string, DagNode>()

  for (const n of all) {
    for (const peerUrl of n.subscriptions ?? []) {
      if (!peerUrl || peerUrl === n.url) continue
      const advertisers = byUrl.get(peerUrl)
      if (advertisers?.length) {
        for (const target of pickCanonicalAdvertisers(peerUrl, advertisers)) {
          edges.push({
            id: `sub:${n.nodeId}:${target.nodeId}`,
            source: n.nodeId,
            target: target.nodeId,
            kind: 'subscribes',
          })
        }
        continue
      }
      const id = unresolvedUrlId(peerUrl)
      if (!unresolved.has(id)) {
        const host = shortNodeUrl(peerUrl)
        labelById.set(id, host)
        unresolved.set(id, {
          id,
          kind: 'node',
          selectable: false,
          data: {
            label: host,
            url: peerUrl,
            host,
            unresolved: true,
          } satisfies LandscapeNodeData,
        })
      }
      edges.push({
        id: `sub:${n.nodeId}:${id}`,
        source: n.nodeId,
        target: id,
        kind: 'subscribes',
      })
    }
  }

  dagNodes.push(...unresolved.values())

  // Tooltip peer lists: providers = subscribed-by, consumers = subscribes-to
  const outgoing = new Map<string, string[]>()
  const incoming = new Map<string, string[]>()
  for (const e of edges) {
    const targetLabel = labelById.get(e.target) ?? e.target
    const sourceLabel = labelById.get(e.source) ?? e.source
    outgoing.set(e.source, [...(outgoing.get(e.source) ?? []), targetLabel])
    incoming.set(e.target, [...(incoming.get(e.target) ?? []), sourceLabel])
  }
  for (const n of dagNodes) {
    const data = n.data as LandscapeNodeData
    const providers = incoming.get(n.id)
    const consumers = outgoing.get(n.id)
    if (providers?.length) data.providers = [...new Set(providers)]
    if (consumers?.length) data.consumers = [...new Set(consumers)]
  }

  // Wide LR ranks — subscription pipeline should read as architecture.
  const laidOut = layoutDag({
    nodes: dagNodes,
    edges,
    direction: 'LR',
    rankSep: 560,
    nodeSep: 104,
    edgeSep: 56,
  })
  return spreadIsolateColumns(laidOut, { maxRows: 3, colGap: 56, rowGap: 32, laneGap: 120 })
}

export interface RelationPaths {
  nodes: Set<string>
  edges: Set<string>
}

/**
 * Nodes and edges that relate the given ids to each other along the
 * subscription DAG. For every pair this is the directed path(s) between them,
 * when neither can reach the other, the nearest shared downstream and upstream
 * nodes together with the paths leading to them
 */
export function relationPathIds(edges: GraphEdge[], ids: Iterable<string>): RelationPaths {
  const picked = [...new Set(ids)].filter(Boolean)
  const result: RelationPaths = { nodes: new Set(picked), edges: new Set() }
  if (picked.length < 2) return result

  const out = new Map<string, string[]>()
  const inn = new Map<string, string[]>()
  for (const e of edges) {
    out.set(e.source, [...(out.get(e.source) ?? []), e.target])
    inn.set(e.target, [...(inn.get(e.target) ?? []), e.source])
  }

  const reachCache = new Map<string, Set<string>>()
  const coreachCache = new Map<string, Set<string>>()
  function walk(start: string, next: Map<string, string[]>, cache: Map<string, Set<string>>) {
    const hit = cache.get(start)
    if (hit) return hit
    const seen = new Set<string>()
    const queue = [start]
    while (queue.length) {
      const cur = queue.shift()!
      for (const n of next.get(cur) ?? []) {
        if (n === start || seen.has(n)) continue
        seen.add(n)
        queue.push(n)
      }
    }
    cache.set(start, seen)
    return seen
  }
  const reach = (id: string) => walk(id, out, reachCache)
  const coreach = (id: string) => walk(id, inn, coreachCache)

  /** s, t and everything on a directed path from s to t; null when t is unreachable */
  function between(s: string, t: string): Set<string> | null {
    if (!reach(s).has(t)) return null
    const set = new Set([s, t])
    for (const x of reach(s)) if (coreach(t).has(x)) set.add(x)
    return set
  }

  function add(set: Set<string>) {
    for (const n of set) result.nodes.add(n)
    for (const e of edges) if (set.has(e.source) && set.has(e.target)) result.edges.add(e.id)
  }

  function nearest(common: string[], dir: (id: string) => Set<string>): string[] {
    return common.filter((x) => !common.some((y) => y !== x && dir(y).has(x)))
  }

  for (let i = 0; i < picked.length; i++) {
    for (let j = i + 1; j < picked.length; j++) {
      const a = picked[i]!
      const b = picked[j]!
      const ab = between(a, b)
      const ba = between(b, a)
      if (ab) add(ab)
      if (ba) add(ba)
      if (ab || ba) continue

      const down = [...reach(a)].filter((x) => reach(b).has(x))
      for (const m of nearest(down, reach)) {
        add(between(a, m)!)
        add(between(b, m)!)
      }
      const up = [...coreach(a)].filter((x) => coreach(b).has(x))
      for (const u of nearest(up, coreach)) {
        add(between(u, a)!)
        add(between(u, b)!)
      }
    }
  }
  return result
}
