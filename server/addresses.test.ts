import { describe, expect, it } from 'vitest'
import { addressProviderFromEnv } from './addresses.ts'

function recorder(body: unknown, status = 200) {
  const calls: { url: URL; headers: Headers }[] = []
  const fetcher = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: new URL(url), headers: new Headers(init?.headers) })
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
  return { calls, fetcher }
}

describe('addressProviderFromEnv', () => {
  it('has no provider until one is set up', () => {
    expect(addressProviderFromEnv({})).toBeNull()
    expect(addressProviderFromEnv({ ADDRESSR_URL: '', GEOSCAPE_API_KEY: '' })).toBeNull()
  })

  it('prefers our own Addressr server when both are set', async () => {
    const { calls, fetcher } = recorder([])
    await addressProviderFromEnv({ ADDRESSR_URL: 'http://localhost:8080', GEOSCAPE_API_KEY: 'k' }, fetcher)!.search('1 george')
    expect(calls[0]!.url.host).toBe('localhost:8080')
  })
})

describe('Addressr', () => {
  const provider = (fetcher: typeof fetch) => addressProviderFromEnv({ ADDRESSR_URL: 'http://localhost:8080/' }, fetcher)!
  const detail = (geocodes: unknown[]) => ({
    pid: 'GANSW1', sla: '1 GEORGE ST, SYDNEY NSW 2000', geocoding: { level: { code: '7', name: 'LOCALITY,STREET, ADDRESS' }, geocodes },
  })

  it('searches and lists full addresses', async () => {
    const { calls, fetcher } = recorder([
      { sla: 'UNIT 1, 109 KIRRIBILLI AV, KIRRIBILLI NSW 2061', ssla: '1/109 KIRRIBILLI AV, KIRRIBILLI NSW 2061', score: 1, pid: 'GANSW717102496' },
      { sla: '300 BARANGAROO AV, BARANGAROO NSW 2000', score: 0.9, pid: 'GANSW719386656' },
    ])
    const found = await provider(fetcher).search('109 kirribilli & co')
    expect(calls[0]!.url.pathname).toBe('/addresses')
    expect(calls[0]!.url.searchParams.get('q')).toBe('109 kirribilli & co')
    expect(found).toEqual([
      { id: 'GANSW717102496', label: '1/109 KIRRIBILLI AV, KIRRIBILLI NSW 2061' },
      { id: 'GANSW719386656', label: '300 BARANGAROO AV, BARANGAROO NSW 2000' },
    ])
  })

  it('locates an address at its default point', async () => {
    const { calls, fetcher } = recorder(detail([
      { default: false, type: { code: 'FCS', name: 'FRONTAGE CENTRE SETBACK' }, reliability: { code: '2' }, latitude: -33.1, longitude: 151.1 },
      { default: true, type: { code: 'PC', name: 'PROPERTY CENTROID' }, reliability: { code: '2' }, latitude: -33.86, longitude: 151.2 },
    ]))
    expect(await provider(fetcher).locate('GANSW1')).toEqual({
      label: '1 GEORGE ST, SYDNEY NSW 2000', latitude: -33.86, longitude: 151.2, precision: 'exact',
    })
    expect(calls[0]!.url.pathname).toBe('/addresses/GANSW1')
  })

  it.each([
    ['its type is a street', { type: { name: 'STREET LOCALITY' } }],
    ['its type is a locality', { type: { name: 'LOCALITY' } }],
    ['its reliability is street level or worse', { type: { name: 'PROPERTY CENTROID' }, reliability: { code: '4' } }],
    ['nothing says what the point is', {}],
  ])('calls the point approximate when %s', async (_why, extra) => {
    const { fetcher } = recorder(detail([{ default: true, latitude: -33.86, longitude: 151.2, ...extra }]))
    expect(await provider(fetcher).locate('GANSW1')).toMatchObject({ precision: 'approximate' })
  })

  it('has no location when the server was loaded without geocodes, or the id is gone', async () => {
    expect(await provider(recorder({ pid: 'GANSW1', sla: 'X' }).fetcher).locate('GANSW1')).toBeNull()
    expect(await provider(recorder({}, 404).fetcher).locate('GANSW1')).toBeNull()
  })

  it('fails loudly when the server does', async () => {
    await expect(provider(recorder({}, 503).fetcher).search('1 george')).rejects.toThrow(/503/)
  })

  it('will not let an id reach another path', async () => {
    const { calls, fetcher } = recorder({})
    expect(await provider(fetcher).locate('../admin?x=1')).toBeNull()
    expect(calls).toHaveLength(0)
  })
})

describe('Geoscape', () => {
  const provider = (fetcher: typeof fetch) => addressProviderFromEnv({ GEOSCAPE_API_KEY: 'secret' }, fetcher)!

  it('searches with the key in a header', async () => {
    const { calls, fetcher } = recorder({ suggest: [{ address: '116 WARREN AV, NORTH NOWRA NSW 2541', id: 'GANSW705536561', rank: 0 }] })
    expect(await provider(fetcher).search('116 warren')).toEqual([{ id: 'GANSW705536561', label: '116 WARREN AV, NORTH NOWRA NSW 2541' }])
    expect(calls[0]!.url.origin + calls[0]!.url.pathname).toBe('https://api.psma.com.au/v1/predictive/address')
    expect(calls[0]!.url.searchParams.get('query')).toBe('116 warren')
    expect(calls[0]!.headers.get('authorization')).toBe('secret')
  })

  it('treats a no-suggestions message as an empty list', async () => {
    expect(await provider(recorder({ message: 'There are no suggestions', suggest: [] }).fetcher).search('zzz')).toEqual([])
  })

  it('locates an address, reading longitude first', async () => {
    const { fetcher } = recorder({
      address: {
        geometry: { type: 'Point', coordinates: [150.585755302, -34.855215502] },
        properties: { formatted_address: '116 WARREN AVENUE, NORTH NOWRA NSW 2541', geo_feature: 'PROPERTY CENTROID' },
      },
    })
    expect(await provider(fetcher).locate('GANSW705536561')).toEqual({
      label: '116 WARREN AVENUE, NORTH NOWRA NSW 2541', latitude: -34.855215502, longitude: 150.585755302, precision: 'exact',
    })
  })

  it('has no location when the point is missing', async () => {
    const { fetcher } = recorder({ address: { geometry: null, properties: { formatted_address: 'X' } } })
    expect(await provider(fetcher).locate('GANSW1')).toBeNull()
  })
})
