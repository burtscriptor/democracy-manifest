import { useEffect, useRef, type ReactNode } from 'react'

/** Takes focus when a step opens, so keyboard and screen reader users land on it. */
export function StepHeading({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <h1 ref={heading} tabIndex={-1}>
      {children}
    </h1>
  )
}
