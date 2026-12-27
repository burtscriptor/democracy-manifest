import type Anthropic from '@anthropic-ai/sdk'
import type { DraftResult, RosterEntry } from '../shared/types.ts'

export const DEFAULT_MODEL = 'claude-haiku-5-5'

export interface DraftInput {
  recipient: Pick<RosterEntry, 'chamber' | 'division' | 'state'>
  concern: string
  ask: string
}

export type Drafter = (input: DraftInput) => Promise<DraftResult>

export function createDrafter(_client: Pick<Anthropic, 'messages'>, _model: string = DEFAULT_MODEL): Drafter {
  return async () => ({ outcome: 'blocked' })
}
