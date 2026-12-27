import type { Contact, Representatives, Roster } from '../shared/types.ts'

export function loadBundledRoster(): Roster {
  return { asOf: '', source: '', members: [] }
}

export function loadContacts(): Contact[] {
  return []
}

export function representativesFor(_divisionName: string, _roster: Roster, _contacts: Contact[]): Representatives | null {
  return null
}

export function createRosterStore(bundled: Roster, _fetchLatest: (known: Roster) => Promise<Roster>) {
  return {
    current: (): Roster => bundled,
    refresh: async (): Promise<'updated' | 'kept'> => 'kept',
  }
}
