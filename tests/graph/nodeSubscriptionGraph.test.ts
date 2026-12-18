import { describe, it, expect } from 'vitest'
import {
  buildNodeSubscriptionGraph,
  unresolvedUrlId,
  isUnresolvedUrlId,
  relationPathIds,
} from '@/graph/nodeSubscriptionGraph'
import type { Node } from '@/types/node'

function node(nodeId: string, over: Partial<Node> = {}): Node {
  return {
    nodeId,
    displayName: nodeId,
    url: `https://${nodeId}.local`,
    subscriptions: [],
    annotations: {},
    ...over,
  }
}

describe('buildNodeSubscriptionGraph', () => {
  it('creates a selectable node per landscape node with the raw id', () => {
    const g = buildNodeSubscriptionGraph({
      nodes: [
        node('a', {
          displayName: 'Sensor A',
          nodeType: { nodeTypeId: 't', displayName: 'Sensor' },
        }),
        node('b', { displayName: 'Filter B' }),
      ],
    })
    expect(g.nodes.map((n) => n.id).sort()).toEqual(['a', 'b'])
    expect(g.nodes.every((n) => n.kind === 'node' && n.selectable !== false)).toBe(true)
    expect(g.nodes.find((n) => n.id === 'a')!.data).toMatchObject({
      label: 'Sensor A',
      type: 'Sensor',
      url: 'https://a.local',
    })
  })

  it('links subscriptions by peer url to the live advertising node', () => {
    const a = node('a', { url: 'https://a.local', subscriptions: ['https://b.local'] })
    const b = node('b', { url: 'https://b.local', subscriptions: [] })
    const g = buildNodeSubscriptionGraph({ nodes: [a, b] })
    expect(g.edges).toEqual([{ id: 'sub:a:b', source: 'a', target: 'b', kind: 'subscribes' }])
  })

  it('attaches peer display names for tooltips', () => {
    const a = node('a', {
      displayName: 'Sensor A',
      url: 'https://a.local',
      subscriptions: ['https://b.local'],
    })
    const b = node('b', { displayName: 'Filter B', url: 'https://b.local', subscriptions: [] })
    const g = buildNodeSubscriptionGraph({ nodes: [a, b] })
    expect(g.nodes.find((n) => n.id === 'a')!.data).toMatchObject({ consumers: ['Filter B'] })
    expect(g.nodes.find((n) => n.id === 'b')!.data).toMatchObject({ providers: ['Sensor A'] })
  })

  it('adds an unresolved placeholder for dangling subscription urls', () => {
    const a = node('a', {
      url: 'https://a.local',
      subscriptions: ['https://missing.local'],
    })
    const g = buildNodeSubscriptionGraph({ nodes: [a] })
    const unresolvedId = unresolvedUrlId('https://missing.local')
    expect(isUnresolvedUrlId(unresolvedId)).toBe(true)
    const placeholder = g.nodes.find((n) => n.id === unresolvedId)
    expect(placeholder).toMatchObject({
      kind: 'node',
      selectable: false,
      data: {
        label: 'missing.local',
        url: 'https://missing.local',
        host: 'missing.local',
        unresolved: true,
      },
    })
    expect(g.edges).toEqual([
      { id: `sub:a:${unresolvedId}`, source: 'a', target: unresolvedId, kind: 'subscribes' },
    ])
  })

  it('skips empty subscription entries and nodes with no subscriptions', () => {
    const g = buildNodeSubscriptionGraph({
      nodes: [node('a', { subscriptions: ['', 'https://b.local'] }), node('b')],
    })
    expect(g.edges).toHaveLength(1)
    expect(g.edges[0]).toMatchObject({ source: 'a', target: 'b', kind: 'subscribes' })
  })

  it('attaches findings and lays out finite positions', () => {
    const g = buildNodeSubscriptionGraph({
      nodes: [node('a', { subscriptions: ['https://b.local'] }), node('b')],
      findingCountOf: (id) => (id === 'a' ? 2 : 0),
      findingKindsOf: () => ['SomeKind'],
    })
    expect(g.nodes.find((n) => n.id === 'a')!.data).toMatchObject({
      findings: 2,
      findingKinds: ['SomeKind'],
    })
    expect(g.nodes.find((n) => n.id === 'b')!.data.findings).toBeUndefined()
    for (const n of g.nodes) {
      expect(Number.isFinite(n.position.x)).toBe(true)
      expect(Number.isFinite(n.position.y)).toBe(true)
    }
  })

  it('links only the canonical advertiser when several share a url', () => {
    const shared = 'http://emeland.localtest.me/api'
    const g = buildNodeSubscriptionGraph({
      nodes: [
        node('a', { subscriptions: [shared] }),
        node('web', {
          displayName: 'emeland-web-ui-server',
          url: shared,
          nodeType: { nodeTypeId: 't', displayName: 'web-ui-server' },
        }),
        node('inj', {
          displayName: 'c4-doc-injector',
          url: shared,
          nodeType: { nodeTypeId: 'i', displayName: 'c4-doc-injector' },
        }),
      ],
    })
    expect(g.edges.map((e) => e.target)).toEqual(['web'])
    expect(g.nodes.find((n) => n.id === 'web')!.data.colocated).toEqual(['c4-doc-injector'])
    expect(g.nodes.some((n) => n.data.unresolved)).toBe(false)
  })

  it('prefers the peer named like the host over staging duplicates', () => {
    const shared = 'http://policy-filter.localtest.me/api'
    const g = buildNodeSubscriptionGraph({
      nodes: [
        node('sensor', { subscriptions: [shared] }),
        node('policy', { displayName: 'policy-filter', url: shared }),
        node('staging', { displayName: 'staging-policy-filter', url: shared }),
      ],
    })
    expect(g.edges.map((e) => e.target)).toEqual(['policy'])
  })

  it('ignores a subscription to its own url', () => {
    const g = buildNodeSubscriptionGraph({
      nodes: [node('a', { url: 'https://a.local', subscriptions: ['https://a.local'] })],
    })
    expect(g.edges).toEqual([])
    expect(g.nodes).toHaveLength(1)
  })

  it('reuses one unresolved placeholder when multiple nodes subscribe to the same missing url', () => {
    const missing = 'https://missing.local'
    const g = buildNodeSubscriptionGraph({
      nodes: [node('a', { subscriptions: [missing] }), node('b', { subscriptions: [missing] })],
    })
    const unresolvedId = unresolvedUrlId(missing)
    expect(g.nodes.filter((n) => n.id === unresolvedId)).toHaveLength(1)
    expect(g.edges).toHaveLength(2)
  })
})

describe('relationPathIds', () => {
  // s1 -> f -> m -> srv -> i1
  // s2 -> f              -> i2
  const edges = [
    { id: 's1-f', source: 's1', target: 'f' },
    { id: 's2-f', source: 's2', target: 'f' },
    { id: 'f-m', source: 'f', target: 'm' },
    { id: 'm-srv', source: 'm', target: 'srv' },
    { id: 'srv-i1', source: 'srv', target: 'i1' },
    { id: 'srv-i2', source: 'srv', target: 'i2' },
    { id: 'x-y', source: 'x', target: 'y' },
  ]

  it('is just the ids for fewer than two of them', () => {
    expect(relationPathIds(edges, [])).toEqual({ nodes: new Set(), edges: new Set() })
    expect(relationPathIds(edges, ['s1', 's1', ''])).toEqual({
      nodes: new Set(['s1']),
      edges: new Set(),
    })
  })

  it('lights the directed chain between a sensor and a server', () => {
    const r = relationPathIds(edges, ['s1', 'srv'])
    expect([...r.nodes].sort()).toEqual(['f', 'm', 's1', 'srv'])
    expect([...r.edges].sort()).toEqual(['f-m', 'm-srv', 's1-f'])
  })

  it('works regardless of which end was pinned first', () => {
    expect(relationPathIds(edges, ['srv', 's1'])).toEqual(relationPathIds(edges, ['s1', 'srv']))
  })

  it('meets two sensors at their nearest common filter, not the whole downstream', () => {
    const r = relationPathIds(edges, ['s1', 's2'])
    expect([...r.nodes].sort()).toEqual(['f', 's1', 's2'])
    expect([...r.edges].sort()).toEqual(['s1-f', 's2-f'])
  })

  it('meets two injectors at their nearest common server', () => {
    const r = relationPathIds(edges, ['i1', 'i2'])
    expect([...r.nodes].sort()).toEqual(['i1', 'i2', 'srv'])
    expect([...r.edges].sort()).toEqual(['srv-i1', 'srv-i2'])
  })

  it('relates three pins pairwise', () => {
    const r = relationPathIds(edges, ['s1', 's2', 'i1'])
    expect([...r.nodes].sort()).toEqual(['f', 'i1', 'm', 's1', 's2', 'srv'])
    expect(r.edges.has('srv-i2')).toBe(false)
  })

  it('keeps unrelated pins as bare nodes', () => {
    const r = relationPathIds(edges, ['s1', 'y'])
    expect([...r.nodes].sort()).toEqual(['s1', 'y'])
    expect(r.edges.size).toBe(0)
  })
})
