import type { AddressSuggestion, LocatedAddress } from '../shared/types.ts'

export interface AddressProvider {
  search(query: string): Promise<AddressSuggestion[]>
  /** null when the id is no longer known. */
  locate(id: string): Promise<LocatedAddress | null>
}

export function addressProviderFromEnv(_env: Record<string, string | undefined>, _fetcher: typeof fetch = fetch): AddressProvider | null {
  return null
}
