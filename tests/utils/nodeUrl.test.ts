import { describe, it, expect } from 'vitest'
import { shortNodeUrl, splitNodeUrl } from '@/utils/nodeUrl'

describe('shortNodeUrl', () => {
  it('drops the scheme and a trailing slash', () => {
    expect(shortNodeUrl('http://emeland-filter.emeland.test:80/api')).toBe(
      'emeland-filter.emeland.test:80/api',
    )
    expect(shortNodeUrl('https://node-a:24000/api/')).toBe('node-a:24000/api')
  })

  it('leaves a url without scheme alone', () => {
    expect(shortNodeUrl('node-a:24000/api')).toBe('node-a:24000/api')
    expect(shortNodeUrl('')).toBe('')
  })
})

describe('splitNodeUrl', () => {
  it('separates scheme, host and path', () => {
    expect(splitNodeUrl('http://emeland-filter.emeland.test:80/api')).toEqual({
      scheme: 'http://',
      host: 'emeland-filter.emeland.test:80',
      path: '/api',
    })
    expect(splitNodeUrl('https://node-a:24000/api/')).toEqual({
      scheme: 'https://',
      host: 'node-a:24000',
      path: '/api',
    })
  })

  it('copes with missing scheme or path', () => {
    expect(splitNodeUrl('node-a:24000/api')).toEqual({
      scheme: '',
      host: 'node-a:24000',
      path: '/api',
    })
    expect(splitNodeUrl('https://node-a')).toEqual({ scheme: 'https://', host: 'node-a', path: '' })
    expect(splitNodeUrl('')).toEqual({ scheme: '', host: '', path: '' })
  })
})
