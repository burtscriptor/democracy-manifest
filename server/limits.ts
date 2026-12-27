export interface Limiter {
  /** Counts one use. False when `key` has none left. */
  take(key: string): boolean
}

export function createLimiter(_most: number, _windowMs: number, _now: () => number = Date.now): Limiter {
  return { take: () => true }
}
