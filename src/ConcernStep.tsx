import type { Concern } from './message.ts'

export interface ConcernStepProps {
  initial: Concern
  onNext: (concern: Concern) => void
  onBack: (concern: Concern) => void
}

export function ConcernStep(_props: ConcernStepProps) {
  return <p />
}
