import { expect, it } from 'vitest'
import { tidyAddress } from './address.ts'

it.each([
  ["7/12A O'CONNOR ST, O'CONNOR ACT 2602", "7/12A O'Connor St, O'Connor ACT 2602"],
  ["3 D'ARCY RD, ST JOHN'S PARK NSW 2176", "3 D'Arcy Rd, St John's Park NSW 2176"],
])('AC1: writes %s the way people do', (label, tidy) => {
  expect(tidyAddress(label)).toBe(tidy)
})
