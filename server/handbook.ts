import type { Roster } from '../shared/types.ts'

export const HANDBOOK_URL = 'https://handbookapi.aph.gov.au/api/individuals'

export async function fetchHandbookRoster(_known: Roster, _fetch: typeof fetch = fetch): Promise<Roster> {
  return { asOf: '', source: '', members: [] }
}
