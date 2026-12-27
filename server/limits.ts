export interface Limiter {
  /** Counts one use. False when `key` has none left in this window. */
  take(key: string): boolean
}

/** Counts live in memory only, and are all forgotten when the window ends. */
export function createLimiter(most: number, windowMs: number, now: () => number = Date.now): Limiter {
  const uses = new Map<string, number>()
  let windowEnds = now() + windowMs
  return {
    take(key) {
      if (now() >= windowEnds) {
        uses.clear()
        windowEnds = now() + windowMs
      }
      const used = uses.get(key) ?? 0
      if (used >= most) return false
      uses.set(key, used + 1)
      return true
    },
  }
}
