import { vi } from 'vitest'
import type { Member, Representatives } from '../shared/types.ts'

type Reply = unknown | ((body: any) => unknown)

/** Stands in for the server. A number replies with that status, 'offline' fails the request. */
export function mockApi(replies: Record<string, Reply>) {
  const calls: { path: string; body: any }[] = []
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const path = String(input)
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ path, body })
    const key = Object.keys(replies).find((k) => path.startsWith(k))
    if (!key) throw new Error(`Unexpected request to ${path}`)
    const reply = typeof replies[key] === 'function' ? await (replies[key] as (b: any) => unknown)(body) : replies[key]
    if (reply === 'offline') throw new TypeError('Failed to fetch')
    return typeof reply === 'number' ? Response.json({ error: 'x' }, { status: reply }) : Response.json(reply)
  })
  return calls
}

export const member = (over: Partial<Member> = {}): Member => ({
  phid: 'H1', name: 'Alex Rivera', surname: 'Rivera', party: 'Party A', chamber: 'house', division: 'Bendigo', state: 'VIC',
  route: { kind: 'email', email: 'alex@example.gov.au', formUrl: null }, ...over,
})

export const senator = (over: Partial<Member> = {}): Member =>
  member({ phid: 'S1', name: 'Priya Nair', surname: 'Nair', chamber: 'senate', division: null, route: { kind: 'form', formUrl: 'https://example.gov.au/nair' }, ...over })

export const reps = (over: Partial<Representatives> = {}): Representatives => ({
  division: { name: 'Bendigo', state: 'VIC' }, houseMember: member(),
  senators: [senator(), senator({ phid: 'S2', name: 'Tom Walsh', surname: 'Walsh', party: 'Party B', route: { kind: 'profile', profileUrl: 'https://www.aph.gov.au/x?MPID=S2' } })],
  asOf: '2026-12-27', ...over,
})
