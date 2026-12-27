import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Credits } from './Credits.tsx'

afterEach(cleanup)

describe('AC7: credits', () => {
  it.each([
    ['the AEC copyright line', /© Commonwealth of Australia \(Australian Electoral Commission\) 2026/],
    ['the AEC disclaimer', /no warranty regarding its accuracy, completeness, currency or suitability for any particular purpose/i],
    ['Parliament', /Parliament of Australia website/],
    ['G-NAF', /G-NAF.*Geoscape Australia/i],
    ['the bundled member list', /OpenAustralia/],
    ['that it is independent', /not run by.*(Parliament|AEC)/i],
  ])('shows %s', (_what, words) => {
    render(<Credits />)
    expect(screen.getByRole('contentinfo')).toHaveTextContent(words)
  })
})
