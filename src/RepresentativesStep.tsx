import { useState } from 'react'
import { STATE_NAMES, type Member, type Representatives, type Route } from '../shared/types.ts'
import { StepHeading } from './StepHeading.tsx'

export interface RepresentativesStepProps {
  representatives: Representatives
  /** Ids of the people already ticked, or null on a first visit. */
  chosen: string[] | null
  onNext: (phids: string[]) => void
  onBack: () => void
}

const ROUTE_LABELS: Record<Route['kind'], string> = {
  email: 'Email',
  form: 'Web form',
  profile: 'Through their Parliament page',
}

export function RepresentativesStep({ representatives, chosen, onNext, onBack }: RepresentativesStepProps) {
  const { division, houseMember, senators, asOf } = representatives
  const [ticked, setTicked] = useState(new Set(chosen ?? (houseMember ? [houseMember.phid] : [])))
  const everyone = houseMember ? [houseMember, ...senators] : senators
  const phids = everyone.map((m) => m.phid).filter((phid) => ticked.has(phid))

  function toggle(phid: string) {
    const next = new Set(ticked)
    if (!next.delete(phid)) next.add(phid)
    setTicked(next)
  }

  const row = (member: Member) => (
    <li key={member.phid}>
      <label className="person">
        <input type="checkbox" value={member.phid} checked={ticked.has(member.phid)} onChange={() => toggle(member.phid)} />
        <span>
          <strong>{member.chamber === 'senate' ? `Senator ${member.name}` : `${member.name} MP`}</strong>
          <span className="detail">
            {member.division ? `Member for ${member.division} · ` : ''}
            {member.party}
          </span>
        </span>
        <span className="tag">{ROUTE_LABELS[member.route.kind]}</span>
      </label>
    </li>
  )

  return (
    <section>
      <StepHeading>Your representatives</StepHeading>
      <p>Tick who you want to write to. Each person gets their own message.</p>
      <fieldset>
        <legend>House of Representatives</legend>
        {houseMember ? (
          <ul className="people">{row(houseMember)}</ul>
        ) : (
          <p className="notice">{division.name} is vacant at the moment. Until it's filled, you can write to your senators.</p>
        )}
      </fieldset>
      <fieldset>
        <legend>
          Senators for {STATE_NAMES[division.state]} ({senators.length})
        </legend>
        <ul className="people">{senators.map(row)}</ul>
      </fieldset>
      <p className="hint">Members and senators as of {formatDate(asOf)}.</p>
      {phids.length === 0 && <p role="status">Tick at least one person to continue.</p>}
      <div className="actions">
        <button className="quiet" onClick={onBack}>
          Back
        </button>
        <button className="primary" disabled={phids.length === 0} onClick={() => onNext(phids)}>
          {phids.length === 0 ? 'Continue' : `Continue with ${phids.length}`}
        </button>
      </div>
    </section>
  )
}

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
