import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Representatives } from '../shared/types.ts'
import { RepresentativesStep } from './RepresentativesStep.tsx'
import { reps, senator } from './test-api.ts'

afterEach(cleanup)

function setup(over: Partial<Representatives> = {}, chosen: string[] | null = null) {
  const onNext = vi.fn()
  render(<RepresentativesStep representatives={reps(over)} chosen={chosen} onNext={onNext} onBack={vi.fn()} />)
  return { onNext, user: userEvent.setup() }
}

describe('AC3: showing the representatives', () => {
  it('shows the House member and every senator, with party and how to reach them', () => {
    const senators = Array.from({ length: 12 }, (_, i) => senator({ phid: `S${i}`, name: `Senator${i} Test` }))
    setup({ senators })
    const house = screen.getByRole('group', { name: /house of representatives/i })
    expect(within(house).getByRole('checkbox', { name: /Alex Rivera/ })).toBeVisible()
    expect(house).toHaveTextContent('Member for Bendigo')
    expect(house).toHaveTextContent('Party A')
    expect(house).toHaveTextContent('Email')
    const senate = screen.getByRole('group', { name: /senators for victoria/i })
    expect(within(senate).getAllByRole('checkbox')).toHaveLength(12)
    expect(senate).toHaveTextContent('Web form')
  })

  it('is plain about members whose contact details we do not hold', () => {
    setup()
    expect(screen.getByRole('checkbox', { name: /Tom Walsh/ }).closest('li')).toHaveTextContent('Through their Parliament page')
  })

  it('starts with only the House member ticked', () => {
    setup()
    expect(screen.getAllByRole('checkbox', { checked: true }).map((c) => c.getAttribute('value'))).toEqual(['H1'])
  })

  it('carries on with everyone ticked', async () => {
    const { onNext, user } = setup()
    await user.click(screen.getByRole('checkbox', { name: /Priya Nair/ }))
    await user.click(screen.getByRole('button', { name: /continue with 2/i }))
    expect(onNext).toHaveBeenCalledWith(['H1', 'S1'])
  })

  it('needs at least one person', async () => {
    const { onNext, user } = setup()
    await user.click(screen.getByRole('checkbox', { name: /Alex Rivera/ }))
    expect(screen.getByText(/tick at least one person/i)).toBeVisible()
    expect(screen.getByRole('button', { name: /continue/i })).toBeDisabled()
    expect(onNext).not.toHaveBeenCalled()
  })

  it('says when the seat is vacant', () => {
    setup({ houseMember: null })
    expect(screen.getByText(/bendigo is vacant/i)).toBeVisible()
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
  })

  it('shows how old the list is', () => {
    setup()
    expect(screen.getByText(/27 December 2026/)).toBeVisible()
  })

  it('remembers who was ticked on the way back', () => {
    setup({}, ['S2'])
    expect(screen.getAllByRole('checkbox', { checked: true }).map((c) => c.getAttribute('value'))).toEqual(['S2'])
  })
})
