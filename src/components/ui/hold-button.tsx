'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type PointerEvent,
} from 'react'
import { Button } from '@/components/ui/button'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { cn } from '@/lib/utils'

/** How long it is held. */
const HOLD = 1000
/** With reduced motion it fills in this many steps, and does not move. */
const STEPS = 4
/** How long "Hold to confirm" stays after a press that was too short. */
const HINT = 4000

/** A press that a screen reader makes up. It has no size or no force, and nobody can hold with it. */
const isMadeUp = (e: PointerEvent) =>
  (e.width === 0 && e.height === 0) ||
  (e.pointerType === 'mouse' && e.width === 1 && e.height === 1 && e.pressure === 0)

/**
 * The button for a last step that goes out or cannot be changed back, so nobody takes it by accident.
 * With a mouse, pen or finger it is held until it is full. Letting go, leaving it or Escape stops that. With a key,
 * a screen reader or a switch it is pressed twice, because holding a key needs timing that not everybody has
 * (WCAG 2.1.1). The second press has no time limit, and leaving the button puts it back.
 *
 * Not for Save, Next, search or opening a page. It needs words, so it has no size for an icon alone.
 */
export function HoldButton({
  onConfirm,
  children,
  className,
  disabled,
  size,
  holdText = 'Hold to confirm',
  againText = 'Press again to confirm',
  ...props
}: Omit<
  ComponentProps<typeof Button>,
  | 'onClick'
  | 'asChild'
  | 'type'
  | 'size'
  | 'onPointerDown'
  | 'onPointerUp'
  | 'onPointerLeave'
  | 'onPointerCancel'
  | 'onContextMenu'
  | 'onKeyDown'
  | 'onBlur'
> & {
  onConfirm: () => void
  /** Said after a press that was too short. */
  holdText?: string
  /** Said after the first press of a key or a screen reader. */
  againText?: string
  size?: 'default' | 'xs' | 'sm' | 'lg' | undefined
}) {
  /** How far it is: null when nobody holds it. */
  const [filled, setFilled] = useState<number | null>(null)
  const [hint, setHint] = useState<'hold' | 'again' | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  /** What the click that comes next was made by. */
  const pressedBy = useRef<'pointer' | 'made up' | null>(null)
  /** What was on the screen when they began. The page may show something else by the end. */
  const begun = useRef(onConfirm)

  const stopTimers = () => {
    timers.current.forEach(clearTimeout)
    timers.current = []
  }
  const reset = useCallback(() => {
    stopTimers()
    setFilled(null)
    setHint(null)
  }, [])
  useEffect(() => stopTimers, [])
  // It can be turned off while somebody holds it, and then no letting go is heard.
  useEffect(() => {
    if (disabled) reset()
  }, [disabled, reset])
  const busy = filled !== null || hint === 'again'
  useEffect(() => {
    if (!busy) return
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Only this stops, and not the panel around it as well.
      e.stopPropagation()
      e.preventDefault()
      reset()
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [busy, reset])

  const confirm = () => {
    reset()
    begun.current()
  }
  const start = () => {
    begun.current = onConfirm
    stopTimers()
    setHint(null)
    const still = prefersReducedMotion()
    setFilled(still ? 0 : 1)
    timers.current = Array.from({ length: STEPS }, (_, i) =>
      setTimeout(
        () => (i + 1 === STEPS ? confirm() : still && setFilled((i + 1) / STEPS)),
        (HOLD * (i + 1)) / STEPS,
      ),
    )
  }
  const stop = () => {
    if (filled === null) return
    stopTimers()
    setFilled(null)
    setHint('hold')
    timers.current = [setTimeout(() => setHint(null), HINT)]
  }

  const shown = filled === null ? hint : null
  return (
    <>
      {/* Before the button and not in it: what is inside a button is not read out when it changes. */}
      <span role="status" className="sr-only">
        {shown && (shown === 'again' ? againText : holdText)}
      </span>
      <Button
        {...props}
        {...(size && { size })}
        type="button"
        disabled={disabled}
        className={cn(
          'relative touch-manipulation overflow-hidden select-none [-webkit-touch-callout:none]',
          className,
        )}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          pressedBy.current = isMadeUp(e) ? 'made up' : 'pointer'
          if (pressedBy.current === 'made up') return
          // A finger belongs to what it touched first. Without this, sliding off would not be noticed.
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId)
          start()
        }}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
        // A key that stays down presses the button again and again.
        onKeyDown={(e) => e.repeat && e.key === 'Enter' && e.preventDefault()}
        onBlur={reset}
        onClick={(e) => {
          const byPointer = pressedBy.current === 'pointer' && e.detail > 0
          pressedBy.current = null
          if (byPointer) return
          if (hint === 'again') return confirm()
          begun.current = onConfirm
          stopTimers()
          setHint('again')
        }}
      >
        <span
          aria-hidden
          data-slot="hold-fill"
          className={cn(
            'absolute inset-0 origin-left bg-current opacity-25',
            filled === null ? 'duration-150' : 'ease-linear',
            'transition-transform',
          )}
          style={{
            transform: `scaleX(${filled ?? 0})`,
            ...(filled !== null && { transitionDuration: `${HOLD}ms` }),
          }}
        />
        {/* All in one place, so the button keeps its size. Its own words stay its name when a hint covers them. */}
        <span className="relative grid justify-items-center *:[grid-area:1/1]">
          <span className={cn('flex items-center gap-2', shown && 'opacity-0')}>{children}</span>
          <span className={cn(shown !== 'hold' && 'invisible')}>{holdText}</span>
          <span className={cn(shown !== 'again' && 'invisible')}>{againText}</span>
        </span>
      </Button>
    </>
  )
}
