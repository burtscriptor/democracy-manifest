import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LocatedAddress } from '../shared/types.ts'
import type { AddressProvider } from './addresses.ts'
import { createApp, type AppOptions } from './app.ts'
import { loadBundledRoster } from './members.ts'

const roster = loadBundledRoster()
const closers: (() => void)[] = []
afterEach(() => {
  closers.splice(0).forEach((close) => close())
  vi.restoreAllMocks()
})

async function start(options: Partial<AppOptions> = {}) {
  const server = createApp({ addresses: null, roster: { current: () => roster }, contacts: [], ...options })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  closers.push(() => server.close())
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    base,
    get: (path: string) => fetch(base + path),
    post: (path: string, body: unknown, headers: Record<string, string> = {}) =>
      fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }),
  }
}

const provider = (located: Partial<LocatedAddress> | null = {}): AddressProvider => ({
  search: async (query) => [{ id: 'A1', label: `${query} STREET` }],
  locate: async () => located && { label: '1 TEST ST', latitude: -35.3082, longitude: 149.1244, precision: 'exact', ...located },
})

describe('address API', () => {
  it('suggests addresses', async () => {
    const { post } = await start({ addresses: provider() })
    const response = await post('/api/addresses/search', { query: '14 banks' })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ suggestions: [{ id: 'A1', label: '14 banks STREET' }] })
  })

  it('resolves an address to its division', async () => {
    const { post } = await start({ addresses: provider() })
    expect(await (await post('/api/addresses/locate', { id: 'A1' })).json()).toEqual({
      label: '1 TEST ST', match: { kind: 'matched', division: { name: 'Canberra', state: 'ACT' } },
    })
  })

  it('does not guess a division for an approximate or unknown address', async () => {
    const approximate = await start({ addresses: provider({ precision: 'approximate' }) })
    expect(await (await approximate.post('/api/addresses/locate', { id: 'A1' })).json()).toMatchObject({ match: { kind: 'unknown' } })
    const missing = await start({ addresses: provider(null) })
    expect(await (await missing.post('/api/addresses/locate', { id: 'A1' })).json()).toMatchObject({ match: { kind: 'unknown' } })
  })

  it('says the lookup is unavailable when it is not set up or fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const none = await start()
    expect((await none.post('/api/addresses/search', { query: '14 banks' })).status).toBe(503)
    const broken = await start({ addresses: { search: async () => { throw new Error('down') }, locate: async () => { throw new Error('down') } } })
    expect((await broken.post('/api/addresses/search', { query: '14 banks' })).status).toBe(503)
    expect((await broken.post('/api/addresses/locate', { id: 'A1' })).status).toBe(503)
  })

  it.each([
    ['too short', { query: '14' }],
    ['too long', { query: 'x'.repeat(300) }],
    ['missing', {}],
    ['not JSON', '{'],
  ])('rejects a query that is %s', async (_why, body) => {
    const { post } = await start({ addresses: provider() })
    expect((await post('/api/addresses/search', body)).status).toBe(400)
  })

  it('rejects an oversized body', async () => {
    const { post } = await start({ addresses: provider() })
    expect((await post('/api/addresses/search', { query: 'x'.repeat(100_000) })).status).toBe(413)
  })
})

describe('members API', () => {
  it('lists the divisions to pick from', async () => {
    const { get } = await start()
    expect((await (await get('/api/divisions')).json()).divisions).toHaveLength(150)
  })

  it('gives the representatives for a division', async () => {
    const { get } = await start()
    const reps = await (await get('/api/representatives?division=Eden-Monaro')).json()
    expect(reps.houseMember.name).toBe('Kristy McBain')
    expect(reps.senators).toHaveLength(12)
  })

  it('answers 404 for an unknown division or path', async () => {
    const { get } = await start()
    expect((await get('/api/representatives?division=Atlantis')).status).toBe(404)
    expect((await get('/api/nope')).status).toBe(404)
  })
})
