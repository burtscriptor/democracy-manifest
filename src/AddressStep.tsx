import type { Representatives } from '../shared/types.ts'

export interface AddressStepProps {
  onFound: (representatives: Representatives, address: string) => void
}

export function AddressStep(_props: AddressStepProps) {
  return <p />
}
