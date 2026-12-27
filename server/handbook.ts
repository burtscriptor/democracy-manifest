import { z } from 'zod'
import { STATE_NAMES, STATES, type Roster, type RosterEntry, type State } from '../shared/types.ts'
import { listDivisions } from './electorates.ts'

export const HANDBOOK_URL = 'https://handbookapi.aph.gov.au/api/individuals'

/** Below these the response is treated as broken, not as a run of vacancies. */
const FEWEST_HOUSE_MEMBERS = 140
const FEWEST_SENATORS = 70

const text = z.string().nullish().transform((value) => value?.trim() ?? '')
const recordSchema = z.object({
  PHID: z.string().min(1),
  GivenName: text,
  PreferredName: text,
  FamilyName: text,
  Party: text,
  Electorate: text,
  StateAbbrev: text,
  SenateState: text,
  MPorSenator: z.array(z.string()).nullish(),
  InCurrentParliament: z.union([z.string(), z.boolean()]).nullish(),
  ServiceHistory_End: text,
  ElectorateService: z.array(z.object({ ServiceEnd: text })).nullish(),
})
type HandbookRecord = z.infer<typeof recordSchema>

/**
 * Reads who sits in Parliament now from the Parliamentary Handbook API. Throws
 * rather than returning a list that doesn't look like a whole parliament.
 */
export async function fetchHandbookRoster(known: Roster, fetcher: typeof fetch = fetch): Promise<Roster> {
  const response = await fetcher(HANDBOOK_URL, { signal: AbortSignal.timeout(60_000) })
  if (!response.ok) throw new Error(`Handbook API answered ${response.status}`)
  const { value } = z.object({ value: z.array(z.looseObject({})) }).parse(await response.json())

  const records = value
    .filter((raw) => String(raw.InCurrentParliament).toLowerCase() === 'true')
    .map((raw) => recordSchema.parse(raw))
  const isOpen = openEndedTest(records.map((r) => r.ServiceHistory_End))
  const names = new Map(known.members.map((m) => [m.phid, m]))
  const members = records.filter((r) => isOpen(r.ServiceHistory_End)).map((r) => toEntry(r, isOpen, names.get(r.PHID)))

  assertPlausible(members)
  return { asOf: new Date().toISOString().slice(0, 10), source: 'Parliamentary Handbook API, Parliament of Australia', members }
}

/**
 * "In the current parliament" includes people who have since left. For someone still
 * sitting, the API gives either no end date or the date of its own last update, so
 * work out which it's doing from what most records have.
 */
function openEndedTest(ends: string[]): (end: string) => boolean {
  const day = (end: string) => (end.startsWith('1900-01-01') ? '' : end.slice(0, 10))
  const blank = ends.filter((end) => day(end) === '').length
  if (blank > ends.length / 2) return (end) => day(end) === ''
  const newest = ends.map(day).sort().at(-1) ?? ''
  return (end) => day(end) === '' || day(end) === newest
}

function toEntry(record: HandbookRecord, isOpen: (end: string) => boolean, known: RosterEntry | undefined): RosterEntry {
  const roles = record.MPorSenator ?? []
  const inHouse =
    roles.includes('Member') &&
    (!roles.includes('Senator') || (record.ElectorateService ?? []).some((seat) => isOpen(seat.ServiceEnd)))
  const surname = known?.surname ?? tidyCase(record.FamilyName)
  const firstName = record.PreferredName || record.GivenName.split(' ')[0]
  return {
    phid: record.PHID,
    name: known?.name ?? `${firstName} ${surname}`.trim(),
    surname,
    party: record.Party || 'Party not listed',
    chamber: inHouse ? 'house' : 'senate',
    division: inHouse ? record.Electorate : null,
    state: toState(inHouse ? record.StateAbbrev : record.SenateState || record.StateAbbrev),
  }
}

function tidyCase(name: string): string {
  return name === name.toUpperCase() ? name.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : name
}

function toState(value: string): State {
  const wanted = value.replace(/\./g, '').toUpperCase()
  const state = STATES.find((s) => s === wanted || STATE_NAMES[s].toUpperCase() === wanted)
  if (!state) throw new Error(`Handbook API gave an unknown state "${value}"`)
  return state
}

function assertPlausible(members: RosterEntry[]): void {
  const divisions = new Set(listDivisions().map((d) => d.name))
  const taken = new Set<string>()
  const senators = new Map<State, number>()
  for (const { chamber, division, state } of members) {
    if (chamber === 'house') {
      if (!division || !divisions.has(division)) throw new Error(`Handbook API gave an unknown division "${division}"`)
      if (taken.has(division)) throw new Error(`Handbook API gave two members for ${division}`)
      taken.add(division)
    } else {
      const count = (senators.get(state) ?? 0) + 1
      if (count > (state === 'ACT' || state === 'NT' ? 2 : 12)) throw new Error(`Handbook API gave too many senators for ${state}`)
      senators.set(state, count)
    }
  }
  if (taken.size < FEWEST_HOUSE_MEMBERS || members.length - taken.size < FEWEST_SENATORS) {
    throw new Error(`Handbook API gave only ${members.length} sitting members`)
  }
}
