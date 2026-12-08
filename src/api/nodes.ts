import { z } from 'zod'
import { API } from '@/constants/api'
import type { Node, NodeType, NodeTypeRef } from '@/types/node'
import { decodeAnnotations } from './decode'
import { MINIMAL_LIST_FIELDS, decodeTypeEntity, makeResourceApi } from './resource'
import type {
  NodeView as NodeWire,
  NodeSummaryView as NodeSummaryWire,
  NodeType as NodeTypeWire,
} from './gen/types.gen'
import { zNodeSummaryView, zNodeType, zNodeView, zInstanceListItem } from './gen/zod.gen'

type NodeTypeViewWire = NodeWire['nodeType']

const zNodeIdentity = {
  url: z.string().optional(),
  subscriptions: z.array(z.string()).optional(),
}

const zNodeSummaryViewWithIdentity = zNodeSummaryView.extend(zNodeIdentity)
const zNodeViewWithIdentity = zNodeView.extend(zNodeIdentity)

type NodeSummaryWireWithIdentity = NodeSummaryWire & {
  url?: string
  subscriptions?: string[]
}
type NodeWireWithIdentity = NodeWire & {
  url?: string
  subscriptions?: string[]
}

function decodeNodeTypeRef(raw: NodeTypeViewWire): NodeTypeRef | undefined {
  if (!raw) return undefined
  return { nodeTypeId: raw.nodeTypeId, displayName: raw.displayName ?? '' }
}

function decodeNode(res: NodeWireWithIdentity | NodeSummaryWireWithIdentity): Node {
  return {
    nodeId: res.nodeId,
    displayName: res.displayName ?? '',
    description: res.description ?? '',
    nodeType: decodeNodeTypeRef(res.nodeType),
    url: res.url ?? '',
    subscriptions: res.subscriptions ?? [],
    annotations: decodeAnnotations(res.annotations),
  }
}

// the node list endpoint returns node summaries, not minimal list items
const nodes = makeResourceApi<Node, NodeWireWithIdentity, NodeSummaryWireWithIdentity>({
  name: 'Node',
  namePlural: 'nodes',
  listPath: API.NODES.list,
  byIdPath: API.NODES.byId,
  mocks: async () => (await import('@/mocks/nodes')).nodes,
  scopedResource: 'nodes',
  idKey: 'nodeId',
  idOf: (n) => n.nodeId,
  listSchema: zNodeSummaryViewWithIdentity,
  fromList: decodeNode,
  responseSchema: zNodeViewWithIdentity,
  decode: decodeNode,
})

export const fetchNodes = nodes.fetchAll
export const fetchNodeById = nodes.fetchById

const nodeTypes = makeResourceApi<NodeType, NodeTypeWire>({
  name: 'Node type',
  namePlural: 'node types',
  listPath: API.NODE_TYPES.list,
  byIdPath: API.NODE_TYPES.byId,
  mocks: async () => (await import('@/mocks/nodes')).nodeTypes,
  scopedResource: 'nodeTypes',
  idKey: 'nodeTypeId',
  idOf: (t) => t.nodeTypeId,
  listSchema: zInstanceListItem,
  requireListFields: MINIMAL_LIST_FIELDS,
  responseSchema: zNodeType,
  decode: (res) => decodeTypeEntity('nodeTypeId', res),
})

export const fetchNodeTypes = nodeTypes.fetchAll
export const fetchNodeTypeById = nodeTypes.fetchById
