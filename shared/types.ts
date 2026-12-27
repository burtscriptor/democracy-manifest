export const STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'] as const
export type State = (typeof STATES)[number]

export const STATE_NAMES: Record<State, string> = {
  ACT: 'Australian Capital Territory',
  NSW: 'New South Wales',
  NT: 'Northern Territory',
  QLD: 'Queensland',
  SA: 'South Australia',
  TAS: 'Tasmania',
  VIC: 'Victoria',
  WA: 'Western Australia',
}

export interface Division {
  name: string
  state: State
}

/** A current member or senator. `division` is null for senators. */
export interface RosterEntry {
  phid: string
  name: string
  surname: string
  party: string
  chamber: 'house' | 'senate'
  division: string | null
  state: State
}

export interface Roster {
  /** ISO date the list was true on. */
  asOf: string
  source: string
  members: RosterEntry[]
}

/** One row of the hand-checked contacts table (data/contacts.json). */
export interface Contact {
  phid: string
  chamber: 'house' | 'senate'
  division_or_state: string
  contact_method: 'email' | 'form' | 'both'
  email: string | null
  form_url: string | null
  electorate_office: string | null
  parliament_office: string | null
  verified_on: string | null
  source: string
}

/** How the app reaches a member. `profile` means we hold no contact details yet. */
export type Route =
  | { kind: 'email'; email: string; formUrl: string | null }
  | { kind: 'form'; formUrl: string }
  | { kind: 'profile'; profileUrl: string }

export interface Member extends RosterEntry {
  route: Route
}

export interface Representatives {
  division: Division
  /** null when the seat is vacant. */
  houseMember: Member | null
  senators: Member[]
  asOf: string
}

export interface AddressSuggestion {
  id: string
  label: string
}

/** `exact` is safe to match; `approximate` is only placed at street or locality level. */
export type Precision = 'exact' | 'approximate'

export interface LocatedAddress {
  label: string
  latitude: number
  longitude: number
  precision: Precision
}

/** What an address resolves to: one division, a choice between a few, or a manual pick. */
export type ElectorateMatch =
  | { kind: 'matched'; division: Division }
  | { kind: 'near-boundary'; divisions: Division[] }
  | { kind: 'unknown' }

export interface DraftRequest {
  memberPhid: string
  concern: string
  ask: string
}

export type DraftResult =
  | { outcome: 'draft'; subject: string; body: string }
  | { outcome: 'blocked' }
