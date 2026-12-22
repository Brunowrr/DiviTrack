import { useEffect, useRef, useState } from 'react'
import { formatBRL } from '../lib/money'

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function AnimatedMoney({ value }: { value: number }) {
  const reduced = prefersReducedMotion()
  const [display, setDisplay] = useState(value)
  const displayRef = useRef(value)

  useEffect(() => {
    displayRef.current = display
  }, [display])

  useEffect(() => {
    if (reduced) return

    const start = displayRef.current
    const delta = value - start
    const startedAt = performance.now()
    let frame = 0

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / 520)
      const eased = 1 - (1 - progress) ** 3
      setDisplay(start + delta * eased)
      if (progress < 1) frame = window.requestAnimationFrame(tick)
    }

    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [reduced, value])

  return <>{formatBRL(reduced ? value : display)}</>
}
