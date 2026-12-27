import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConcernStep } from './ConcernStep.tsx'

afterEach(cleanup)

const LONG = 'The bus from our estate stopped running on weekends in March and I cannot get to my Saturday shifts without paying for a taxi.'

function setup(address = '14 Banksia St, Bendigo VIC 3550') {
  const onNext = vi.fn()
  render(<ConcernStep initial={{ text: '', ask: '', name: '', address }} onNext={onNext} onBack={vi.fn()} />)
  return { onNext, user: userEvent.setup(), draft: () => screen.getByRole('button', { name: /draft my message/i }) }
}

describe('AC4: saying what the concern is', () => {
  it('passes on what the person wrote', async () => {
    const { onNext, user, draft } = setup()
    await user.type(screen.getByLabelText(/what's on your mind/i), LONG)
    await user.type(screen.getByLabelText(/what would you like them to do/i), 'Bring back the bus')
    await user.type(screen.getByLabelText(/your name/i), 'Morgan Taylor')
    await user.click(draft())
    expect(onNext).toHaveBeenCalledWith({ text: LONG, ask: 'Bring back the bus', name: 'Morgan Taylor', address: '14 Banksia St, Bendigo VIC 3550' })
  })

  it('asks for specifics when there is too little to make it personal', async () => {
    const { onNext, user, draft } = setup()
    await user.type(screen.getByLabelText(/what's on your mind/i), 'buses')
    await user.type(screen.getByLabelText(/your name/i), 'Morgan')
    await user.click(draft())
    expect(screen.getByText(/add a sentence or two more/i)).toBeVisible()
    expect(screen.getByLabelText(/what's on your mind/i)).toHaveAccessibleDescription(/add a sentence or two more/i)
    expect(onNext).not.toHaveBeenCalled()
  })

  it('needs a name to sign with', async () => {
    const { onNext, user, draft } = setup()
    await user.type(screen.getByLabelText(/what's on your mind/i), LONG)
    await user.click(draft())
    expect(screen.getByText(/add your name/i)).toBeVisible()
    expect(onNext).not.toHaveBeenCalled()
  })

  it('leaves the address out when asked to', async () => {
    const { onNext, user, draft } = setup()
    await user.type(screen.getByLabelText(/what's on your mind/i), LONG)
    await user.type(screen.getByLabelText(/your name/i), 'Morgan')
    await user.click(screen.getByRole('checkbox', { name: /include my address/i }))
    await user.click(draft())
    expect(onNext).toHaveBeenCalledWith(expect.objectContaining({ address: '' }))
  })

  it('says that the words go to an AI service, and that name and address do not', () => {
    setup()
    expect(screen.getByText(/sent to an AI service.*name and address aren.t/i)).toBeVisible()
  })
})
