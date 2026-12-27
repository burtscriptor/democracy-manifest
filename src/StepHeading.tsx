import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Takes focus when a step opens, so keyboard and screen reader users land on it.
 * Views that replace each other inside one step need different `key`s, or React keeps this heading and focus stays put.
 */
export function StepHeading({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <h1 ref={heading} tabIndex={-1}>
      {children}
    </h1>
  )
}

/**
 * Call from a button that is about to disappear. Moves to the heading above it,
 * because browsers otherwise drop focus back to the top of the page.
 */
export function focusHeadingAbove(button: Element): void {
  button.closest('article, section')?.querySelector<HTMLElement>('h1, h2')?.focus()
}
