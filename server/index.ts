import { existsSync } from 'node:fs'
import Anthropic from '@anthropic-ai/sdk'
import { addressProviderFromEnv } from './addresses.ts'
import { createApp } from './app.ts'
import { createDrafter } from './drafter.ts'
import { fetchHandbookRoster } from './handbook.ts'
import { createRosterStore, loadBundledRoster, loadContacts } from './members.ts'

const { env } = process
const webRoot = new URL('../dist/', import.meta.url)
const addresses = addressProviderFromEnv(env)
const drafter = env.ANTHROPIC_API_KEY
  ? createDrafter(new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1 }), env.ANTHROPIC_MODEL || undefined)
  : null
const roster = createRosterStore(loadBundledRoster(), fetchHandbookRoster)

const server = createApp({
  addresses,
  drafter,
  roster,
  contacts: loadContacts(),
  behindProxy: env.BEHIND_PROXY === 'true',
  limits: Number(env.DRAFTS_PER_DAY) > 0 ? { draftsPerDay: Number(env.DRAFTS_PER_DAY) } : {},
  webRoot: existsSync(webRoot) ? webRoot : undefined,
})

const port = Number(env.PORT) || 8787
server.listen(port, () => {
  console.log(`Listening on http://localhost:${port}`)
  if (!addresses) console.log('Address lookup is off: set ADDRESSR_URL or GEOSCAPE_API_KEY. People can still pick an electorate.')
  if (!drafter) console.log('AI drafting is off: set ANTHROPIC_API_KEY. People can still use their own words.')
})

if (env.ROSTER_REFRESH !== 'off') {
  void roster.refresh()
  setInterval(() => void roster.refresh(), 24 * 60 * 60_000).unref()
}
