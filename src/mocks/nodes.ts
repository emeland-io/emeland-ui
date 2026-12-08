import type { NodeView as NodeViewWire, NodeType as NodeTypeWire } from '@/api/gen/types.gen'

type NodeViewMock = NodeViewWire & {
  url: string
  subscriptions: string[]
}

const NT = {
  k8sSensor: 'a1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
  gitSensor: 'bd044ec4-5e2f-5b91-a444-cc120374d21a',
  prometheusSensor: '23a0f50e-3d81-599c-9462-e3c565b4547d',
  kafkaSensor: 'ee6a2b69-d4e6-4b2a-bfa4-78914b2c1bbd',
  argocdSensor: '25318bfb-4de7-4ad2-a8d9-cbb4456a9b49',
  openapiSensor: '6fbed961-d685-4fca-8811-4902a89fb0e3',
  policyFilter: '5a256f6e-ea95-4974-8e43-d822a4d4abea',
  annotationFilter: '5222f29f-e4af-40a5-8e02-a7e35e6551a0',
  c4DocInjector: '28908e40-3a36-593f-9c65-9982247daca6',
  backstageInjector: '53ab82da-7731-424d-8698-163226cc9e7e',
  grafanaInjector: '2a96f916-0cd7-437d-a2f1-705b3d698417',
  externalIngest: 'e08ddfd3-207f-45a8-93de-625d97e49000',
  modelsrv: 'f3a4b5c6-d7e8-4f9a-1b2c-3d4e5f6a7b8c',
  webUiServer: '9f1e2d3c-4b5a-5c6d-8e7f-0a1b2c3d4e5f',
  missing: 'bbbb0001-0000-4000-8000-000000000001',
} as const

export const nodeTypes = [
  // sensors: observe a source system and emit landscape documents
  {
    nodeTypeId: NT.k8sSensor,
    displayName: 'k8s-sensor',
    description:
      'Kubernetes cluster sensor for EmELand. Watches namespaces and workloads and emits SystemInstances, ComponentInstances and findings.',
    annotations: [{ key: 'eximpl.emeland.io/tier', value: 'core' }],
  },
  {
    nodeTypeId: NT.gitSensor,
    displayName: 'git-sensor',
    description:
      'Reads EmELand documents from a branch of a git repository and emits Create events.',
    annotations: [{ key: 'eximpl.emeland.io/tier', value: 'core' }],
  },
  {
    nodeTypeId: NT.prometheusSensor,
    displayName: 'prometheus-sensor',
    description:
      'Runs the Metric discovery queries against Prometheus and emits MetricInstances and MetricValues.',
    annotations: [{ key: 'eximpl.emeland.io/tier', value: 'core' }],
  },
  {
    nodeTypeId: NT.kafkaSensor,
    displayName: 'kafka-sensor',
    description:
      'Consumes landscape events from Kafka topics and emits the carried documents. Reports consumer lag per topic as MetricValues.',
    annotations: [{ key: 'eximpl.emeland.io/tier', value: 'core' }],
  },
  {
    nodeTypeId: NT.argocdSensor,
    displayName: 'argocd-sensor',
    description:
      'Reads Applications from Argo CD and emits SystemInstances and ComponentInstances with their sync and health state.',
    annotations: [{ key: 'eximpl.emeland.io/tier', value: 'community' }],
  },
  {
    nodeTypeId: NT.openapiSensor,
    displayName: 'openapi-sensor',
    description:
      'Fetches OpenAPI documents from the API gateways and emits Apis and ApiInstances including their versions.',
    annotations: [{ key: 'eximpl.emeland.io/tier', value: 'community' }],
  },
  // filters: sit between sensors and the model server and validate or enrich
  {
    nodeTypeId: NT.policyFilter,
    displayName: 'policy-filter',
    description:
      'Evaluates incoming documents against Rego policies. Rejects violations and raises findings for documents that pass with warnings.',
    annotations: [],
  },
  {
    nodeTypeId: NT.annotationFilter,
    displayName: 'annotation-filter',
    description:
      'Normalizes annotation keys and enriches owner-group and owner-identity annotations from the identity directory.',
    annotations: [],
  },
  {
    nodeTypeId: NT.c4DocInjector,
    displayName: 'c4-doc-injector',
    description:
      'Injector that emits C4-PlantUML diagrams from landscape resources and serves them over HTTP.',
    annotations: [],
  },
  {
    nodeTypeId: NT.backstageInjector,
    displayName: 'backstage-injector',
    description:
      'Emits Backstage catalog-info entities for Systems, Components and Apis and serves them as a catalog location.',
    annotations: [],
  },
  {
    nodeTypeId: NT.grafanaInjector,
    displayName: 'grafana-injector',
    description:
      'Provisions one Grafana dashboard per System from the MetricInstances and Thresholds of the model.',
    annotations: [],
  },
  {
    nodeTypeId: NT.externalIngest,
    displayName: 'external-ingest',
    description:
      'Third-party node outside the EmELand deployment. Pushes documents through the public ingest API and is not operated by the platform team.',
    annotations: [],
  },
  // model servers
  {
    nodeTypeId: NT.modelsrv,
    displayName: 'modelsrv',
    description: 'Landscape model server, declared by the operator for the filter and the replica.',
    annotations: [],
  },
  {
    nodeTypeId: NT.webUiServer,
    displayName: 'web-ui-server',
    description:
      'Web UI server with the embedded landscape model, serves the UI and the landscape API.',
    annotations: [],
  },
] satisfies NodeTypeWire[]

export const NODE_MOCK_URLS = {
  k8sSensor: 'http://emeland-k8s-sensor.emeland.mock:8080/api',
  gitSensor: 'http://emeland-gitsensor.emeland.mock:24100/api',
  prometheusSensor: 'http://emeland-prometheus-sensor.emeland.mock:24200/api',
  kafkaSensor: 'http://emeland-kafka-sensor.emeland.mock:24300/api',
  argocdSensor: 'http://emeland-argocd-sensor.emeland.mock:24400/api',
  openapiSensor: 'http://emeland-openapi-sensor.emeland.mock:24500/api',
  k8sSensorFra: 'http://emeland-k8s-sensor.fra.emeland.mock:8080/api',
  modelServerFra: 'http://emeland-model-server.fra.emeland.mock:80/api',
  policyFilter: 'http://emeland-policy-filter.emeland.mock:80/api',
  annotationFilter: 'http://emeland-annotation-filter.emeland.mock:80/api',
  modelServer: 'http://emeland-model-server.emeland.mock:80/api',
  server: 'http://emeland-server.emeland.mock:80/api',
  replica: 'http://emeland-replica.emeland.mock:80/api',
  archive: 'http://emeland-archive.emeland.mock:80/api',
  sandbox: 'http://emeland-sandbox.emeland.mock:80/api',
  backstageInjector: 'http://emeland-backstage-injector.emeland.mock:7007/api',
  grafanaInjector: 'http://emeland-grafana-injector.emeland.mock:3000/api',
  cmdbBridge: 'https://cmdb-bridge.servicenow.mock/api',
  legacyGitSensor: 'http://git-sensor.legacy.mock:24100/api',
  legacyFilter: 'http://emeland-filter.legacy.mock:80/api',
} as const

const URL = NODE_MOCK_URLS

function typeRef(nodeTypeId: string, displayName: string) {
  return { nodeTypeId, resource: 'NodeType' as const, displayName }
}

export const nodes = [
  // ── ber-prod sensors ────────────────────────────────────────────────────────
  {
    nodeId: 'b1c2d3e4-f5a6-4b7c-8d9e-1f2a3b4c5d6e',
    reference: 'emeland://nodeId/b1c2d3e4-f5a6-4b7c-8d9e-1f2a3b4c5d6e',
    displayName: 'k8s-sensor',
    description: 'Watches the ber-prod cluster and pushes namespaces, workloads and findings.',
    url: URL.k8sSensor,
    subscriptions: [URL.modelServer],
    nodeType: typeRef(NT.k8sSensor, 'k8s-sensor'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.6.5' },
      { key: 'eximpl.emeland.io/cluster', value: 'ber-prod' },
      { key: 'emeland.io/owner-groups', value: 'platform-sre' },
    ],
  },
  {
    nodeId: 'c8d9e1f2-a3b4-4c5d-6e7f-8a9b1c2d3e4f',
    reference: 'emeland://nodeId/c8d9e1f2-a3b4-4c5d-6e7f-8a9b1c2d3e4f',
    displayName: 'git-sensor',
    description: 'Watches the landscape repository on branch main.',
    url: URL.gitSensor,
    subscriptions: [URL.modelServer],
    nodeType: typeRef(NT.gitSensor, 'git-sensor'),
    annotations: [{ key: 'eximpl.emeland.io/version', value: 'v0.9.2' }],
  },
  {
    nodeId: 'c2d3e4f5-a6b7-4c8d-9e1f-2a3b4c5d6e7f',
    reference: 'emeland://nodeId/c2d3e4f5-a6b7-4c8d-9e1f-2a3b4c5d6e7f',
    displayName: 'prometheus-sensor',
    description: 'Evaluates the metric instances against kube-prometheus-stack.',
    url: URL.prometheusSensor,
    subscriptions: [URL.modelServer],
    nodeType: typeRef(NT.prometheusSensor, 'prometheus-sensor'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.3.0' },
      { key: 'emeland.io/owner-groups', value: 'platform-sre' },
    ],
  },
  {
    nodeId: '144d2610-dc7a-4952-8da7-3680c15fe41f',
    reference: 'emeland://nodeId/144d2610-dc7a-4952-8da7-3680c15fe41f',
    displayName: 'kafka-sensor',
    description:
      'Consumes landscape.events and deployment.lifecycle from the Event Bus. Currently lagging behind on deployment.lifecycle.',
    url: URL.kafkaSensor,
    subscriptions: [URL.policyFilter],
    nodeType: typeRef(NT.kafkaSensor, 'kafka-sensor'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.4.1' },
      { key: 'eximpl.emeland.io/cluster', value: 'ber-prod' },
      { key: 'emeland.io/owner-groups', value: 'platform-sre' },
    ],
  },
  {
    nodeId: '685322bd-5056-4c3f-902a-73408dea64dc',
    reference: 'emeland://nodeId/685322bd-5056-4c3f-902a-73408dea64dc',
    displayName: 'kafka-sensor',
    description: 'Previous incarnation before the v0.4.1 rollout. Record not yet expired.',
    url: URL.kafkaSensor,
    subscriptions: [URL.policyFilter],
    nodeType: typeRef(NT.kafkaSensor, 'kafka-sensor'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.4.0' },
      { key: 'eximpl.emeland.io/cluster', value: 'ber-prod' },
    ],
  },
  {
    nodeId: '260ea99b-70f5-488f-8959-7620161499d2',
    reference: 'emeland://nodeId/260ea99b-70f5-488f-8959-7620161499d2',
    displayName: 'argocd-sensor',
    description: 'Mirrors the Argo CD Applications of ber-prod and fra-prod as instances.',
    url: URL.argocdSensor,
    subscriptions: [URL.policyFilter],
    nodeType: typeRef(NT.argocdSensor, 'argocd-sensor'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.2.3' },
      { key: 'emeland.io/owner-groups', value: 'delivery-tooling' },
    ],
  },
  {
    nodeId: '6d9b139c-bab2-4d16-b88e-1cdb29f7d3b4',
    reference: 'emeland://nodeId/6d9b139c-bab2-4d16-b88e-1cdb29f7d3b4',
    displayName: 'openapi-sensor',
    description:
      'Crawls the Kong and Public Gateway specs. Still configured for the decommissioned legacy filter as a second target.',
    url: URL.openapiSensor,
    subscriptions: [URL.annotationFilter, URL.legacyFilter],
    nodeType: typeRef(NT.openapiSensor, 'openapi-sensor'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.1.7' },
      { key: 'emeland.io/owner-groups', value: 'api-governance' },
    ],
  },

  {
    nodeId: '6f0b19c9-d804-4b95-b08d-36c6becd7060',
    reference: 'emeland://nodeId/6f0b19c9-d804-4b95-b08d-36c6becd7060',
    displayName: 'k8s-sensor',
    description: 'Watches the fra-prod cluster and pushes into the regional filter.',
    url: URL.k8sSensorFra,
    subscriptions: [URL.modelServerFra],
    nodeType: typeRef(NT.k8sSensor, 'k8s-sensor'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.6.5' },
      { key: 'eximpl.emeland.io/cluster', value: 'fra-prod' },
      { key: 'eximpl.emeland.io/standort', value: 'Frankfurt' },
      { key: 'emeland.io/owner-groups', value: 'platform-sre' },
    ],
  },
  {
    nodeId: 'f95cc529-b808-4b26-9b8a-fc447b3bd00b',
    reference: 'emeland://nodeId/f95cc529-b808-4b26-9b8a-fc447b3bd00b',
    displayName: 'emeland-model-server-fra',
    description: 'Regional model server for fra-prod, forwards into the central policy filter.',
    url: URL.modelServerFra,
    subscriptions: [URL.policyFilter],
    nodeType: typeRef(NT.modelsrv, 'modelsrv'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.12.1' },
      { key: 'eximpl.emeland.io/standort', value: 'Frankfurt' },
    ],
  },

  {
    nodeId: '8c74b125-2d44-421f-9785-d8f71cba6763',
    reference: 'emeland://nodeId/8c74b125-2d44-421f-9785-d8f71cba6763',
    displayName: 'policy-filter',
    description: 'Applies the landscape-governance Rego bundle to everything the sensors push.',
    url: URL.policyFilter,
    subscriptions: [URL.annotationFilter],
    nodeType: typeRef(NT.policyFilter, 'policy-filter'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.3.4' },
      { key: 'emeland.io/owner-groups', value: 'architecture-board' },
    ],
  },
  {
    nodeId: '9e854477-8291-4455-915b-e8f9f70e3525',
    reference: 'emeland://nodeId/9e854477-8291-4455-915b-e8f9f70e3525',
    displayName: 'annotation-filter',
    description:
      'Resolves owner groups from the identity directory before documents reach the model.',
    url: URL.annotationFilter,
    subscriptions: [URL.modelServer],
    nodeType: typeRef(NT.annotationFilter, 'annotation-filter'),
    annotations: [{ key: 'eximpl.emeland.io/version', value: 'v0.2.0' }],
  },
  {
    nodeId: 'd3e4f5a6-b7c8-4d9e-1f2a-3b4c5d6e7f8a',
    reference: 'emeland://nodeId/d3e4f5a6-b7c8-4d9e-1f2a-3b4c5d6e7f8a',
    displayName: 'emeland-model-server',
    description: 'Central landscape model server between the filter chain and the web UI server.',
    url: URL.modelServer,
    subscriptions: [URL.server],
    nodeType: typeRef(NT.modelsrv, 'modelsrv'),
    annotations: [{ key: 'eximpl.emeland.io/version', value: 'v0.12.1' }],
  },
  {
    nodeId: 'e4f5a6b7-c8d9-4e1f-2a3b-4c5d6e7f8a9b',
    reference: 'emeland://nodeId/e4f5a6b7-c8d9-4e1f-2a3b-4c5d6e7f8a9b',
    displayName: 'emeland-web-ui-server',
    description: 'Serves this UI, aggregates what the filter forwards and feeds the injectors.',
    url: URL.server,
    // the archive peer is configured as subscriber but not deployed
    subscriptions: [URL.replica, URL.backstageInjector, URL.grafanaInjector, URL.archive],
    nodeType: typeRef(NT.webUiServer, 'web-ui-server'),
    annotations: [{ key: 'eximpl.emeland.io/version', value: 'v0.5.8' }],
  },
  {
    nodeId: 'f5a6b7c8-d9e1-4f2a-3b4c-5d6e7f8a9b1c',
    reference: 'emeland://nodeId/f5a6b7c8-d9e1-4f2a-3b4c-5d6e7f8a9b1c',
    displayName: 'emeland-replica',
    description: 'Read-only replica for reporting jobs.',
    url: URL.replica,
    subscriptions: [],
    nodeType: typeRef(NT.modelsrv, 'modelsrv'),
    annotations: [{ key: 'eximpl.emeland.io/version', value: 'v0.12.1' }],
  },
  {
    nodeId: '663aea51-23a9-4778-995f-4441dc6efb26',
    reference: 'emeland://nodeId/663aea51-23a9-4778-995f-4441dc6efb26',
    displayName: 'emeland-sandbox',
    description: 'Scratch model server for the architecture board. Nothing is wired to it yet.',
    url: URL.sandbox,
    subscriptions: [],
    nodeType: typeRef(NT.modelsrv, 'modelsrv'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.13.0-beta.2' },
      { key: 'emeland.io/owner-groups', value: 'architecture-board' },
    ],
  },
  {
    nodeId: 'a6b7c8d9-e1f2-4a3b-4c5d-6e7f8a9b1c2d',
    reference: 'emeland://nodeId/a6b7c8d9-e1f2-4a3b-4c5d-6e7f8a9b1c2d',
    displayName: 'c4-doc-injector',
    description: 'In-process C4-PlantUML document Injector.',
    // runs inside emeland-server, so it advertises the same URL
    url: URL.server,
    subscriptions: [],
    nodeType: typeRef(NT.c4DocInjector, 'c4-doc-injector'),
    annotations: [],
  },
  {
    nodeId: '8f97a744-c841-40b9-b114-1da6c4b11026',
    reference: 'emeland://nodeId/8f97a744-c841-40b9-b114-1da6c4b11026',
    displayName: 'backstage-injector',
    description: 'Publishes the catalog location consumed by the developer portal.',
    url: URL.backstageInjector,
    subscriptions: [],
    nodeType: typeRef(NT.backstageInjector, 'backstage-injector'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.1.2' },
      { key: 'emeland.io/owner-groups', value: 'developer-experience' },
    ],
  },
  {
    nodeId: '31c38e38-647a-4864-b732-5b999909d8b9',
    reference: 'emeland://nodeId/31c38e38-647a-4864-b732-5b999909d8b9',
    displayName: 'grafana-injector',
    description: 'Provisions per-system dashboards into the kube-prometheus-stack Grafana.',
    url: URL.grafanaInjector,
    subscriptions: [],
    nodeType: typeRef(NT.grafanaInjector, 'grafana-injector'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.2.0' },
      { key: 'emeland.io/owner-groups', value: 'platform-sre' },
    ],
  },

  {
    nodeId: '78273146-f7f0-46b5-8141-2b4feb895a50',
    reference: 'emeland://nodeId/78273146-f7f0-46b5-8141-2b4feb895a50',
    displayName: 'service-cmd-bridge',
    description: 'Pushes CMD configuration items as Systems and Contexts through the ingest API.',
    url: URL.cmdbBridge,
    subscriptions: [URL.policyFilter],
    nodeType: typeRef(NT.externalIngest, 'external-ingest'),
    annotations: [
      { key: 'eximpl.emeland.io/owner', value: 'ServiceCMD Team' },
      { key: 'eximpl.emeland.io/betrieb', value: 'extern' },
    ],
  },

  {
    nodeId: 'b7c8d9e1-f2a3-4b4c-5d6e-7f8a9b1c2d3e',
    reference: 'emeland://nodeId/b7c8d9e1-f2a3-4b4c-5d6e-7f8a9b1c2d3e',
    displayName: 'k8s-sensor',
    description: 'Staging cluster. Registered itself without a URL, so no peer can address it.',
    url: '',
    subscriptions: [],
    nodeType: typeRef(NT.k8sSensor, 'k8s-sensor'),
    annotations: [
      { key: 'eximpl.emeland.io/version', value: 'v0.7.0-rc1' },
      { key: 'eximpl.emeland.io/cluster', value: 'ber-staging' },
    ],
  },
  {
    nodeId: 'aaaa0001-0000-4000-8000-000000000001',
    reference: 'emeland://nodeId/aaaa0001-0000-4000-8000-000000000001',
    displayName: 'orphan-git-sensor',
    description: 'References a non-existent NodeType to trigger NodeTypeMissing.',
    url: URL.legacyGitSensor,
    subscriptions: [URL.server],
    nodeType: typeRef(NT.missing, ''),
    annotations: [],
  },
] satisfies NodeViewMock[]
