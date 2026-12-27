import type { Representatives } from '../shared/types.ts'

export interface RepresentativesStepProps {
  representatives: Representatives
  /** Ids of the people already ticked, or null on a first visit. */
  chosen: string[] | null
  onNext: (phids: string[]) => void
  onBack: () => void
}

export function RepresentativesStep(_props: RepresentativesStepProps) {
  return <p />
}
