import type { Division, ElectorateMatch, Precision } from '../shared/types.ts'

export function listDivisions(): Division[] {
  return []
}

export function matchElectorate(_latitude: number, _longitude: number, _precision: Precision): ElectorateMatch {
  return { kind: 'unknown' }
}
