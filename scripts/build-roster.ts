/** Rewrites data/roster.json from the Parliamentary Handbook API: node scripts/build-roster.ts */
import { writeFileSync } from 'node:fs'
import { fetchHandbookRoster } from '../server/handbook.ts'
import { loadBundledRoster } from '../server/members.ts'

const roster = await fetchHandbookRoster(loadBundledRoster())
writeFileSync(new URL('../data/roster.json', import.meta.url), JSON.stringify(roster, null, 2) + '\n')
console.log(`${roster.members.length} members and senators as of ${roster.asOf}`)
