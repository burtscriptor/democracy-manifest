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

export const titled = ({ chamber, name }: Pick<Member, 'chamber' | 'name'>) => (chamber === 'senate' ? `Senator ${name}` : `${name} MP`)

/** The name and address go in here, on the person's device, so the AI never sees them. */
export function composeDraft(
  { chamber, name, surname }: Pick<Member, 'chamber' | 'name' | 'surname'>,
  concern: Concern,
  subject: string,
  body: string,
): Draft {
  const greeting = `Dear ${chamber === 'senate' ? `Senator ${surname}` : name},`
  const signOff = ['Yours sincerely,', concern.name, concern.address].filter(Boolean).join('\n')
  return { subject, text: `${greeting}\n\n${body}\n\n${signOff}` }
}

export function mailtoLink(_email: string, _draft: Draft): string {
  return ''
}
