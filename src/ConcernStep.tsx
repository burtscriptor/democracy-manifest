import { useState } from 'react'
import type { Concern } from './message.ts'
import { StepHeading } from './StepHeading.tsx'

export interface ConcernStepProps {
  initial: Concern
  /** The address found in step 1, to offer again after the person has left it out. */
  knownAddress?: string
  onNext: (concern: Concern) => void
  onBack: (concern: Concern) => void
}

/** Fewer than this and the AI has nothing personal to work with. */
const FEWEST_WORDS = 20

export function ConcernStep({ initial, knownAddress = '', onNext, onBack }: ConcernStepProps) {
  const [text, setText] = useState(initial.text)
  const [ask, setAsk] = useState(initial.ask)
  const [name, setName] = useState(initial.name)
  const [address, setAddress] = useState(initial.address || knownAddress)
  const [includeAddress, setIncludeAddress] = useState(initial.address !== '')
  const [checked, setChecked] = useState(false)

  const tooShort = checked && text.trim().split(/\s+/).length < FEWEST_WORDS
  const noName = checked && !name.trim()
  const concern: Concern = { text: text.trim(), ask: ask.trim(), name: name.trim(), address: includeAddress ? address.trim() : '' }

  return (
    <section>
      <StepHeading>Say it in your own words</StepHeading>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          setChecked(true)
          if (concern.text.split(/\s+/).length >= FEWEST_WORDS && concern.name) onNext(concern)
        }}
      >
        <label htmlFor="concern">What's on your mind?</label>
        <p id="concern-hint" className="hint">
          Try: what's happening, how it affects you, and since when. Real details make a message much harder to ignore.
        </p>
        <textarea
          id="concern"
          rows={7}
          maxLength={5000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={tooShort}
          aria-describedby={tooShort ? 'concern-error' : 'concern-hint'}
        />
        {tooShort && (
          <p id="concern-error" role="alert" className="error">
            Add a sentence or two more. Say what's happening and why it matters to you.
          </p>
        )}

        <label htmlFor="ask">What would you like them to do? (optional)</label>
        <input id="ask" type="text" maxLength={1000} value={ask} onChange={(event) => setAsk(event.target.value)} />

        <label htmlFor="name">Your name</label>
        <input
          id="name"
          type="text"
          autoComplete="name"
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={noName}
          aria-describedby={noName ? 'name-error' : undefined}
        />
        {noName && (
          <p id="name-error" role="alert" className="error">
            Add your name to sign the message.
          </p>
        )}

        <label className="check">
          <input type="checkbox" checked={includeAddress} onChange={(event) => setIncludeAddress(event.target.checked)} />
          Include my address, so they know I live in their area
        </label>
        {includeAddress && (
          <>
            <label htmlFor="sign-off-address">Address to include</label>
            <input
              id="sign-off-address"
              type="text"
              autoComplete="street-address"
              maxLength={200}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          </>
        )}

        <p className="hint">
          What you write about your concern is sent to an AI service to draft the message. Your name and address aren't, and we don't keep any
          of it.
        </p>
        <div className="actions">
          <button type="button" className="quiet" onClick={() => onBack(concern)}>
            Back
          </button>
          <button className="primary">Draft my message</button>
        </div>
      </form>
    </section>
  )
}
