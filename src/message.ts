import type { Member } from '../shared/types.ts'

export interface Concern {
  text: string
  ask: string
  name: string
  /** Empty when the person chose to leave it out. */
  address: string
}

export interface Draft {
  subject: string
  /** The whole message, from greeting to sign-off. */
  text: string
}

export function composeDraft(_member: Pick<Member, 'chamber' | 'name' | 'surname'>, _concern: Concern, subject: string, body: string): Draft {
  return { subject, text: body }
}
