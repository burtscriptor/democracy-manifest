import { readFileSync } from 'node:fs'
import type { Contact, Member, Representatives, Roster, RosterEntry, Route } from '../shared/types.ts'
import { listDivisions } from './electorates.ts'

const PROFILE_URL = 'https://www.aph.gov.au/Senators_and_Members/Parliamentarian?MPID='

const readData = (file: string) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'))

export function loadBundledRoster(): Roster {
  return readData('roster.json')
}

export function loadContacts(): Contact[] {
  return readData('contacts.json')
}

/** Everyone who represents a division, or null if there is no such division. */
export function representativesFor(divisionName: string, roster: Roster, contacts: Contact[]): Representatives | null {
  const division = listDivisions().find((d) => d.name === divisionName)
  if (!division) return null

  const withRoute = (entry: RosterEntry): Member => ({ ...entry, route: routeFor(entry, contacts) })
  const houseMember = roster.members.find((m) => m.chamber === 'house' && m.division === division.name)
  return {
    division,
    houseMember: houseMember ? withRoute(houseMember) : null,
    senators: roster.members
      .filter((m) => m.chamber === 'senate' && m.state === division.state)
      .sort((a, b) => a.surname.localeCompare(b.surname, 'en'))
      .map(withRoute),
    asOf: roster.asOf,
  }
}

/** Sources write the same id as "00AOU" or "aou". */
const sameId = (id: string) => id.toUpperCase().replace(/^0+/, '')

function routeFor(entry: RosterEntry, contacts: Contact[]): Route {
  const contact = contacts.find((c) => sameId(c.phid) === sameId(entry.phid))
  if (contact?.email && contact.contact_method !== 'form') {
    return { kind: 'email', email: contact.email, formUrl: contact.form_url }
  }
  if (contact?.form_url) return { kind: 'form', formUrl: contact.form_url }
  return { kind: 'profile', profileUrl: PROFILE_URL + encodeURIComponent(entry.phid) }
}

/** Holds the roster in use. A failed refresh keeps the last good one. */
export function createRosterStore(bundled: Roster, fetchLatest: (known: Roster) => Promise<Roster>) {
  let roster = bundled
  return {
    current: (): Roster => roster,
    async refresh(): Promise<'updated' | 'kept'> {
      try {
        roster = await fetchLatest(roster)
        return 'updated'
      } catch (error) {
        console.warn(`Keeping the roster from ${roster.asOf}: ${error instanceof Error ? error.message : error}`)
        return 'kept'
      }
    },
  }
}

export type RosterStore = ReturnType<typeof createRosterStore>
