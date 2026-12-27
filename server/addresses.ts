import { z } from 'zod'
import type { AddressSuggestion, LocatedAddress, Precision } from '../shared/types.ts'

export interface AddressProvider {
  search(query: string): Promise<AddressSuggestion[]>
  /** null when the id is no longer known, or the address has no map point. */
  locate(id: string): Promise<LocatedAddress | null>
}

const TIMEOUT_MS = 8_000
const MOST_SUGGESTIONS = 8

/** ADDRESSR_URL (our own G-NAF search server) wins over GEOSCAPE_API_KEY (the hosted fallback). */
export function addressProviderFromEnv(
  env: Record<string, string | undefined>,
  fetcher: typeof fetch = fetch,
): AddressProvider | null {
  if (env.ADDRESSR_URL) return addressr(env.ADDRESSR_URL.replace(/\/+$/, ''), fetcher)
  if (env.GEOSCAPE_API_KEY) return geoscape(env.GEOSCAPE_API_KEY, fetcher)
  return null
}

/** Returns null on 404. Error messages leave out the URL, which holds what the person typed. */
async function getJson(fetcher: typeof fetch, url: URL, headers: Record<string, string> = {}): Promise<unknown> {
  const response = await fetcher(url, {
    headers: { accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Address service answered ${response.status}`)
  return response.json()
}

const isId = (id: string) => /^[\w-]{1,80}$/.test(id)

/**
 * G-NAF names what each point marks. Points for a whole street or locality can be
 * kilometres from the home, so they can't be used to find a division.
 */
function precisionOf(feature: string | undefined, reliability?: number): Precision {
  const known = feature !== undefined || reliability !== undefined
  const coarse = /LOCALITY/i.test(feature ?? '') || (reliability ?? 0) >= 4
  return known && !coarse ? 'exact' : 'approximate'
}

const addressrResults = z.array(z.object({ pid: z.string(), sla: z.string(), ssla: z.string().optional() }))
const addressrDetail = z.object({
  sla: z.string(),
  geocoding: z
    .object({
      geocodes: z.array(
        z.object({
          default: z.boolean().optional(),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
          type: z.object({ name: z.string().optional() }).optional(),
          reliability: z.object({ code: z.coerce.number().optional() }).optional(),
        }),
      ),
    })
    .optional(),
})

function addressr(base: string, fetcher: typeof fetch): AddressProvider {
  return {
    async search(query) {
      const url = new URL(`${base}/addresses`)
      url.searchParams.set('q', query)
      const results = addressrResults.parse((await getJson(fetcher, url)) ?? [])
      return results.slice(0, MOST_SUGGESTIONS).map((r) => ({ id: r.pid, label: r.ssla ?? r.sla }))
    },
    async locate(id) {
      if (!isId(id)) return null
      const body = await getJson(fetcher, new URL(`${base}/addresses/${id}`))
      if (body === null) return null
      const { sla, geocoding } = addressrDetail.parse(body)
      const geocodes = geocoding?.geocodes ?? []
      const point = geocodes.find((g) => g.default) ?? geocodes[0]
      if (point?.latitude === undefined || point.longitude === undefined) return null
      const precision = precisionOf(point.type?.name, point.reliability?.code)
      return { label: sla, latitude: point.latitude, longitude: point.longitude, precision }
    },
  }
}

const GEOSCAPE_URL = 'https://api.psma.com.au/v1/predictive/address'
const geoscapeResults = z.object({ suggest: z.array(z.object({ id: z.string(), address: z.string() })).nullish() })
const geoscapeDetail = z.object({
  address: z.object({
    geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }).nullish(),
    properties: z.object({ formatted_address: z.string(), geo_feature: z.string().nullish() }),
  }),
})

function geoscape(key: string, fetcher: typeof fetch): AddressProvider {
  const headers = { authorization: key }
  return {
    async search(query) {
      const url = new URL(GEOSCAPE_URL)
      url.searchParams.set('query', query)
      url.searchParams.set('maxNumberOfResults', String(MOST_SUGGESTIONS))
      const { suggest } = geoscapeResults.parse((await getJson(fetcher, url, headers)) ?? {})
      return (suggest ?? []).map(({ id, address }) => ({ id, label: address }))
    },
    async locate(id) {
      if (!isId(id)) return null
      const body = await getJson(fetcher, new URL(`${GEOSCAPE_URL}/${id}`), headers)
      if (body === null) return null
      const { geometry, properties } = geoscapeDetail.parse(body).address
      if (!geometry) return null
      const [longitude, latitude] = geometry.coordinates
      const precision = precisionOf(properties.geo_feature ?? undefined)
      return { label: properties.formatted_address, latitude, longitude, precision }
    },
  }
}
