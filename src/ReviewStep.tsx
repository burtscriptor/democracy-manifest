import type { Member } from '../shared/types.ts'
import type { Concern, Draft } from './message.ts'

export interface ReviewStepProps {
  recipients: Member[]
  concern: Concern
  /** Drafts already written, by member id. Only the missing ones are requested. */
  drafts: Record<string, Draft>
  onDraft: (phid: string, draft: Draft) => void
  onNext: () => void
  onBack: () => void
}

export function ReviewStep(_props: ReviewStepProps) {
  return <p />
}
