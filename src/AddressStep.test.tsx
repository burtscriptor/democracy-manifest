import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AddressStep } from './AddressStep.tsx'
import { mockApi, reps } from './test-api.ts'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const suggestions = { suggestions: [{ id: 'A1', label: '14 BANKSIA ST, BENDIGO VIC 3550' }, { id: 'A2', label: '14 BANKS AV, EAGLEHAWK VIC 3556' }] }
const bendigo = { name: 'Bendigo', state: 'VIC' }
const nicholls = { name: 'Nicholls', state: 'VIC' }
const divisions = { divisions: [bendigo, { name: 'Canberra', state: 'ACT' }, nicholls] }
const located = (match: unknown) => ({ label: '14 BANKSIA ST, BENDIGO VIC 3550', match })

function setup(replies: Record<string, unknown>) {
  const calls = mockApi({
    '/api/addresses/search': suggestions, '/api/addresses/locate': located({ kind: 'matched', division: bendigo }),
    '/api/divisions': divisions, '/api/representatives': reps(), ...replies,
  })
  const onFound = vi.fn()
  render(<AddressStep onFound={onFound} />)
  return { calls, onFound, user: userEvent.setup(), field: screen.queryByLabelText(/street address/i)! }
}

describe('AC1: finding the address', () => {
  it('suggests full addresses once three characters are typed', async () => {
    const { calls, user, field } = setup({})
    await user.type(field, '14')
    await new Promise((r) => setTimeout(r, 400))
    expect(calls).toHaveLength(0)
    await user.type(field, ' banks')
    expect(await screen.findByRole('button', { name: '14 Banksia St, Bendigo VIC 3550' })).toBeVisible()
    expect(calls.at(-1)).toEqual({ path: '/api/addresses/search', body: { query: '14 banks' } })
  })

  it('finds the representatives for the chosen address', async () => {
    const { calls, onFound, user, field } = setup({})
    await user.type(field, '14 banks')
    await user.click(await screen.findByRole('button', { name: /14 Banksia St/ }))
    await waitFor(() => expect(onFound).toHaveBeenCalledWith(reps(), '14 Banksia St, Bendigo VIC 3550'))
    expect(calls.map((c) => c.path)).toContain('/api/representatives?division=Bendigo')
  })

  it.each(['PO Box 412, Bendigo', 'p.o. box 12', 'GPO Box 9', 'Locked Bag 3'])('explains that %s cannot be used', async (typed) => {
    const { calls, user, field } = setup({})
    await user.type(field, typed)
    expect(await screen.findByText(/address where you live/i)).toBeVisible()
    await new Promise((r) => setTimeout(r, 400))
    expect(calls.filter((c) => /box|bag/i.test(c.body?.query ?? ''))).toHaveLength(0)
  })

  it('says so when nothing matches', async () => {
    const { user, field } = setup({ '/api/addresses/search': { suggestions: [] } })
    await user.type(field, '88 wattle grove')
    expect(await screen.findByText(/couldn.t find that address/i)).toBeVisible()
  })

  it.each([['offline'], [503], [429]])('keeps what was typed and can try again after a failure (%s)', async (failure) => {
    let failing = true
    const { user, field } = setup({ '/api/addresses/search': () => (failing ? failure : suggestions) })
    await user.type(field, '14 banks')
    expect(await screen.findByRole('alert')).toBeVisible()
    expect(field).toHaveValue('14 banks')
    failing = false
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByRole('button', { name: /14 Banksia St/ })).toBeVisible()
  })

  it('can try again when the lookup after choosing fails', async () => {
    let failing = true
    const { onFound, user, field } = setup({ '/api/representatives': () => (failing ? 'offline' : reps()) })
    await user.type(field, '14 banks')
    await user.click(await screen.findByRole('button', { name: /14 Banksia St/ }))
    expect(await screen.findByRole('alert')).toBeVisible()
    failing = false
    await user.click(screen.getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(onFound).toHaveBeenCalled())
  })
})

describe('AC2: settling the electorate', () => {
  it('asks which one when the address is near a boundary', async () => {
    const { calls, onFound, user, field } = setup({ '/api/addresses/locate': located({ kind: 'near-boundary', divisions: [bendigo, nicholls] }) })
    await user.type(field, '14 banks')
    await user.click(await screen.findByRole('button', { name: /14 Banksia St/ }))
    expect(await screen.findByText(/near a boundary/i)).toBeVisible()
    expect(screen.getByRole('link', { name: /AEC/ })).toHaveAttribute('href', expect.stringContaining('aec.gov.au'))
    await user.click(screen.getByRole('button', { name: 'Nicholls' }))
    await waitFor(() => expect(onFound).toHaveBeenCalled())
    expect(calls.at(-1)!.path).toBe('/api/representatives?division=Nicholls')
  })

  it('asks the person to pick when the address cannot be placed exactly', async () => {
    const { user, field } = setup({ '/api/addresses/locate': located({ kind: 'unknown' }) })
    await user.type(field, '14 banks')
    await user.click(await screen.findByRole('button', { name: /14 Banksia St/ }))
    expect(await screen.findByText(/couldn.t place that address/i)).toBeVisible()
    expect(await screen.findByLabelText(/state or territory/i)).toBeVisible()
  })

  it('lets anyone pick their electorate from a list instead', async () => {
    const { calls, onFound, user } = setup({})
    await user.click(screen.getByRole('button', { name: /pick my electorate/i }))
    await user.selectOptions(await screen.findByLabelText(/state or territory/i), 'VIC')
    const electorate = screen.getByLabelText(/^electorate/i)
    expect([...electorate.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Choose one', 'Bendigo', 'Nicholls'])
    await user.selectOptions(electorate, 'Nicholls')
    await user.click(screen.getByRole('button', { name: /find my representatives/i }))
    await waitFor(() => expect(onFound).toHaveBeenCalledWith(reps(), ''))
    expect(calls.at(-1)!.path).toBe('/api/representatives?division=Nicholls')
  })
})

describe('moving between views', () => {
  it('puts focus on the new heading each time, so screen reader users know it changed', async () => {
    const { user, field } = setup({ '/api/addresses/locate': located({ kind: 'near-boundary', divisions: [bendigo, nicholls] }) })
    const heading = (name: RegExp) => screen.findByRole('heading', { name })
    await user.click(screen.getByRole('button', { name: /from a list instead/i }))
    expect(await heading(/pick your electorate/i)).toHaveFocus()
    await user.click(screen.getByRole('button', { name: /search by address/i }))
    expect(await heading(/where do you live/i)).toHaveFocus()
    expect(field).not.toBeInTheDocument()
    await user.type(screen.getByLabelText(/street address/i), '14 banks')
    await user.click(await screen.findByRole('button', { name: /14 Banksia St/ }))
    expect(await heading(/which electorate/i)).toHaveFocus()
  })

  it('leaves an error behind when the view changes', async () => {
    const { user, field } = setup({ '/api/addresses/locate': 503 })
    await user.type(field, '14 banks')
    await user.click(await screen.findByRole('button', { name: /14 Banksia St/ }))
    expect(await screen.findByRole('alert')).toBeVisible()
    await user.click(screen.getByRole('button', { name: /from a list instead/i }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('ignores an answer that arrives after the person has moved on', async () => {
    let answer: (reply: unknown) => void
    const { onFound, user, field } = setup({ '/api/addresses/locate': () => new Promise((resolve) => (answer = resolve)) })
    await user.type(field, '14 banks')
    await user.click(await screen.findByRole('button', { name: /14 Banksia St/ }))
    await user.click(screen.getByRole('button', { name: /from a list instead/i }))
    await screen.findByLabelText(/state or territory/i)
    expect(screen.queryByText(/finding your representatives/i)).toBeNull()
    answer!(located({ kind: 'matched', division: bendigo }))
    await new Promise((r) => setTimeout(r, 50))
    expect(onFound).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: /pick your electorate/i })).toBeVisible()
  })

  it('keeps focus on the page when trying again', async () => {
    const { user, field } = setup({ '/api/addresses/search': 503 })
    await user.type(field, '14 banks')
    await user.click(await screen.findByRole('button', { name: /try again/i }))
    expect(document.body).not.toHaveFocus()
  })
})
