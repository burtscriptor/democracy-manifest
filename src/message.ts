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
  /** True when the name or address changed but the person's own sign-off couldn't be updated to match. */
  oldSignOff?: boolean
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

/**
 * Swaps in a changed name or address, keeping anything written after the sign-off.
 * If the person has rewritten the sign-off, the draft is marked instead, because it
 * may still hold an address they've just taken out.
 */
export function resign(draft: Draft, before: Concern, after: Concern): Draft {
  const [old, current] = [signOff(before), signOff(after)]
  if (old === current) return draft
  const start = draft.text.lastIndexOf(old)
  const rest = draft.text.slice(start + old.length)
  if (start === -1 || !/^\s*(\n|$)/.test(rest)) return { ...draft, oldSignOff: true }
  return { subject: draft.subject, text: draft.text.slice(0, start) + current + rest }
}

/** Spaces must be %20 and line breaks CRLF: many mail apps show a literal + or lose bare line feeds. */
export function mailtoLink(email: string, { subject, text }: Draft): string {
  const address = encodeURIComponent(email).replace('%40', '@')
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\r?\n/g, '\r\n'))}`
}
