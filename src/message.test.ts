import { expect, it } from 'vitest'
import { composeDraft } from './message.ts'
import { member, senator } from './test-api.ts'

const concern = { text: '', ask: '', name: 'Morgan Taylor', address: '14 Banksia St, Bendigo VIC 3550' }

it('AC4: adds a greeting and sign-off around the body', () => {
  expect(composeDraft(member(), concern, 'Buses', 'First.\n\nSecond.')).toEqual({
    subject: 'Buses',
    text: 'Dear Alex Rivera,\n\nFirst.\n\nSecond.\n\nYours sincerely,\nMorgan Taylor\n14 Banksia St, Bendigo VIC 3550',
  })
})

it('AC4: greets a senator by title and leaves out an address that was not given', () => {
  expect(composeDraft(senator(), { ...concern, address: '' }, 'Buses', 'Body.').text).toBe('Dear Senator Nair,\n\nBody.\n\nYours sincerely,\nMorgan Taylor')
})
