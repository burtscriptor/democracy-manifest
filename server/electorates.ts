import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import type { Division, ElectorateMatch, Precision } from '../shared/types.ts'

/** Closer than this to another division and the person is asked which one they're in. */
const NEAR_BOUNDARY_METRES = 30
/** The simplified coastline can leave a waterfront address slightly outside every division. */
const OFFSHORE_METRES = 300

type Ring = Float64Array
interface Shape {
  division: Division
  polygons: { rings: Ring[]; west: number; south: number; east: number; north: number }[]
}

const shapes = load()

function load(): Shape[] {
  const file = readFileSync(new URL('../data/boundaries.json.gz', import.meta.url))
  const { scale, divisions } = JSON.parse(gunzipSync(file).toString('utf8')) as {
    scale: number
    divisions: (Division & { polygons: number[][][] })[]
  }
  return divisions.map(({ name, state, polygons }) => ({
    division: { name, state },
    polygons: polygons.map((encoded) => {
      const rings = encoded.map((ring) => decode(ring, scale))
      let [west, south, east, north] = [180, 90, -180, -90]
      const outer = rings[0]!
      for (let i = 0; i < outer.length; i += 2) {
        west = Math.min(west, outer[i]!)
        east = Math.max(east, outer[i]!)
        south = Math.min(south, outer[i + 1]!)
        north = Math.max(north, outer[i + 1]!)
      }
      return { rings, west, south, east, north }
    }),
  }))
}

/** Undoes the step encoding written by scripts/build-boundaries.ts. */
function decode(steps: number[], scale: number): Ring {
  const ring = new Float64Array(steps.length)
  let [x, y] = [0, 0]
  for (let i = 0; i < steps.length; i += 2) {
    x += steps[i]!
    y += steps[i + 1]!
    ring[i] = x / scale
    ring[i + 1] = y / scale
  }
  return ring
}

export function listDivisions(): Division[] {
  return shapes.map((shape) => shape.division)
}

export function matchElectorate(latitude: number, longitude: number, precision: Precision): ElectorateMatch {
  if (precision !== 'exact' || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return { kind: 'unknown' }

  const nearby = shapes
    .map((shape) => ({ division: shape.division, metres: distanceTo(shape, latitude, longitude) }))
    .filter(({ metres }) => metres <= OFFSHORE_METRES)
    .sort((a, b) => a.metres - b.metres)

  const closest = nearby[0]
  if (!closest) return { kind: 'unknown' }
  const candidates = nearby.filter(({ metres }) => metres - closest.metres <= NEAR_BOUNDARY_METRES)
  return candidates.length === 1
    ? { kind: 'matched', division: closest.division }
    : { kind: 'near-boundary', divisions: candidates.map(({ division }) => division) }
}

/** Metres from the point to the division: 0 inside, Infinity when clearly out of range. */
function distanceTo(shape: Shape, latitude: number, longitude: number): number {
  const metresPerLongitude = 111_320 * Math.cos((latitude * Math.PI) / 180)
  const metresPerLatitude = 110_574
  const marginX = OFFSHORE_METRES / metresPerLongitude
  const marginY = OFFSHORE_METRES / metresPerLatitude
  let nearest = Infinity

  for (const { rings, west, south, east, north } of shape.polygons) {
    if (longitude < west - marginX || longitude > east + marginX) continue
    if (latitude < south - marginY || latitude > north + marginY) continue

    let inside = false
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const [ax, ay, bx, by] = [ring[j]!, ring[j + 1]!, ring[i]!, ring[i + 1]!]
        // Even-odd rule: count crossings of a ray running east. Holes cancel out.
        if (ay > latitude !== by > latitude && longitude < ((bx - ax) * (latitude - ay)) / (by - ay) + ax) {
          inside = !inside
        }
        const px = (ax - longitude) * metresPerLongitude
        const py = (ay - latitude) * metresPerLatitude
        const dx = (bx - ax) * metresPerLongitude
        const dy = (by - ay) * metresPerLatitude
        const length2 = dx * dx + dy * dy
        const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, -(px * dx + py * dy) / length2))
        nearest = Math.min(nearest, Math.hypot(px + t * dx, py + t * dy))
      }
    }
    if (inside) return 0
  }
  return nearest
}
