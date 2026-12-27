import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Member } from '../shared/types.ts'
import { mailtoLink } from './message.ts'
import { SendStep } from './SendStep.tsx'
import { member, reps, senator } from './test-api.ts'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const draft = { subject: 'Weekend bus', text: 'Dear Senator Nair,\n\nThe bus is gone.' }
const [formSenator, profileSenator] = reps().senators as [Member, Member]

function setup(members: Member[]) {
  const user = userEvent.setup()
  const onRestart = vi.fn()
  function Host() {
    const [sent, setSent] = useState<string[]>([])
    return (
      <SendStep messages={members.map((m) => ({ member: m, draft }))} sent={sent} onSent={(phid) => setSent((all) => [...all, phid])}
        onBack={vi.fn()} onRestart={onRestart} />
    )
  }
  render(<Host />)
  return { user, onRestart, row: (name: RegExp) => within(screen.getByRole('article', { name })) }
}

describe('AC5: sending', () => {
  it("opens the person's own email app with everything filled in", () => {
    const { row } = setup([member()])
    expect(row(/Alex Rivera/).getByRole('link', { name: /open in my email app/i })).toHaveAttribute('href', mailtoLink('alex@example.gov.au', draft))
  })

  it('offers each part to copy when no email app opens', async () => {
    const { user, row } = setup([member()])
    await user.click(row(/Alex Rivera/).getByText(/email app didn.t open/i))
    await user.click(row(/Alex Rivera/).getByRole('button', { name: /copy address/i }))
    expect(await navigator.clipboard.readText()).toBe('alex@example.gov.au')
    await user.click(row(/Alex Rivera/).getByRole('button', { name: /copy subject/i }))
    expect(await navigator.clipboard.readText()).toBe('Weekend bus')
    await user.click(row(/Alex Rivera/).getByRole('button', { name: /copy message/i }))
    expect(await navigator.clipboard.readText()).toBe(draft.text)
  })

  it('copies the message, then opens the contact form of a form-only member', async () => {
    const { user, row } = setup([formSenator])
    const nair = row(/Priya Nair/)
    expect(nair.queryByRole('link')).toBeNull()
    await user.click(nair.getByRole('button', { name: /copy message/i }))
    expect(await navigator.clipboard.readText()).toBe(draft.text)
    const link = await nair.findByRole('link', { name: /open contact form/i })
    expect(link).toHaveAttribute('href', 'https://example.gov.au/nair')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noreferrer'))
    expect(nair.getByText(/paste/i)).toBeVisible()
    expect(nair.getByText(/subject.*weekend bus/i)).toBeVisible()
  })

  it("does the same with the Parliament page when we hold no contact details", async () => {
    const { user, row } = setup([profileSenator])
    await user.click(row(/Tom Walsh/).getByRole('button', { name: /copy message/i }))
    expect(await row(/Tom Walsh/).findByRole('link', { name: /open their parliament page/i })).toHaveAttribute('href', 'https://www.aph.gov.au/x?MPID=S2')
    expect(row(/Tom Walsh/).getByText(/don.t have .* contact details/i)).toBeVisible()
  })

  it('shows the text to copy by hand when copying is blocked', async () => {
    const { user, row } = setup([senator()])
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    await user.click(row(/Priya Nair/).getByRole('button', { name: /copy message/i }))
    expect(await row(/Priya Nair/).findByRole('textbox', { name: /message to copy/i })).toHaveValue(draft.text)
    expect(row(/Priya Nair/).getByRole('link', { name: /open contact form/i })).toBeVisible()
  })

  it('keeps count of what the person says they sent', async () => {
    const { user, onRestart, row } = setup([member(), senator()])
    expect(screen.getByText(/0 of 2 sent/i)).toBeVisible()
    await user.click(row(/Alex Rivera/).getByRole('button', { name: /i've sent it/i }))
    expect(screen.getByText(/1 of 2 sent/i)).toBeVisible()
    expect(screen.getByRole('heading', { name: /^Alex Rivera MP$/ })).toHaveFocus()
    await user.click(row(/Priya Nair/).getByRole('button', { name: /i've sent it/i }))
    expect(screen.getByText(/all 2 sent/i)).toBeVisible()
    await user.click(screen.getByRole('button', { name: /start again/i }))
    expect(onRestart).toHaveBeenCalled()
  })
})
