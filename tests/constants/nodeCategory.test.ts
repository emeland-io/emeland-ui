import { describe, it, expect } from 'vitest'
import type { Node } from '@/types/node'
import {
  categoryFromName,
  categoryFromNames,
  resolveNodeCategory,
  categoryColor,
  categoryColorForNode,
  categoryColorForName,
  categoryColorForNames,
  DEFAULT_CATEGORY_COLOR,
  type NodeCategory,
} from '@/constants/nodeCategory'

function node(typeDisplayName: string | undefined, over: Partial<Node> = {}): Node {
  return {
    nodeId: '00000000-0000-4000-8000-000000000000',
    displayName: 'some-node',
    annotations: {},
    nodeType:
      typeDisplayName === undefined
        ? undefined
        : { nodeTypeId: 'tid', displayName: typeDisplayName },
    ...over,
  }
}

describe('categoryFromName', () => {
  it('matches the exact canonical categories', () => {
    expect(categoryFromName('Sensor')).toBe('Sensor')
    expect(categoryFromName('Filter')).toBe('Filter')
    expect(categoryFromName('Injector')).toBe('Injector')
    expect(categoryFromName('External')).toBe('External')
  })

  it('matches variants as a substring (the git-sensor case)', () => {
    expect(categoryFromName('git-sensor')).toBe('Sensor')
    expect(categoryFromName('file-sensor')).toBe('Sensor')
    expect(categoryFromName('k8s-sensor')).toBe('Sensor')
    expect(categoryFromName('kafka-injector')).toBe('Injector')
    expect(categoryFromName('db-filter')).toBe('Filter')
    expect(categoryFromName('external-api')).toBe('External')
  })

  it('is case-insensitive', () => {
    expect(categoryFromName('GIT-SENSOR')).toBe('Sensor')
    expect(categoryFromName('SENSOR')).toBe('Sensor')
    expect(categoryFromName('Injector')).toBe('Injector')
  })

  it('is order-deterministic (first pattern wins)', () => {
    expect(categoryFromName('sensor-injector')).toBe('Sensor')
    expect(categoryFromName('injector-sensor')).toBe('Sensor')
  })

  it('returns null for empty / missing / non-matching names', () => {
    expect(categoryFromName('')).toBeNull()
    expect(categoryFromName(undefined)).toBeNull()
    expect(categoryFromName(null)).toBeNull()
    expect(categoryFromName('foobar')).toBeNull()
    expect(categoryFromName('git-source')).toBeNull()
  })
})

describe('resolveNodeCategory', () => {
  it('resolves from the node type display name', () => {
    expect(resolveNodeCategory(node('Sensor'))).toBe('Sensor')
    expect(resolveNodeCategory(node('git-sensor'))).toBe('Sensor')
    expect(resolveNodeCategory(node('file-sensor'))).toBe('Sensor')
    expect(resolveNodeCategory(node('k8s-sensor'))).toBe('Sensor')
    expect(resolveNodeCategory(node('External'))).toBe('External')
  })

  it('returns null for an empty or missing node type (unknown state)', () => {
    expect(resolveNodeCategory(node(''))).toBeNull()
    expect(resolveNodeCategory(node(undefined))).toBeNull()
  })

  it('falls back to the node own display name when the type gives no category', () => {
    expect(resolveNodeCategory(node('', { displayName: 'git-sensor' }))).toBe('Sensor')
    expect(resolveNodeCategory(node(undefined, { displayName: 'emeland-filter' }))).toBe('Filter')
    expect(resolveNodeCategory(node('modelsrv', { displayName: 'emeland-filter-fra' }))).toBe(
      'Filter',
    )
    expect(resolveNodeCategory(node('modelsrv', { displayName: 'c4-doc-injector' }))).toBe(
      'Injector',
    )
  })

  it('prefers the type over the node name when both match', () => {
    expect(resolveNodeCategory(node('policy-filter', { displayName: 'ingest-sensor' }))).toBe(
      'Filter',
    )
  })

  it('stays null when neither the type nor the node name matches', () => {
    expect(resolveNodeCategory(node('modelsrv', { displayName: 'emeland-server' }))).toBeNull()
  })
})

describe('categoryFromNames', () => {
  it('returns the first category in argument order', () => {
    expect(categoryFromNames('modelsrv', 'emeland-filter')).toBe('Filter')
    expect(categoryFromNames('k8s-sensor', 'anything-filter')).toBe('Sensor')
    expect(categoryFromNames(undefined, null, '')).toBeNull()
    expect(categoryFromNames()).toBeNull()
  })
})

describe('categoryColor', () => {
  it('maps each category to its color classes', () => {
    const expected: Record<NodeCategory, string> = {
      Sensor: 'bg-node-sensor/15 text-node-sensor',
      Filter: 'bg-node-filter/15 text-node-filter',
      Injector: 'bg-node-injector/15 text-node-injector',
      External: 'bg-node-external/15 text-node-external',
    }
    for (const [cat, cls] of Object.entries(expected)) {
      expect(categoryColor(cat as NodeCategory)).toBe(cls)
    }
  })

  it('falls back to the default color for null', () => {
    expect(categoryColor(null)).toBe(DEFAULT_CATEGORY_COLOR)
  })
})

describe('categoryColorForNode', () => {
  it('colors a node from its type (variant -> Sensor blue)', () => {
    expect(categoryColorForNode(node('git-sensor'))).toBe('bg-node-sensor/15 text-node-sensor')
  })

  it('colors a node from its own name when the type has none (emeland-filter -> Filter)', () => {
    expect(categoryColorForNode(node('modelsrv', { displayName: 'emeland-filter' }))).toBe(
      'bg-node-filter/15 text-node-filter',
    )
  })

  it('uses the neutral default when neither type nor name matches', () => {
    expect(categoryColorForNode(node(''))).toBe(DEFAULT_CATEGORY_COLOR)
    expect(categoryColorForNode(node(undefined))).toBe(DEFAULT_CATEGORY_COLOR)
  })
})

describe('categoryColorForNames', () => {
  it('colors a graph card from type name, else node label', () => {
    expect(categoryColorForNames('modelsrv', 'emeland-filter')).toBe(
      'bg-node-filter/15 text-node-filter',
    )
    expect(categoryColorForNames('modelsrv', 'emeland-server')).toBe(DEFAULT_CATEGORY_COLOR)
  })
})

describe('categoryColorForName', () => {
  it('colors straight from a raw display name (drawer case)', () => {
    expect(categoryColorForName('k8s-sensor')).toBe('bg-node-sensor/15 text-node-sensor')
    expect(categoryColorForName('External')).toBe('bg-node-external/15 text-node-external')
  })

  it('uses the neutral default for empty / non-matching', () => {
    expect(categoryColorForName('')).toBe(DEFAULT_CATEGORY_COLOR)
    expect(categoryColorForName('foobar')).toBe(DEFAULT_CATEGORY_COLOR)
  })
})

describe('real API node data', () => {
  const cases: [string, string, NodeCategory | null][] = [
    ['Sensor System B', 'Sensor', 'Sensor'],
    ['Filter Format Y', 'Filter', 'Filter'],
    ['Injector Target 1', 'Injector', 'Injector'],
    ['External System C', 'External', 'External'],
    ['test-git-sensor', '', 'Sensor'],
    ['Sensor System A', 'Sensor', 'Sensor'],
    ['git-sensor', '', 'Sensor'],
    ['local-filesensor', 'file-sensor', 'Sensor'],
    ['prod-k8s-sensor', 'k8s-sensor', 'Sensor'],
    ['orphan-git-sensor', '', 'Sensor'],
    ['prod-git-sensor', 'git-sensor', 'Sensor'],
    ['emeland-filter', 'modelsrv', 'Filter'],
    ['emeland-server', 'web-ui-server', null],
  ]

  it.each(cases)('%s (type=%s) -> %s', (name, typeName, expected) => {
    expect(resolveNodeCategory(node(typeName, { displayName: name }))).toBe(expected)
  })
})
