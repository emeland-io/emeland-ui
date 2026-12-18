/**
 * Step-into chrome shared with the graph.
 * The reachability resolver lives with the landscape step-into work.
 * - none: steppable (or no URL) — no icon
 * - probing: check in flight (spinner)
 * - denied: auth failed (lock, retry)
 * - unreachable: request failed (refresh, retry)
 */
export type NodeStepIntoAffordance = 'probing' | 'denied' | 'unreachable' | 'none'

export type NodeStepIntoChrome = {
  affordance: NodeStepIntoAffordance
}

export function nodeStepIntoTitle(affordance: NodeStepIntoAffordance): string {
  switch (affordance) {
    case 'probing':
      return 'Checking...'
    case 'denied':
      return 'Not authorized — click to retry'
    case 'unreachable':
      return 'Request failed — click to retry'
    default:
      return ''
  }
}
