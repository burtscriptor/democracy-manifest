import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { listDivisions, matchElectorate } from './electorates.ts'

describe('listDivisions', () => {
  it('lists the 150 divisions with the right number for each state', () => {
    const counts: Record<string, number> = {}
    for (const { state } of listDivisions()) counts[state] = (counts[state] ?? 0) + 1
    expect(counts).toEqual({ ACT: 3, NSW: 46, NT: 2, QLD: 30, SA: 10, TAS: 5, VIC: 38, WA: 16 })
  })
})

describe('matchElectorate', () => {
  it.each([
    ['Parliament House, Canberra', -35.3082, 149.1244, 'Canberra', 'ACT'],
    ['Sydney Town Hall', -33.8732, 151.2069, 'Sydney', 'NSW'],
    ['Melbourne Town Hall', -37.815, 144.9666, 'Melbourne', 'VIC'],
    ['Brisbane City Hall', -27.4689, 153.0235, 'Brisbane', 'QLD'],
    ['Adelaide Town Hall', -34.9299, 138.5999, 'Adelaide', 'SA'],
    ['Hobart Town Hall', -42.8826, 147.3307, 'Clark', 'TAS'],
    ['Darwin, Parliament House', -12.4668, 130.8431, 'Solomon', 'NT'],
    ['Alice Springs', -23.698, 133.8807, 'Lingiari', 'NT'],
    ['Broome', -17.9614, 122.2359, 'Durack', 'WA'],
  ])('puts %s in its division', (_place, latitude, longitude, name, state) => {
    expect(matchElectorate(latitude, longitude, 'exact')).toEqual({ kind: 'matched', division: { name, state } })
  })

  it('offers both divisions when the point is within 30 m of the line between them', () => {
    // Walk east across southern Sydney in 9 m steps, through several divisions.
    const crossings: string[][] = []
    let previous = matchElectorate(-33.95, 151.0, 'exact')
    for (let longitude = 151.0; longitude < 151.2; longitude += 0.0001) {
      const match = matchElectorate(-33.95, longitude, 'exact')
      if (match.kind === 'near-boundary' && previous.kind === 'matched') {
        expect(match.divisions[0]).toEqual(previous.division)
        crossings.push(match.divisions.map((d) => d.name))
      }
      previous = match
    }
    expect(crossings.length).toBeGreaterThan(0)
    for (const names of crossings) expect(new Set(names).size).toBeGreaterThanOrEqual(2)
  })

  it('asks only close to the line, not for the whole neighbourhood', () => {
    // The same walk: where a line runs north to south, the 60 m strip around it takes 7 steps.
    const strips: number[] = []
    let steps = 0
    for (let longitude = 151.0; longitude < 151.2; longitude += 0.0001) {
      if (matchElectorate(-33.95, longitude, 'exact').kind === 'near-boundary') steps++
      else if (steps) {
        strips.push(steps)
        steps = 0
      }
    }
    expect(Math.min(...strips)).toBeLessThanOrEqual(10)
  })

  it('matches a point well inside every one of the 150 divisions', () => {
    const wrong = interiorPoints().filter(({ name, latitude, longitude }) => {
      const match = matchElectorate(latitude, longitude, 'exact')
      return match.kind !== 'matched' || match.division.name !== name
    })
    expect(wrong).toEqual([])
  })

  it('still matches a point just off the coast', () => {
    // In the water off Bondi Beach.
    expect(matchElectorate(-33.8925, 151.2795, 'exact')).toMatchObject({ kind: 'matched', division: { name: 'Wentworth' } })
  })

  it('matches nothing in the open ocean or overseas', () => {
    expect(matchElectorate(-38, 160, 'exact')).toEqual({ kind: 'unknown' })
    expect(matchElectorate(51.5, -0.12, 'exact')).toEqual({ kind: 'unknown' })
  })

  it('does not guess from a street or locality level point', () => {
    expect(matchElectorate(-33.8732, 151.2069, 'approximate')).toEqual({ kind: 'unknown' })
  })

  it('does not match a point that is not a number', () => {
    expect(matchElectorate(Number.NaN, 151, 'exact')).toEqual({ kind: 'unknown' })
  })
})

/** The middle of the widest stretch across each division's largest area, halfway up. */
function interiorPoints() {
  const file = gunzipSync(readFileSync(new URL('../data/boundaries.json.gz', import.meta.url))).toString('utf8')
  const { scale, divisions } = JSON.parse(file) as { scale: number; divisions: { name: string; polygons: number[][][] }[] }
  return divisions.map(({ name, polygons }) => {
    const largest = polygons.reduce((a, b) => (b[0]!.length > a[0]!.length ? b : a))
    const rings = largest.map((ring) => {
      let [x, y] = [0, 0]
      return Array.from({ length: ring.length / 2 }, (_, i) => [(x += ring[2 * i]!) / scale, (y += ring[2 * i + 1]!) / scale] as const)
    })
    const heights = rings[0]!.map(([, y]) => y).sort((a, b) => a - b)
    const latitude = (heights[0]! + heights.at(-1)!) / 2 + 1e-7
    const crossings = rings
      .flatMap((ring) => ring.map((b, i) => [ring.at(i - 1)!, b] as const))
      .filter(([a, b]) => a[1] > latitude !== b[1] > latitude)
      .map(([a, b]) => a[0] + ((b[0] - a[0]) * (latitude - a[1])) / (b[1] - a[1]))
      .sort((a, b) => a - b)
    let [west, east] = [0, 0]
    for (let i = 0; i < crossings.length; i += 2) if (crossings[i + 1]! - crossings[i]! > east - west) [west, east] = [crossings[i]!, crossings[i + 1]!]
    return { name, latitude, longitude: (west + east) / 2 }
  })
}
