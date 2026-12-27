import { request as rawRequest } from 'node:http'
import type { AddressInfo } from 'node:net'
import Anthropic from '@anthropic-ai/sdk'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LocatedAddress } from '../shared/types.ts'
import { addressProviderFromEnv, type AddressProvider } from './addresses.ts'
import { createApp, type AppOptions } from './app.ts'
import { createDrafter } from './drafter.ts'
import { loadBundledRoster } from './members.ts'

const roster = loadBundledRoster()
const closers: (() => void)[] = []
afterEach(() => {
  closers.splice(0).forEach((close) => close())
  vi.restoreAllMocks()
})

async function start(options: Partial<AppOptions> = {}) {
  const server = createApp({ addresses: null, roster: { current: () => roster }, contacts: [], drafter: null, ...options })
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

describe('draft API', () => {
  const concern = 'My mum has waited nine months for a home care package and I have cut my hours.'
  const request = { memberPhid: 'R36', concern, ask: '' }
  const drafter = async () => ({ outcome: 'draft' as const, subject: 'Home care', body: 'My mum has waited.' })

  it('drafts for a current member, telling the drafter only who they are', async () => {
    const seen = vi.fn(drafter)
    const { post } = await start({ drafter: seen })
    const response = await post('/api/draft', request)
    expect(await response.json()).toEqual({ outcome: 'draft', subject: 'Home care', body: 'My mum has waited.' })
    expect(seen).toHaveBeenCalledWith({ recipient: { chamber: 'house', division: 'Grayndler', state: 'NSW' }, concern, ask: '' })
  })

  it('passes on a block', async () => {
    const { post } = await start({ drafter: async () => ({ outcome: 'blocked' }) })
    expect(await (await post('/api/draft', request)).json()).toEqual({ outcome: 'blocked' })
  })

  it('says drafting is unavailable when it is not set up or fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await (await start()).post('/api/draft', request)).status).toBe(503)
    const broken = await start({ drafter: async () => { throw new Error('overloaded') } })
    expect((await broken.post('/api/draft', request)).status).toBe(503)
  })

  it.each([
    ['a member who does not exist', { ...request, memberPhid: 'NOPE' }, 404],
    ['no concern', { ...request, concern: '  ' }, 400],
    ['a very long concern', { ...request, concern: 'x'.repeat(6000) }, 400],
  ])('refuses %s', async (_what, body, status) => {
    const { post } = await start({ drafter })
    expect((await post('/api/draft', body)).status).toBe(status)
  })

  it('limits each visitor, then everyone for the day', async () => {
    const own = await start({ drafter, limits: { draftsPerVisitor: 1 }, behindProxy: true })
    const from = (ip: string) => own.post('/api/draft', request, { 'x-forwarded-for': `6.6.6.6, ${ip}` })
    expect((await from('1.1.1.1')).status).toBe(200)
    expect((await from('1.1.1.1')).status).toBe(429)
    expect((await from('2.2.2.2')).status).toBe(200)

    const all = await start({ drafter, limits: { draftsPerDay: 1 } })
    expect((await all.post('/api/draft', request)).status).toBe(200)
    expect((await all.post('/api/draft', request)).status).toBe(429)
  })

  it('ignores a claimed address when not behind our proxy', async () => {
    const { post } = await start({ drafter, limits: { draftsPerVisitor: 1 } })
    await post('/api/draft', request, { 'x-forwarded-for': '1.1.1.1' })
    expect((await post('/api/draft', request, { 'x-forwarded-for': '2.2.2.2' })).status).toBe(429)
  })

  it('limits address searches too, since the hosted service charges for them', async () => {
    const { post } = await start({ addresses: provider(), limits: { searchesPerVisitor: 1 } })
    expect((await post('/api/addresses/search', { query: '14 banks' })).status).toBe(200)
    expect((await post('/api/addresses/search', { query: '14 banks' })).status).toBe(429)
  })

  it('counts looking up a chosen address towards the same limit', async () => {
    const { post } = await start({ addresses: provider(), limits: { searchesPerVisitor: 1 } })
    expect((await post('/api/addresses/locate', { id: 'A1' })).status).toBe(200)
    expect((await post('/api/addresses/locate', { id: 'A1' })).status).toBe(429)
  })

  it('only takes JSON, so other sites cannot use it from a visitor\'s browser', async () => {
    const { post } = await start({ drafter })
    expect((await post('/api/draft', request, { 'content-type': 'text/plain' })).status).toBe(415)
  })
})

describe('AC6: the rules', () => {
  const personal = 'SECRET 14 BANKSIA'

  it('tells browsers and proxies to keep nothing, and sets no cookie', async () => {
    const { get, post } = await start({ addresses: provider() })
    for (const response of [await post('/api/addresses/search', { query: personal }), await get('/api/divisions'), await get('/api/nope')]) {
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(response.headers.get('set-cookie')).toBeNull()
    }
  })

  it('never logs what people type, even when things fail', async () => {
    const logged: unknown[] = []
    for (const method of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation((...args) => void logged.push(...args))
    const fail = async () => { throw new Error('Address service answered 500') }
    const { post } = await start({ addresses: { search: fail, locate: fail }, drafter: async () => { throw new Error('No draft: max_tokens') } })
    await post('/api/addresses/search', { query: personal })
    await post('/api/draft', { memberPhid: 'R36', concern: personal, ask: personal })
    await post('/api/draft', `{"concern": "${personal}`)
    expect(logged).not.toHaveLength(0)
    expect(JSON.stringify(logged)).not.toContain('SECRET')
  })

  it('logs the error code of a failed connection, which says what went wrong without personal text', async () => {
    const logged: unknown[] = []
    vi.spyOn(console, 'error').mockImplementation((...args) => void logged.push(...args))
    const refused = async () => { throw new TypeError(personal, { cause: Object.assign(new Error(personal), { code: 'ECONNREFUSED' }) }) }
    const odd = async () => { throw Object.assign(new Error(personal), { code: personal }) }
    const { post } = await start({ addresses: { search: refused, locate: odd } })
    await post('/api/addresses/search', { query: '14 banks' })
    await post('/api/addresses/locate', { id: 'A1' })
    expect(logged).toEqual([
      '/api/addresses/search: Address lookup failed: TypeError ECONNREFUSED',
      '/api/addresses/locate: Address lookup failed: Error',
    ])
  })

  it('neither logs nor sends back what a service answered when the answer is not JSON', async () => {
    const logged: unknown[] = []
    vi.spyOn(console, 'error').mockImplementation((...args) => void logged.push(...args))
    const garbled = async () => new Response(personal, { headers: { 'content-type': 'application/json' } })
    const reply = { id: 'm', type: 'message', role: 'assistant', model: 'm', content: [{ type: 'text', text: personal }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }
    const client = new Anthropic({ apiKey: 'test', baseURL: 'http://claude.test', maxRetries: 0, fetch: async () => Response.json(reply) })
    const { post } = await start({ addresses: addressProviderFromEnv({ ADDRESSR_URL: 'http://addressr.test' }, garbled), drafter: createDrafter(client) })
    const answers = [
      await post('/api/addresses/search', { query: '14 banks' }),
      await post('/api/addresses/locate', { id: 'A1' }),
      await post('/api/draft', { memberPhid: 'R36', concern: 'The bus is gone', ask: '' }),
    ]
    expect(answers.map((a) => a.status)).toEqual([503, 503, 503])
    expect(logged).toHaveLength(3)
    expect(JSON.stringify([logged, await Promise.all(answers.map((a) => a.text()))])).not.toContain('SECRET')
  })
})

describe('serving the web app', () => {
  const webRoot = new URL('./test-site/', import.meta.url)

  it('serves the page and its files with the right types', async () => {
    const { get } = await start({ webRoot })
    const page = await get('/')
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toContain('text/html')
    expect(page.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect(page.headers.get('referrer-policy')).toBe('no-referrer')
    expect(await page.text()).toContain('test site')
    expect((await get('/assets/app.js')).headers.get('content-type')).toContain('javascript')
  })

  it('answers 404 for files that are not there or are outside the folder', async () => {
    const { base, get } = await start({ webRoot })
    expect((await get('/missing.js')).status).toBe(404)
    for (const path of ['/..%2fapp.ts', '/%2e%2e/app.ts', '/assets/..%2f..%2fapp.ts', '/%00', '/%']) {
      const { request } = await import('node:http')
      const status = await new Promise((resolve, reject) => request(base + path, (r) => { r.resume(); resolve(r.statusCode) }).on('error', reject).end())
      expect(status, path).toBe(404)
    }
  })
})

describe('malformed requests', () => {
  it.each(['//', '//?', 'http://'])('answers 400 to the path %s and keeps running', async (path) => {
    const { base, get } = await start({ webRoot: new URL('./test-site/', import.meta.url) })
    const { hostname, port } = new URL(base)
    const status = await new Promise((resolve, reject) =>
      rawRequest({ hostname, port, path }, (r) => { r.resume(); resolve(r.statusCode) }).on('error', reject).setTimeout(1000, () => reject(new Error('no answer'))).end())
    expect(status).toBe(400)
    expect((await get('/')).status).toBe(200)
  })
})
