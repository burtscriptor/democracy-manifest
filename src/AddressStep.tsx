import { useEffect, useRef, useState } from 'react'
import type { AddressSuggestion, Division, Representatives } from '../shared/types.ts'
import { STATE_NAMES, STATES } from '../shared/types.ts'
import { isMailOnly, tidyAddress } from './address.ts'
import { ApiError, fetchDivisions, fetchRepresentatives, locateAddress, searchAddresses } from './api.ts'
import { focusHeadingAbove, StepHeading } from './StepHeading.tsx'

export interface AddressStepProps {
  /** `address` is empty when the person picked an electorate without giving one. */
  onFound: (representatives: Representatives, address: string) => void
}

type View =
  | { kind: 'search' }
  | { kind: 'choose'; divisions: Division[]; address: string }
  | { kind: 'pick'; address: string }

const TYPING_PAUSE_MS = 250

export function AddressStep({ onFound }: AddressStepProps) {
  const [view, setView] = useState<View>({ kind: 'search' })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<{ status: number; retry: () => void } | null>(null)

  /** Goes up whenever earlier requests stop mattering, so their answers can be ignored. */
  const latest = useRef(0)

  /**
   * Runs a request, showing progress, and offers to run it again if it fails.
   * The request returns what to do next, which is skipped if the person has moved on.
   */
  async function attempt(request: () => Promise<() => void>) {
    const mine = ++latest.current
    setBusy(true)
    setFailure(null)
    try {
      const next = await request()
      if (mine === latest.current) next()
    } catch (error) {
      if (mine === latest.current) setFailure({ status: statusOf(error), retry: () => void attempt(request) })
    } finally {
      if (mine === latest.current) setBusy(false)
    }
  }

  function changeView(next: View) {
    latest.current++
    setBusy(false)
    setFailure(null)
    setView(next)
  }

  const find = async (division: Division, address: string) => {
    const found = await fetchRepresentatives(division.name)
    return () => onFound(found, address)
  }

  const show = (division: Division, address: string) => attempt(() => find(division, address))

  const choose = (suggestion: AddressSuggestion) =>
    attempt(async () => {
      const { match } = await locateAddress(suggestion.id)
      const address = tidyAddress(suggestion.label)
      if (match.kind === 'matched') return find(match.division, address)
      if (match.kind === 'near-boundary') return () => changeView({ kind: 'choose', divisions: match.divisions, address })
      return () => changeView({ kind: 'pick', address })
    })

  const progress = (
    <>
      {busy && <p role="status">Finding your representatives…</p>}
      {failure && <Failure {...failure} />}
    </>
  )

  if (view.kind === 'choose') {
    return (
      <section key="choose">
        <StepHeading>Which electorate are you in?</StepHeading>
        <p>
          {view.address} sits near a boundary, so it could be in any of these. If you're not sure,{' '}
          <a href="https://electorate.aec.gov.au/" target="_blank" rel="noopener noreferrer">
            look it up with the AEC
          </a>
          .
        </p>
        <div className="stack">
          {view.divisions.map((division) => (
            <button key={division.name} className="choice" disabled={busy} onClick={() => show(division, view.address)}>
              {division.name}
            </button>
          ))}
        </div>
        {progress}
        <button className="quiet" onClick={() => changeView({ kind: 'search' })}>
          Try a different address
        </button>
      </section>
    )
  }

  if (view.kind === 'pick') {
    return (
      <section key="pick">
        <StepHeading>Pick your electorate</StepHeading>
        {view.address && <p>We couldn't place that address exactly, so we won't guess. Choose your electorate instead.</p>}
        <ElectoratePicker busy={busy} onPick={(division) => show(division, view.address)} />
        {progress}
        <button className="quiet" onClick={() => changeView({ kind: 'search' })}>
          Search by address instead
        </button>
      </section>
    )
  }

  return (
    <section>
      <StepHeading>Where do you live?</StepHeading>
      <p>We use your home address to find who represents you. It isn't stored.</p>
      <AddressSearch busy={busy} onChoose={choose} />
      {progress}
      <button className="quiet" onClick={() => changeView({ kind: 'pick', address: '' })}>
        Pick my electorate from a list instead
      </button>
    </section>
  )
}

function AddressSearch({ busy, onChoose }: { busy: boolean; onChoose: (suggestion: AddressSuggestion) => void }) {
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<AddressSuggestion[] | null>(null)
  const [failedStatus, setFailedStatus] = useState<number | null>(null)
  const [tries, setTries] = useState(0)
  const wanted = query.trim()
  const mailOnly = isMailOnly(wanted)

  useEffect(() => {
    setSuggestions(null)
    setFailedStatus(null)
    if (wanted.length < 3 || mailOnly) return
    const stale = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const found = await searchAddresses(wanted, stale.signal)
        if (!stale.signal.aborted) setSuggestions(found)
      } catch (error) {
        if (!stale.signal.aborted) setFailedStatus(statusOf(error))
      }
    }, TYPING_PAUSE_MS)
    return () => {
      clearTimeout(timer)
      stale.abort()
    }
  }, [wanted, mailOnly, tries])

  return (
    <>
      <label htmlFor="address">Street address</label>
      <input
        id="address"
        type="text"
        autoComplete="street-address"
        placeholder="Start typing, then choose from the list"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div aria-live="polite">
        {mailOnly && (
          <p className="notice">
            Enter the address where you live. PO boxes can't be matched to an electorate, because your representatives depend on where
            you live and not where you get mail.
          </p>
        )}
        {suggestions?.length === 0 && (
          <p className="notice">
            We couldn't find that address. Check the spelling or try a neighbour's street number, since new streets can take a few months to
            appear. You can also pick your electorate from a list.
          </p>
        )}
        {suggestions && suggestions.length > 0 && <p className="hint">Choose your address:</p>}
      </div>
      {suggestions && suggestions.length > 0 && (
        <ul className="suggestions">
          {suggestions.map((suggestion) => (
            <li key={suggestion.id}>
              <button className="choice" disabled={busy} onClick={() => onChoose(suggestion)}>
                {tidyAddress(suggestion.label)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {failedStatus !== null && <Failure status={failedStatus} retry={() => setTries(tries + 1)} />}
    </>
  )
}

function ElectoratePicker({ busy, onPick }: { busy: boolean; onPick: (division: Division) => void }) {
  const [divisions, setDivisions] = useState<Division[] | null>(null)
  const [failedStatus, setFailedStatus] = useState<number | null>(null)
  const [tries, setTries] = useState(0)
  const [state, setState] = useState('')
  const [name, setName] = useState('')

  useEffect(() => {
    let stale = false
    setFailedStatus(null)
    fetchDivisions().then(
      (found) => !stale && setDivisions(found),
      (error) => !stale && setFailedStatus(statusOf(error)),
    )
    return () => {
      stale = true
    }
  }, [tries])

  if (failedStatus !== null) return <Failure status={failedStatus} retry={() => setTries(tries + 1)} />
  if (!divisions) return <p role="status">Loading electorates…</p>

  const chosen = divisions.find((d) => d.name === name)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (chosen) onPick(chosen)
      }}
    >
      <label htmlFor="state">State or territory</label>
      <select
        id="state"
        value={state}
        onChange={(event) => {
          setState(event.target.value)
          setName('')
        }}
      >
        <option value="">Choose one</option>
        {STATES.map((s) => (
          <option key={s} value={s}>
            {STATE_NAMES[s]}
          </option>
        ))}
      </select>
      <label htmlFor="electorate">Electorate</label>
      <select id="electorate" value={name} disabled={!state} onChange={(event) => setName(event.target.value)}>
        <option value="">Choose one</option>
        {divisions
          .filter((d) => d.state === state)
          .map((d) => (
            <option key={d.name}>{d.name}</option>
          ))}
      </select>
      <button className="primary" disabled={!chosen || busy}>
        Find my representatives
      </button>
    </form>
  )
}

function Failure({ status, retry }: { status: number; retry: () => void }) {
  return (
    <div role="alert" className="notice">
      <p>{explain(status)} What you entered is still here.</p>
      <button
        type="button"
        onClick={(event) => {
          focusHeadingAbove(event.currentTarget)
          retry()
        }}
      >
        Try again
      </button>
    </div>
  )
}

function explain(status: number): string {
  if (status === 0) return "We couldn't connect. Check your internet connection."
  if (status === 429) return 'There have been a lot of searches from your connection. Wait a few minutes.'
  return "The lookup isn't working right now. If this keeps happening, pick your electorate from a list instead."
}

const statusOf = (error: unknown): number => (error instanceof ApiError ? error.status : 500)
