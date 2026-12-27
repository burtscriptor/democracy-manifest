/**
 * Rebuilds data/boundaries.json.gz from full-resolution AEC boundaries.
 *
 *   node scripts/build-boundaries.ts path/to/australia.geojson
 *
 * The input is Data/Maps/2025/australia.geojson from
 * https://github.com/pmcau/AustralianElectorates, a GeoJSON conversion of the
 * AEC's boundary files. Lines are simplified so that no point moves more than
 * TOLERANCE_METRES, then stored as whole-number steps of 0.00001 degrees.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const TOLERANCE_METRES = 5
const SCALE = 1e5
type Point = [number, number]

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const kx = 111_320 * Math.cos((p[1] * Math.PI) / 180)
  const ky = 110_574
  const ax = (a[0] - p[0]) * kx
  const ay = (a[1] - p[1]) * ky
  const dx = (b[0] - a[0]) * kx
  const dy = (b[1] - a[1]) * ky
  const length2 = dx * dx + dy * dy
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length2))
  return Math.hypot(ax + t * dx, ay + t * dy)
}

/** Douglas-Peucker on a closed ring, without recursion. */
function simplify(ring: Point[]): Point[] {
  const keep = new Uint8Array(ring.length)
  const last = ring.length - 1
  const middle = Math.floor(last / 2)
  keep[0] = keep[middle] = keep[last] = 1
  const stack: [number, number][] = [[0, middle], [middle, last]]
  while (stack.length > 0) {
    const [from, to] = stack.pop()!
    let worst = 0
    let index = -1
    for (let i = from + 1; i < to; i++) {
      const d = distanceToSegment(ring[i]!, ring[from]!, ring[to]!)
      if (d > worst) [worst, index] = [d, i]
    }
    if (worst > TOLERANCE_METRES) {
      keep[index] = 1
      stack.push([from, index], [index, to])
    }
  }
  const simplified = ring.filter((_, i) => keep[i])
  return simplified.length >= 4 ? simplified : ring
}

/** Flattens a ring to [x0, y0, dx1, dy1, ...], which compresses well. */
function encode(ring: Point[]): number[] {
  const out: number[] = []
  let [px, py] = [0, 0]
  for (const [lng, lat] of ring) {
    const x = Math.round(lng * SCALE)
    const y = Math.round(lat * SCALE)
    if (out.length > 0 && x === px && y === py) continue
    out.push(x - px, y - py)
    ;[px, py] = [x, y]
  }
  return out
}

const input = process.argv[2]
if (!input) throw new Error('Usage: node scripts/build-boundaries.ts path/to/australia.geojson')

const source = JSON.parse(readFileSync(input, 'utf8'))
const divisions = source.features.map((feature: any) => {
  const { type, coordinates } = feature.geometry
  const polygons: Point[][][] = type === 'MultiPolygon' ? coordinates : [coordinates]
  return {
    name: feature.properties.electorateName as string,
    state: (feature.properties.state as string).toUpperCase(),
    polygons: polygons.map((rings) => rings.map((ring) => encode(simplify(ring)))),
  }
})
divisions.sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en'))

const json = JSON.stringify({ election: '2025-05-03', scale: SCALE, divisions })
writeFileSync(new URL('../data/boundaries.json.gz', import.meta.url), gzipSync(json, { level: 9 }))
console.log(`${divisions.length} divisions, ${(json.length / 1e6).toFixed(1)} MB before compression`)
