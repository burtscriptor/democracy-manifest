import { useState } from 'react'
import type { Member } from '../shared/types.ts'
import { mailtoLink, titled, type Draft } from './message.ts'
import { focusHeadingAbove, StepHeading } from './StepHeading.tsx'

export interface SendStepProps {
  messages: { member: Member; draft: Draft }[]
  /** Ids of the people already written to. */
  sent: string[]
  onSent: (phid: string) => void
  onBack: () => void
  onRestart: () => void
}

export function SendStep({ messages, sent, onSent, onBack, onRestart }: SendStepProps) {
  const count = messages.filter(({ member }) => sent.includes(member.phid)).length
  const total = messages.length
  return (
    <section>
      <StepHeading>Send your messages</StepHeading>
      <p>You send each one yourself, from your own email or the member's own page. Replies come straight to you. Come back here after each.</p>
      <p role="status" className="count">
        {count === total ? `All ${total} sent. Thanks for speaking up.` : `${count} of ${total} sent`}
      </p>
      {messages.map(({ member, draft }) => (
        <article key={member.phid} aria-labelledby={`send-${member.phid}`}>
          <h2 id={`send-${member.phid}`} tabIndex={-1}>
            {titled(member)}
          </h2>
          {member.route.kind === 'email' ? (
            <EmailRoute email={member.route.email} formUrl={member.route.formUrl} draft={draft} />
          ) : (
            <PageRoute member={member} draft={draft} />
          )}
          {sent.includes(member.phid) ? (
            <p className="tag">Sent ✓</p>
          ) : (
            <button
              onClick={(event) => {
                focusHeadingAbove(event.currentTarget)
                onSent(member.phid)
              }}
            >
              I've sent it
            </button>
          )}
        </article>
      ))}
      <div className="actions">
        <button className="quiet" onClick={onBack}>
          Back
        </button>
        <button onClick={onRestart}>Clear everything and start again</button>
      </div>
    </section>
  )
}

function EmailRoute({ email, formUrl, draft }: { email: string; formUrl: string | null; draft: Draft }) {
  return (
    <>
      <a className="button primary" href={mailtoLink(email, draft)}>
        Open in my email app
      </a>
      <details>
        <summary>Email app didn't open, or the message was cut short?</summary>
        <p>Copy each part into the email service you use, such as Gmail in a browser.</p>
        <p>To: {email}</p>
        <CopyButton label="Copy address" text={email} />
        <CopyButton label="Copy subject" text={draft.subject} />
        <CopyButton label="Copy message" text={draft.text} />
        {formUrl && (
          <p>
            They also take messages through{' '}
            <a href={formUrl} target="_blank" rel="noopener noreferrer">
              their contact form
            </a>
            .
          </p>
        )}
      </details>
    </>
  )
}

/** Copying and opening are separate taps, because browsers can refuse to copy as a new tab takes over. */
function PageRoute({ member, draft }: { member: Member; draft: Draft }) {
  const [copied, setCopied] = useState(false)
  const { route } = member
  if (route.kind === 'email') return null
  const isForm = route.kind === 'form'
  return (
    <>
      <p>
        {isForm
          ? `${titled(member)} takes messages through a form on their website.`
          : `We don't have ${titled(member)}'s contact details yet. Their page on the Parliament website shows an email address or a contact form.`}
      </p>
      <CopyButton label="Copy message" text={draft.text} onDone={() => setCopied(true)} />
      {copied && (
        <>
          <p>Next, open {isForm ? 'the form' : 'their page'}, paste your message, add your details and send it.</p>
          <p>Subject, if they ask for one: {draft.subject}</p>
          <a className="button primary" href={isForm ? route.formUrl : route.profileUrl} target="_blank" rel="noopener noreferrer">
            {isForm ? 'Open contact form' : 'Open their Parliament page'}
          </a>
        </>
      )}
    </>
  )
}

function CopyButton({ label, text, onDone }: { label: string; text: string; onDone?: () => void }) {
  const [result, setResult] = useState<'copied' | 'refused' | null>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setResult('copied')
    } catch {
      setResult('refused')
    }
    onDone?.()
  }

  return (
    <div className="copy">
      <button onClick={copy}>{label}</button> <span role="status">{result === 'copied' && 'Copied ✓'}</span>
      {result === 'refused' && (
        <label>
          Copying was blocked. Select this text and copy it yourself. Message to copy:
          <textarea readOnly rows={8} value={text} onFocus={(event) => event.target.select()} />
        </label>
      )}
    </div>
  )
}
