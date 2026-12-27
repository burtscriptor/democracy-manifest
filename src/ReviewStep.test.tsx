import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Draft } from './message.ts'
import { ReviewStep } from './ReviewStep.tsx'
import { member, mockApi, senator } from './test-api.ts'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const concern = { text: 'The weekend bus is gone.', ask: 'Bring it back', name: 'Morgan Taylor', address: '14 Banksia St' }
const written = { outcome: 'draft', subject: 'Weekend bus', body: 'There has been no bus since March.' }

function setup(reply: unknown, initial: Record<string, Draft> = {}) {
  const calls = mockApi({ '/api/draft': reply })
  const onNext = vi.fn()
  const onBack = vi.fn()
  function Host() {
    const [drafts, setDrafts] = useState(initial)
    return (
      <ReviewStep recipients={[member(), senator()]} concern={concern} drafts={drafts} onNext={onNext} onBack={onBack}
        onDraft={(phid, draft) => setDrafts((all) => ({ ...all, [phid]: draft }))} />
    )
  }
  render(<Host />)
  return { calls, onNext, onBack, user: userEvent.setup(), next: () => screen.getByRole('button', { name: /looks good/i }) }
}

describe('AC4: reviewing the drafts', () => {
  it('drafts one message for each person, without sending the name or address', async () => {
    const { calls } = setup(written)
    expect(await screen.findByLabelText(/message to Alex Rivera/i)).toHaveValue(
      'Dear Alex Rivera,\n\nThere has been no bus since March.\n\nYours sincerely,\nMorgan Taylor\n14 Banksia St',
    )
    expect((await screen.findByLabelText(/message to Senator Priya Nair/i) as HTMLTextAreaElement).value).toMatch(/^Dear Senator Nair,/)
    expect(calls.map((c) => c.body)).toEqual([
      { memberPhid: 'H1', concern: concern.text, ask: concern.ask },
      { memberPhid: 'S1', concern: concern.text, ask: concern.ask },
    ])
  })

  it('nudges the person to add their own touch', async () => {
    setup(written)
    expect(await screen.findByText(/add a detail only you would know/i)).toBeVisible()
  })

  it('lets every draft be edited, and needs a subject and message', async () => {
    const { onNext, user, next } = setup(written)
    const [subject] = await screen.findAllByLabelText(/^subject/i)
    await waitFor(() => expect(next()).toBeEnabled())
    await user.clear(subject!)
    expect(next()).toBeDisabled()
    await user.type(subject!, 'My weekend bus')
    expect(subject).toHaveValue('My weekend bus')
    await user.click(next())
    expect(onNext).toHaveBeenCalled()
  })

  it('refuses threats, with no way around but editing', async () => {
    const { onBack, user } = setup({ outcome: 'blocked' })
    expect(await screen.findByText(/can.t draft this one/i)).toBeVisible()
    expect(screen.queryByRole('button', { name: /my own words|looks good/i })).toBeNull()
    await user.click(screen.getByRole('button', { name: /edit my message/i }))
    expect(onBack).toHaveBeenCalled()
  })

  it('moves focus to the explanation when a message is blocked', async () => {
    let answer: (reply: unknown) => void
    const { user } = setup(() => new Promise((resolve) => (answer = resolve)))
    await user.tab()
    expect(screen.getByRole('button', { name: /^back$/i })).toHaveFocus()
    answer!({ outcome: 'blocked' })
    expect(await screen.findByRole('heading', { name: /can.t draft this one/i })).toHaveFocus()
  })

  it.each([[/try again/i], [/use my own words/i]])('moves focus to the person\'s name when %s goes away', async (name) => {
    const { user } = setup(503)
    await user.click((await screen.findAllByRole('button', { name }))[0]!)
    expect(screen.getByRole('heading', { name: /^Alex Rivera MP$/ })).toHaveFocus()
  })

  it.each([['offline'], [503], [429]])('offers a retry or the person\'s own words when drafting fails (%s)', async (failure) => {
    let failing = true
    const { user, next } = setup(() => (failing ? failure : written))
    await user.click((await screen.findAllByRole('button', { name: /use my own words/i }))[0]!)
    expect(screen.getByLabelText(/message to Alex Rivera/i)).toHaveValue(
      'Dear Alex Rivera,\n\nThe weekend bus is gone.\n\nBring it back\n\nYours sincerely,\nMorgan Taylor\n14 Banksia St',
    )
    failing = false
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByLabelText(/message to Senator Priya Nair/i)).toBeVisible()
    expect(next()).toBeInTheDocument()
  })

  it('does not redo drafts that are already written', async () => {
    const { calls } = setup(written, { H1: { subject: 'Mine', text: 'My edited words' } })
    expect(await screen.findByLabelText(/message to Senator Priya Nair/i)).toBeVisible()
    expect(screen.getByLabelText(/message to Alex Rivera/i)).toHaveValue('My edited words')
    expect(calls).toHaveLength(1)
  })
})
