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
  return { subject, text: `${greeting}\n\n${body}\n\n${signOff(concern)}` }
}

const signOff = ({ name, address }: Concern) => ['Yours sincerely,', name, address].filter(Boolean).join('\n')

/** Swaps in a changed name or address. A sign-off the person has rewritten is left as they wrote it. */
export function resign(draft: Draft, before: Concern, after: Concern): Draft {
  const old = signOff(before)
  return draft.text.endsWith(old) ? { ...draft, text: draft.text.slice(0, -old.length) + signOff(after) } : draft
}

/** Spaces must be %20 and line breaks CRLF: many mail apps show a literal + or lose bare line feeds. */
export function mailtoLink(email: string, { subject, text }: Draft): string {
  const address = encodeURIComponent(email).replace('%40', '@')
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\r?\n/g, '\r\n'))}`
}
