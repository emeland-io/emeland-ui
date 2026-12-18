/**
 * Base API URL of a node without the scheme and a trailing slash, for lists
 * and graph cards where the host is what tells two nodes apart
 */
export function shortNodeUrl(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/\/$/, '')
}

export interface NodeUrlParts {
  /** scheme with the separator, e.g. "http://"; empty when the url has none */
  scheme: string
  /** host and port, what tells two nodes apart */
  host: string
  /** everything after the host, e.g. "/api"; empty when there is none */
  path: string
}

/** Splits a node base url so the host can be emphasised and the rest muted */
export function splitNodeUrl(url: string): NodeUrlParts {
  const m = /^([a-z][a-z0-9+.-]*:\/\/)?([^/]*)(.*)$/i.exec(url)
  if (!m) return { scheme: '', host: url, path: '' }
  return { scheme: m[1] ?? '', host: m[2] ?? '', path: (m[3] ?? '').replace(/\/$/, '') }
}
