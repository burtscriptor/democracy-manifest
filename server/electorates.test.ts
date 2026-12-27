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
    // King Georges Road, Beverly Hills NSW, runs along the edge of Banks and Watson or Barton.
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

  it('still matches a point just off the coast, such as a jetty', () => {
    // End of Busselton Jetty is 1.8 km out: too far. 100 m off Bondi Beach is not.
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
