import { expect, it } from 'vitest'
import { composeDraft, mailtoLink } from './message.ts'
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

it('AC5: fills in an email link that survives awkward characters', () => {
  const draft = { subject: 'Buses & trams: 100% gone?', text: 'Dear Alex,\n\nIt costs $5 + tax #1 & more — "why"?\nMāori café' }
  const link = mailtoLink('a.o\'neil+mp@example.gov.au', draft)
  expect(link.startsWith("mailto:a.o'neil%2Bmp@example.gov.au?subject=")).toBe(true)
  const query = link.slice(link.indexOf('?') + 1)
  expect(query).not.toContain('+')
  const [subject, body] = query.split('&').map((part) => decodeURIComponent(part.slice(part.indexOf('=') + 1)))
  expect(subject).toBe(draft.subject)
  expect(body).toBe(draft.text.replace(/\n/g, '\r\n'))
})
