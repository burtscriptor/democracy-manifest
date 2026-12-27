import type { Member } from '../shared/types.ts'
import type { Draft } from './message.ts'

export interface SendStepProps {
  messages: { member: Member; draft: Draft }[]
  /** Ids of the people already written to. */
  sent: string[]
  onSent: (phid: string) => void
  onBack: () => void
  onRestart: () => void
}

export function SendStep(_props: SendStepProps) {
  return <p />
}
