import { useState } from 'react'
import type { Representatives } from '../shared/types.ts'
import { AddressStep } from './AddressStep.tsx'
import { ConcernStep } from './ConcernStep.tsx'
import { Credits } from './Credits.tsx'
import { resign, type Concern, type Draft } from './message.ts'
import { RepresentativesStep } from './RepresentativesStep.tsx'
import { ReviewStep } from './ReviewStep.tsx'
import { SendStep } from './SendStep.tsx'
import { StepHeading } from './StepHeading.tsx'

const STEPS = ['address', 'representatives', 'concern', 'review', 'send'] as const
type Step = 'start' | (typeof STEPS)[number]

/** Everything the person has entered. It lives in memory only and goes when the page closes. */
interface Session {
  step: Step
  address: string
  representatives: Representatives | null
  chosen: string[] | null
  concern: Concern | null
  drafts: Record<string, Draft>
  sent: string[]
}

const EMPTY: Session = { step: 'start', address: '', representatives: null, chosen: null, concern: null, drafts: {}, sent: [] }

export function App() {
  const [session, setSession] = useState(EMPTY)
  const { step, address, representatives, chosen, concern, drafts, sent } = session
  const update = (change: Partial<Session>) => setSession((current) => ({ ...current, ...change }))

  const everyone = representatives ? [representatives.houseMember, ...representatives.senators].filter((m) => m !== null) : []
  const recipients = everyone.filter((m) => chosen?.includes(m.phid))

  /** Drafts are kept while they still match what the person wrote. The AI never saw the name or address. */
  function keepConcern(next: Concern, nextStep: Step) {
    if (concern && next.text === concern.text && next.ask === concern.ask) {
      const signed = Object.entries(drafts).map(([phid, draft]) => [phid, resign(draft, concern, next)])
      update({ step: nextStep, concern: next, drafts: Object.fromEntries(signed) })
    } else {
      update({ step: nextStep, concern: next, drafts: {}, sent: [] })
    }
  }

  function restart() {
    const unsent = recipients.length - recipients.filter((m) => sent.includes(m.phid)).length
    if (unsent > 0 && !window.confirm("Some messages aren't marked as sent. Clear them and start again?")) return
    setSession(EMPTY)
  }

  return (
    <>
      <main>
        {step === 'start' && (
          <section>
            <StepHeading>Tell your politicians what matters to you</StepHeading>
            <p>Write to your federal MP and senators in a few minutes. Your message goes from your own email.</p>
            <ul className="promises">
              <li>No account needed</li>
              <li>Your address is used to find your representatives, then discarded</li>
              <li>You check every word, and you send it yourself</li>
            </ul>
            <button className="primary" onClick={() => update({ step: 'address' })}>
              Get started
            </button>
          </section>
        )}
        {step !== 'start' && (
          <p className="progress">
            Step {STEPS.indexOf(step) + 1} of {STEPS.length}
          </p>
        )}
        {step === 'address' && (
          <AddressStep
            onFound={(found, foundAddress) =>
              setSession({
                ...EMPTY,
                step: 'representatives',
                representatives: found,
                address: foundAddress,
                concern: concern && { ...concern, address: foundAddress },
              })
            }
          />
        )}
        {step === 'representatives' && representatives && (
          <RepresentativesStep
            representatives={representatives}
            chosen={chosen}
            onNext={(phids) => update({ step: 'concern', chosen: phids })}
            onBack={() => update({ step: 'address' })}
          />
        )}
        {step === 'concern' && (
          <ConcernStep
            initial={concern ?? { text: '', ask: '', name: '', address }}
            knownAddress={address}
            onNext={(next) => keepConcern(next, 'review')}
            onBack={(unfinished) => keepConcern(unfinished, 'representatives')}
          />
        )}
        {step === 'review' && concern && (
          <ReviewStep
            recipients={recipients}
            concern={concern}
            drafts={drafts}
            onDraft={(phid, draft) => setSession((current) => ({ ...current, drafts: { ...current.drafts, [phid]: draft } }))}
            onNext={() => update({ step: 'send' })}
            onBack={() => update({ step: 'concern' })}
          />
        )}
        {step === 'send' && (
          <SendStep
            messages={recipients.flatMap((member) => (drafts[member.phid] ? [{ member, draft: drafts[member.phid]! }] : []))}
            sent={sent}
            onSent={(phid) => setSession((current) => ({ ...current, sent: [...current.sent, phid] }))}
            onBack={() => update({ step: 'review' })}
            onRestart={restart}
          />
        )}
      </main>
      <Credits />
    </>
  )
}
