import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it } from 'vitest'
import { createDrafter, type DraftInput } from './drafter.ts'

const input: DraftInput = {
  recipient: { chamber: 'house', division: 'Bendigo', state: 'VIC' },
  concern: 'My mum has waited nine months for a home care package and I have cut my work hours to look after her.',
  ask: 'Clear the waiting list',
}

/** The real SDK talking to a stand-in for the API, so the request on the wire is what's checked. */
function api(reply: { text?: string; stop_reason?: string; status?: number }) {
  const requests: any[] = []
  const client = new Anthropic({
    apiKey: 'test', baseURL: 'http://claude.test', maxRetries: 0,
    fetch: (async (_url: unknown, init: RequestInit) => {
      requests.push(JSON.parse(String(init.body)))
      if (reply.status) return Response.json({ type: 'error', error: { type: 'overloaded_error', message: 'busy' } }, { status: reply.status })
      return Response.json({
        id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
        content: [{ type: 'thinking', thinking: '', signature: 'x' }, ...(reply.text === undefined ? [] : [{ type: 'text', text: reply.text }])],
        stop_reason: reply.stop_reason ?? 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
      })
    }) as unknown as typeof fetch,
  })
  return { client, requests }
}

const drafted = JSON.stringify({ outcome: 'draft', subject: 'Nine months waiting for home care', body: 'My mum has waited nine months.' })

describe('createDrafter', () => {
  it('returns the subject and body', async () => {
    const { client } = api({ text: drafted })
    expect(await createDrafter(client)(input)).toEqual({
      outcome: 'draft', subject: 'Nine months waiting for home care', body: 'My mum has waited nine months.',
    })
  })

  it("sends the person's words and who they're for, and asks for a personal, polite email", async () => {
    const { client, requests } = api({ text: drafted })
    await createDrafter(client)(input)
    const [request] = requests
    expect(request.model).toBe('claude-haiku-5-5')
    const said = JSON.stringify(request.messages)
    expect(said).toContain(input.concern)
    expect(said).toContain(input.ask)
    expect(said).toContain('member of the House of Representatives for Bendigo')
    expect(request.system).toMatch(/polite/i)
    expect(request.system).toMatch(/never add|don't add/i)
  })

  it('describes a senator by their state', async () => {
    const { client, requests } = api({ text: drafted })
    await createDrafter(client)({ ...input, recipient: { chamber: 'senate', division: null, state: 'TAS' } })
    expect(JSON.stringify(requests[0].messages)).toContain('senator for Tasmania')
  })

  it('uses the model it is given', async () => {
    const { client, requests } = api({ text: drafted })
    await createDrafter(client, 'claude-opus-5-6')(input)
    expect(requests[0].model).toBe('claude-opus-5-6')
  })

  it('passes on a block for threats or abuse', async () => {
    const { client } = api({ text: JSON.stringify({ outcome: 'blocked', subject: '', body: '' }) })
    expect(await createDrafter(client)(input)).toEqual({ outcome: 'blocked' })
  })

  it('treats a refusal by the model as a block', async () => {
    const { client } = api({ stop_reason: 'refusal' })
    expect(await createDrafter(client)(input)).toEqual({ outcome: 'blocked' })
  })

  it.each([
    ['the draft is cut off', { text: '{"outcome":"draft","subject":"Nine', stop_reason: 'max_tokens' }],
    ['the draft is empty', { text: JSON.stringify({ outcome: 'draft', subject: 'Hi', body: ' ' }) }],
    ['there is no text', {}],
    ['the service is overloaded', { status: 529 }],
  ])('fails when %s', async (_why, reply) => {
    const { client } = api(reply)
    await expect(createDrafter(client)(input)).rejects.toThrow()
  })
})
