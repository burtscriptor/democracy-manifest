import { expect, it } from 'vitest'
import { createLimiter } from './limits.ts'

it('allows a set number of uses for each visitor in each window', () => {
  let now = 0
  const limiter = createLimiter(2, 1000, () => now)
  expect([limiter.take('a'), limiter.take('a'), limiter.take('a')]).toEqual([true, true, false])
  expect(limiter.take('b')).toBe(true)
  now = 1000
  expect(limiter.take('a')).toBe(true)
})
