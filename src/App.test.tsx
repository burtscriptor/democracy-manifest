import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App.tsx'
import { mockApi, reps } from './test-api.ts'

const CONCERN = 'The bus from our estate stopped running on weekends in March and I cannot get to my Saturday shifts without paying for a taxi.'
const ADDRESS = '14 Banksia St, Bendigo VIC 3550'

let calls: ReturnType<typeof mockApi>
beforeEach(() => {
  let count = 0
  calls = mockApi({
    '/api/addresses/search': { suggestions: [{ id: 'A1', label: '14 BANKSIA ST, BENDIGO VIC 3550' }] },
    '/api/addresses/locate': { label: 'x', match: { kind: 'matched', division: { name: 'Bendigo', state: 'VIC' } } },
    '/api/representatives': reps(),
    '/api/draft': () => ({ outcome: 'draft', subject: `Weekend bus ${++count}`, body: 'There has been no bus since March.' }),
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function toConcern(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /get started/i }))
  await user.type(screen.getByLabelText(/street address/i), '14 banks')
  await user.click(await screen.findByRole('button', { name: ADDRESS }))
  await user.click(await screen.findByRole('button', { name: /continue with 1/i }))
}
async function toSend(user: ReturnType<typeof userEvent.setup>) {
  await toConcern(user)
  await user.type(screen.getByLabelText(/what's on your mind/i), CONCERN)
  await user.type(screen.getByLabelText(/your name/i), 'Morgan Taylor')
  await user.click(screen.getByRole('button', { name: /draft my message/i }))
  await waitFor(() => expect(screen.getByRole('button', { name: /looks good/i })).toBeEnabled())
  await user.click(screen.getByRole('button', { name: /looks good/i }))
}

describe('AC8: the whole flow', () => {
  it('goes from an address to a filled-in email', async () => {
    const user = userEvent.setup()
    render(<App />)
    await toSend(user)
    const href = decodeURIComponent(screen.getByRole('link', { name: /open in my email app/i }).getAttribute('href')!)
    expect(href).toContain('mailto:alex@example.gov.au?subject=Weekend bus 1')
    expect(href).toContain(`Morgan Taylor\r\n${ADDRESS}`)
  })

  it('keeps the drafts when going back without changing anything, and redoes them when the concern changes', async () => {
    const user = userEvent.setup()
    render(<App />)
    await toSend(user)
    const drafts = () => calls.filter((c) => c.path === '/api/draft').length
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.type(screen.getByLabelText(/^subject/i), ' edited')
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.click(screen.getByRole('button', { name: /draft my message/i }))
    expect(screen.getByLabelText(/^subject/i)).toHaveValue('Weekend bus 1 edited')
    expect(drafts()).toBe(1)
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.type(screen.getByLabelText(/what's on your mind/i), ' Please help.')
    await user.click(screen.getByRole('button', { name: /draft my message/i }))
    expect(await screen.findByLabelText(/^subject/i)).toHaveValue('Weekend bus 2')
    expect(drafts()).toBe(2)
  })

  it('keeps edited drafts when only the name or address changes, and signs them with the new one', async () => {
    const user = userEvent.setup()
    render(<App />)
    await toSend(user)
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.type(screen.getByLabelText(/^subject/i), ' edited')
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.type(screen.getByLabelText(/your name/i), '-Lee')
    await user.click(screen.getByRole('checkbox', { name: /include my address/i }))
    await user.click(screen.getByRole('button', { name: /draft my message/i }))
    expect(await screen.findByLabelText(/^subject/i)).toHaveValue('Weekend bus 1 edited')
    expect(screen.getByLabelText<HTMLTextAreaElement>(/message to/i).value).toMatch(/Yours sincerely,\nMorgan Taylor-Lee$/)
    expect(calls.filter((c) => c.path === '/api/draft')).toHaveLength(1)
  })

  it.each([
    ['a PS after it', '\nPS thanks', /Yours sincerely,\nMorgan Taylor\nPS thanks$/],
    ['a blank line after it', '\n', /Yours sincerely,\nMorgan Taylor\n$/],
  ])('takes a withdrawn address out of a message with %s', async (_what, added, expected) => {
    const user = userEvent.setup()
    render(<App />)
    await toSend(user)
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.type(screen.getByLabelText(/message to/i), added)
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.click(screen.getByRole('checkbox', { name: /include my address/i }))
    await user.click(screen.getByRole('button', { name: /draft my message/i }))
    expect((await screen.findByLabelText<HTMLTextAreaElement>(/message to/i)).value).toMatch(expected)
    expect(screen.queryByText(/check the sign-off/i)).toBeNull()
  })

  it('keeps a sign-off the person rewrote, but warns that it may be out of date', async () => {
    const user = userEvent.setup()
    render(<App />)
    await toSend(user)
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    const rewritten = `Dear Alex,\n\nThe bus is gone.\n\nCheers,\nMorgan\n${ADDRESS}`
    await user.clear(screen.getByLabelText(/message to/i))
    await user.type(screen.getByLabelText(/message to/i), rewritten)
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.click(screen.getByRole('button', { name: /draft my message/i }))
    expect(screen.queryByText(/check the sign-off/i)).toBeNull()
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.click(screen.getByRole('checkbox', { name: /include my address/i }))
    await user.click(screen.getByRole('button', { name: /draft my message/i }))
    expect(await screen.findByLabelText(/message to/i)).toHaveValue(rewritten)
    expect(screen.getByText(/check the sign-off/i)).toBeVisible()
  })

  it('offers the address again after it was left out', async () => {
    const user = userEvent.setup()
    render(<App />)
    await toConcern(user)
    await user.click(screen.getByRole('checkbox', { name: /include my address/i }))
    await user.click(screen.getByRole('button', { name: /^back$/i }))
    await user.click(await screen.findByRole('button', { name: /continue with 1/i }))
    const include = screen.getByRole('checkbox', { name: /include my address/i })
    expect(include).not.toBeChecked()
    await user.click(include)
    expect(screen.getByLabelText(/address to include/i)).toHaveValue(ADDRESS)
  })

  it('clears everything on starting again', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    render(<App />)
    await toSend(user)
    await user.click(screen.getByRole('button', { name: /start again/i }))
    await user.click(screen.getByRole('button', { name: /get started/i }))
    expect(screen.getByLabelText(/street address/i)).toHaveValue('')
  })
})

describe('AC6: the rules', () => {
  it('needs no account and says what happens to the address', () => {
    render(<App />)
    expect(screen.getByText(/no account/i)).toBeVisible()
    expect(screen.getByText(/address is used to find your representatives, then discarded/i)).toBeVisible()
    expect(screen.queryByLabelText(/password|email/i)).toBeNull()
  })

  it('keeps nothing in the browser, and sends the name and address nowhere', async () => {
    const user = userEvent.setup()
    render(<App />)
    await toSend(user)
    expect(localStorage).toHaveLength(0)
    expect(sessionStorage).toHaveLength(0)
    expect(document.cookie).toBe('')
    const sent = JSON.stringify(calls)
    expect(sent).not.toContain('Morgan')
    expect(sent).not.toContain('Banksia')
    // The part-typed address goes only to the address search, and never in a URL.
    expect(calls.filter((c) => JSON.stringify(c).includes('14 banks')).every((c) => c.path === '/api/addresses/search')).toBe(true)
  })

  it('always shows the credits', () => {
    render(<App />)
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Australian Electoral Commission')
  })
})
