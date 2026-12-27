import { useEffect, useRef, useState } from 'react'
import type { Member } from '../shared/types.ts'
import { ApiError, requestDraft } from './api.ts'
import { composeDraft, titled, type Concern, type Draft } from './message.ts'
import { focusHeadingAbove, StepHeading } from './StepHeading.tsx'

export interface ReviewStepProps {
  recipients: Member[]
  concern: Concern
  /** Drafts already written, by member id. Only the missing ones are requested. */
  drafts: Record<string, Draft>
  onDraft: (phid: string, draft: Draft) => void
  onNext: () => void
  onBack: () => void
}

export function ReviewStep({ recipients, concern, drafts, onDraft, onNext, onBack }: ReviewStepProps) {
  /** HTTP status of the failure, by member id. */
  const [failures, setFailures] = useState<Record<string, number>>({})
  const [blocked, setBlocked] = useState(false)
  const open = useRef(true)

  async function write(member: Member) {
    setFailures(({ [member.phid]: _cleared, ...rest }) => rest)
    try {
      const result = await requestDraft({ memberPhid: member.phid, concern: concern.text, ask: concern.ask })
      if (!open.current) return
      if (result.outcome === 'blocked') setBlocked(true)
      else onDraft(member.phid, composeDraft(member, concern, result.subject, result.body))
    } catch (error) {
      if (open.current) setFailures((all) => ({ ...all, [member.phid]: error instanceof ApiError ? error.status : 500 }))
    }
  }

  // Ask once for each missing draft when the step opens. Answers that arrive after the
  // person has gone back are dropped, because the concern may have changed by then.
  useEffect(() => {
    open.current = true
    for (const member of recipients) if (!drafts[member.phid]) void write(member)
    return () => {
      open.current = false
    }
  }, [])

  if (blocked) {
    return (
      <section key="blocked">
        <StepHeading>We can't draft this one</StepHeading>
        <p>Part of your message could read as a threat or as abuse. Offices take those seriously and may report them.</p>
        <p>Being angry is fine. Try describing what happened and what you want done, and we'll help make it count.</p>
        <button className="primary" onClick={onBack}>
          Edit my message
        </button>
      </section>
    )
  }

  const ready = recipients.every(({ phid }) => drafts[phid]?.subject.trim() && drafts[phid].text.trim())

  return (
    <section>
      <StepHeading>Check your messages</StepHeading>
      <p className="notice">
        <strong>Make it yours.</strong> Add a detail only you would know, and change anything that doesn't sound like you. Offices take a
        personal message more seriously than a form letter. An AI worded these, so check the facts too.
      </p>
      {recipients.map((member) => (
        <article key={member.phid}>
          <h2 tabIndex={-1}>{titled(member)}</h2>
          <DraftEditor
            member={member}
            draft={drafts[member.phid]}
            failure={failures[member.phid]}
            onChange={(draft) => onDraft(member.phid, draft)}
            onRetry={() => void write(member)}
            onOwnWords={() =>
              onDraft(member.phid, composeDraft(member, concern, '', [concern.text, concern.ask].filter(Boolean).join('\n\n')))
            }
          />
        </article>
      ))}
      {!ready && <p className="hint">Every message needs a subject and some words before you can go on.</p>}
      <div className="actions">
        <button className="quiet" onClick={onBack}>
          Back
        </button>
        <button className="primary" disabled={!ready} onClick={onNext}>
          Looks good, next
        </button>
      </div>
    </section>
  )
}

interface DraftEditorProps {
  member: Member
  draft: Draft | undefined
  failure: number | undefined
  onChange: (draft: Draft) => void
  onRetry: () => void
  onOwnWords: () => void
}

function DraftEditor({ member, draft, failure, onChange, onRetry, onOwnWords }: DraftEditorProps) {
  if (draft) {
    return (
      <>
        {draft.oldSignOff && (
          <p>
            <strong>Check the sign-off.</strong> You changed your name or address, but this message ends in your own words, so we left it
            alone.
          </p>
        )}
        <label htmlFor={`subject-${member.phid}`}>Subject</label>
        <input
          id={`subject-${member.phid}`}
          type="text"
          value={draft.subject}
          onChange={(event) => onChange({ ...draft, subject: event.target.value })}
        />
        <label htmlFor={`text-${member.phid}`}>Message to {titled(member)}</label>
        <textarea
          id={`text-${member.phid}`}
          rows={16}
          value={draft.text}
          onChange={(event) => onChange({ ...draft, text: event.target.value })}
        />
      </>
    )
  }
  if (failure !== undefined) {
    return (
      <div role="alert" className="notice">
        <p>
          {failure === 0 && "We couldn't connect. Check your internet connection. "}
          {failure === 429 && 'A lot of drafts have been written lately, so drafting is paused for now. '}
          {failure !== 0 && failure !== 429 && "Drafting isn't working right now. "}
          Your words are safe.
        </p>
        <button
          onClick={(event) => {
            focusHeadingAbove(event.currentTarget)
            onRetry()
          }}
        >
          Try again
        </button>{' '}
        <button
          onClick={(event) => {
            focusHeadingAbove(event.currentTarget)
            onOwnWords()
          }}
        >
          Use my own words
        </button>
      </div>
    )
  }
  return <p role="status">Writing…</p>
}
