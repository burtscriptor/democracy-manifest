import { describe, expect, it } from 'vitest'
import type { Roster, RosterEntry } from '../shared/types.ts'
import { fetchHandbookRoster, HANDBOOK_URL } from './handbook.ts'
import { listDivisions } from './electorates.ts'

const SNAPSHOT = '2026-12-26T00:00:00'
const known: Roster = {
  asOf: '2026-01-01',
  source: 'test',
  members: [
    { phid: '00AOU', name: 'Penny Wong', surname: 'Wong', party: 'Old Party', chamber: 'senate', division: null, state: 'SA' } satisfies RosterEntry,
  ],
}

type Raw = Record<string, unknown>

/** A full parliament in the shape the Handbook API uses. */
function parliament(): Raw[] {
  const house = listDivisions().map(({ name, state }, i) => ({
    PHID: `H${i}`, GivenName: 'Alex Morgan', FamilyName: `House${i}`, Party: 'Australian Labor Party', Electorate: name,
    StateAbbrev: state, SenateState: '', MPorSenator: ['Member'], InCurrentParliament: 'True',
    ServiceHistory_Start: '2025-05-03T00:00:00', ServiceHistory_End: SNAPSHOT,
  }))
  const seats = { NSW: 12, VIC: 12, QLD: 12, WA: 12, SA: 12, TAS: 12, ACT: 2, NT: 2 }
  const names = { NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia', SA: 'South Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory', NT: 'Northern Territory' }
  const senate = Object.entries(seats).flatMap(([state, count]) =>
    Array.from({ length: count }, (_, i) => ({
      PHID: `S${state}${i}`, GivenName: 'Sam', FamilyName: `Senate${i}`, Party: 'Liberal Party of Australia', Electorate: '',
      StateAbbrev: state, SenateState: names[state as keyof typeof names], MPorSenator: ['Senator'], InCurrentParliament: 'True',
      ServiceHistory_Start: '2022-07-01T00:00:00', ServiceHistory_End: SNAPSHOT,
    })),
  )
  return [...house, ...senate]
}

const serving = (records: unknown, status = 200) =>
  (async (url: unknown) => {
    expect(String(url)).toBe(HANDBOOK_URL)
    return new Response(JSON.stringify({ value: records }), { status })
  }) as typeof fetch

describe('fetchHandbookRoster', () => {
  it('reads every sitting member and senator', async () => {
    const roster = await fetchHandbookRoster(known, serving(parliament()))
    expect(roster.members.filter((m) => m.chamber === 'house')).toHaveLength(150)
    expect(roster.members.filter((m) => m.chamber === 'senate')).toHaveLength(76)
    expect(roster.members.find((m) => m.phid === 'H0')).toMatchObject({ name: 'Alex House0', surname: 'House0', division: listDivisions()[0]!.name })
    expect(roster.members.find((m) => m.phid === 'STAS3')).toMatchObject({ chamber: 'senate', division: null, state: 'TAS' })
    expect(roster.asOf).toMatch(/^\d{4}-\d\d-\d\d$/)
    expect(roster.source).toContain('Parliamentary Handbook')
  })

  it('leaves out people from earlier parliaments', async () => {
    const past = { ...parliament()[0], PHID: 'PAST', InCurrentParliament: 'False' }
    const roster = await fetchHandbookRoster(known, serving([...parliament(), past]))
    expect(roster.members.some((m) => m.phid === 'PAST')).toBe(false)
  })

  it('leaves out people who left during this parliament', async () => {
    const left = { ...parliament().at(-1), PHID: 'LEFT', ServiceHistory_End: '2026-08-01T00:00:00' }
    const roster = await fetchHandbookRoster(known, serving([left, ...parliament()]))
    expect(roster.members.some((m) => m.phid === 'LEFT')).toBe(false)
    expect(roster.members).toHaveLength(226)
  })

  it('also spots departures when sitting members have no end date', async () => {
    const sitting = parliament().map((r) => ({ ...r, ServiceHistory_End: null }))
    const left = { ...sitting.at(-1), PHID: 'LEFT', ServiceHistory_End: '2026-08-01T00:00:00' }
    const roster = await fetchHandbookRoster(known, serving([left, ...sitting]))
    expect(roster.members.some((m) => m.phid === 'LEFT')).toBe(false)
  })

  it('uses the chamber someone sits in now when they have sat in both', async () => {
    const records = parliament()
    const index = records.findIndex((r) => r.PHID === 'SVIC0')
    records[index] = { ...records[index], MPorSenator: ['Member', 'Senator'], Electorate: 'Corangamite', ElectorateService: [{ Electorate: 'Corangamite', ServiceStart: '2013-09-07', ServiceEnd: '2019-05-18' }] }
    const roster = await fetchHandbookRoster(known, serving(records))
    expect(roster.members.find((m) => m.phid === 'SVIC0')).toMatchObject({ chamber: 'senate', division: null })
  })

  it('keeps the everyday name we already hold, but takes the new party', async () => {
    const records = parliament()
    const index = records.findIndex((r) => r.PHID === 'SSA0')
    records[index] = { ...records[index], PHID: '00AOU', GivenName: 'Penelope Ying Yen', FamilyName: 'WONG', Party: 'Australian Labor Party' }
    const roster = await fetchHandbookRoster(known, serving(records))
    expect(roster.members.find((m) => m.phid === '00AOU')).toMatchObject({ name: 'Penny Wong', surname: 'Wong', party: 'Australian Labor Party' })
  })

  it('allows for a few vacant seats', async () => {
    const roster = await fetchHandbookRoster(known, serving(parliament().slice(1)))
    expect(roster.members).toHaveLength(225)
  })

  it.each([
    ['most members are missing', () => parliament().slice(0, 100)],
    ['a state has too many senators', () => [...parliament(), { ...parliament().at(-1), PHID: 'EXTRA' }]],
    ['two people hold one seat', () => [...parliament(), { ...parliament()[0], PHID: 'EXTRA' }]],
    ['a division is unknown', () => [...parliament().slice(1), { ...parliament()[0], Electorate: 'Atlantis' }]],
    ['the records have no ids', () => parliament().map((r) => ({ ...r, PHID: undefined }))],
    ['the response is not a list', () => 'maintenance'],
  ])('refuses the data when %s', async (_reason, records) => {
    await expect(fetchHandbookRoster(known, serving(records()))).rejects.toThrow()
  })

  it('refuses an error response', async () => {
    await expect(fetchHandbookRoster(known, serving([], 502))).rejects.toThrow(/502/)
  })
})
