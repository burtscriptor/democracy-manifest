import { describe, expect, it } from 'vitest'
import type { Contact, Roster } from '../shared/types.ts'
import { listDivisions } from './electorates.ts'
import { createRosterStore, loadBundledRoster, loadContacts, representativesFor } from './members.ts'

const roster = loadBundledRoster()

describe('the bundled roster', () => {
  it('has one member for each of the 150 divisions, in the right state', () => {
    const house = roster.members.filter((m) => m.chamber === 'house')
    const seats = house.map((m) => ({ name: m.division, state: m.state })).sort((a, b) => a.name!.localeCompare(b.name!, 'en'))
    expect(seats).toEqual(listDivisions())
  })

  it('has 12 senators for each state and 2 for each territory', () => {
    const counts: Record<string, number> = {}
    for (const m of roster.members) if (m.chamber === 'senate') counts[m.state] = (counts[m.state] ?? 0) + 1
    expect(counts).toEqual({ NSW: 12, VIC: 12, QLD: 12, WA: 12, SA: 12, TAS: 12, ACT: 2, NT: 2 })
  })

  it('gives everyone their own id', () => {
    expect(new Set(roster.members.map((m) => m.phid)).size).toBe(226)
  })
})

describe('the contacts table', () => {
  it('only holds people on the roster, each with the details their method needs', () => {
    const contacts = loadContacts()
    expect(contacts.length).toBeGreaterThan(0)
    for (const c of contacts) {
      const member = roster.members.find((m) => m.phid === c.phid)
      expect(member, c.phid).toBeDefined()
      expect(c.division_or_state).toBe(member!.division ?? member!.state)
      if (c.contact_method !== 'form') expect(c.email).toMatch(/^[^@\s]+@[^@\s]+$/)
      if (c.contact_method !== 'email') expect(c.form_url).toMatch(/^https:\/\//)
    }
  })
})

describe('representativesFor', () => {
  const contact = (over: Partial<Contact>): Contact => ({
    phid: '144732', chamber: 'house', division_or_state: 'Canberra', contact_method: 'email', email: 'office@example.gov.au',
    form_url: null, electorate_office: null, parliament_office: null, verified_on: null, source: 'test', ...over,
  })

  it('gives the House member and every senator for the state', () => {
    const reps = representativesFor('Grayndler', roster, [])!
    expect(reps.houseMember).toMatchObject({ name: 'Anthony Albanese', division: 'Grayndler' })
    expect(reps.senators).toHaveLength(12)
    expect(reps.senators.every((s) => s.state === 'NSW')).toBe(true)
    expect(reps.division).toEqual({ name: 'Grayndler', state: 'NSW' })
    expect(reps.asOf).toBe(roster.asOf)
  })

  it('gives two senators for a territory', () => {
    expect(representativesFor('Solomon', roster, [])!.senators).toHaveLength(2)
  })

  it('uses the email address for an email member', () => {
    const reps = representativesFor('Canberra', roster, [contact({})])!
    expect(reps.houseMember!.route).toEqual({ kind: 'email', email: 'office@example.gov.au', formUrl: null })
  })

  it('uses the form for a form-only member', () => {
    const reps = representativesFor('Canberra', roster, [contact({ contact_method: 'form', email: null, form_url: 'https://example.gov.au/contact' })])!
    expect(reps.houseMember!.route).toEqual({ kind: 'form', formUrl: 'https://example.gov.au/contact' })
  })

  it('prefers email but keeps the form when a member takes both', () => {
    const reps = representativesFor('Canberra', roster, [contact({ contact_method: 'both', form_url: 'https://example.gov.au/contact' })])!
    expect(reps.houseMember!.route).toEqual({ kind: 'email', email: 'office@example.gov.au', formUrl: 'https://example.gov.au/contact' })
  })

  it("points to the member's Parliament page, and never guesses an email, when we hold no contact", () => {
    const reps = representativesFor('Canberra', roster, [])!
    expect(reps.houseMember!.route).toEqual({ kind: 'profile', profileUrl: 'https://www.aph.gov.au/Senators_and_Members/Parliamentarian?MPID=144732' })
  })

  it('joins ids that differ only by case or leading zeros', () => {
    const senator = representativesFor('Adelaide', roster, [contact({ phid: 'aou', chamber: 'senate', division_or_state: 'SA' })])!.senators.find((s) => s.name === 'Penny Wong')!
    expect(senator.route.kind).toBe('email')
  })

  it('has no House member when the seat is vacant', () => {
    const vacant: Roster = { ...roster, members: roster.members.filter((m) => m.division !== 'Farrer') }
    const reps = representativesFor('Farrer', vacant, [])!
    expect(reps.houseMember).toBeNull()
    expect(reps.senators).toHaveLength(12)
  })

  it('gives nothing for a division that does not exist', () => {
    expect(representativesFor('Atlantis', roster, [])).toBeNull()
  })
})

describe('createRosterStore', () => {
  const latest: Roster = { ...roster, asOf: '2027-01-01' }

  it('serves the latest roster after a refresh', async () => {
    const store = createRosterStore(roster, async () => latest)
    expect(store.current()).toBe(roster)
    expect(await store.refresh()).toBe('updated')
    expect(store.current()).toBe(latest)
  })

  it('keeps the last good roster when a refresh fails', async () => {
    let calls = 0
    const store = createRosterStore(roster, async () => {
      if (++calls === 1) return latest
      throw new Error('502')
    })
    await store.refresh()
    expect(await store.refresh()).toBe('kept')
    expect(store.current()).toBe(latest)
  })
})
