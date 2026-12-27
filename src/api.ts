import type { AddressSuggestion, Division, DraftRequest, DraftResult, ElectorateMatch, Representatives } from '../shared/types.ts'

export class ApiError extends Error {
  /** 0 when the server couldn't be reached at all. */
  readonly status: number
  constructor(status: number) {
    super(`Request failed (${status})`)
    this.status = status
  }
}

async function call<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      signal,
      ...(body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0)
  }
  if (!response.ok) throw new ApiError(response.status)
  return response.json()
}

export const searchAddresses = async (query: string, signal?: AbortSignal) =>
  (await call<{ suggestions: AddressSuggestion[] }>('/api/addresses/search', { query }, signal)).suggestions

export const locateAddress = (id: string) =>
  call<{ label: string | null; match: ElectorateMatch }>('/api/addresses/locate', { id })

export const fetchDivisions = async () => (await call<{ divisions: Division[] }>('/api/divisions')).divisions

export const fetchRepresentatives = (division: string) =>
  call<Representatives>(`/api/representatives?division=${encodeURIComponent(division)}`)

export const requestDraft = (request: DraftRequest) => call<DraftResult>('/api/draft', request)
