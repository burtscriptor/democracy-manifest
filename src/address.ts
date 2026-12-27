import { STATES } from '../shared/types.ts'

/** "14 BANKSIA ST, BENDIGO VIC 3550" reads as shouting in an email. */
export function tidyAddress(label: string): string {
  return label.toLowerCase().replace(/[\p{L}\d']+/gu, (word) => {
    const upper = word.toUpperCase()
    if ((STATES as readonly string[]).includes(upper) || /^\d+[a-z]$/.test(word)) return upper
    return word.replace(/^([od]'(?=\p{L}{2}))?\p{L}/u, (start) => start.toUpperCase())
  })
}

/** Mail addresses that aren't a home, so they can't be matched to an electorate. */
export function isMailOnly(query: string): boolean {
  return /^\s*((g\.?\s*)?p\.?\s*o\.?\s+box|locked\s+bag|private\s+bag|care\s+po)\b/i.test(query)
}
