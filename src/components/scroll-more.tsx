'use client'

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { cn } from '@/lib/utils'

/**
 * Shows that a box goes on to the left or the right, because scrollbars are hidden everywhere. The
 * side with more fades out, and a mouse over the box gets an arrow there. Touch swipes, and the
 * keyboard moves the box by itself, so neither needs the arrow.
 *
 * Put it beside the box that scrolls, in a parent with `group/more relative`.
 */
export function ScrollMore({
  targetRef,
  className = 'from-background',
  start = 0,
}: {
  /** The element that scrolls. */
  targetRef: RefObject<HTMLElement | null>
  /** The color the sides fade into, and their corners. */
  className?: string
  /** The width of a part on the left that stays in place, such as a frozen column. */
  start?: number | string
}) {
  const [more, setMore] = useState({ left: false, right: false })

  useEffect(() => {
    const el = targetRef.current
    if (!el) return
    const measure = () => {
      // One pixel is only rounding, not something to scroll to.
      const left = el.scrollLeft > 1
      const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 1
      setMore((was) => (was.left === left && was.right === right ? was : { left, right }))
    }
    // What is inside can change its width while the box keeps its own.
    const sizes = new ResizeObserver(measure)
    const watch = () => {
      sizes.disconnect()
      sizes.observe(el)
      for (const child of el.children) sizes.observe(child)
    }
    watch()
    const parts = new MutationObserver(watch)
    parts.observe(el, { childList: true })
    el.addEventListener('scroll', measure, { passive: true })
    return () => {
      el.removeEventListener('scroll', measure)
      parts.disconnect()
      sizes.disconnect()
    }
  }, [targetRef])

  const side = (to: 'left' | 'right') => {
    const Icon = to === 'left' ? ChevronLeft : ChevronRight
    return (
      <div
        aria-hidden
        data-more={to}
        style={to === 'left' ? { left: start } : undefined}
        className={cn(
          'pointer-events-none absolute inset-y-0 z-20 flex w-12 items-center py-1 to-transparent print:hidden',
          to === 'left' ? 'left-0 bg-linear-to-r' : 'right-0 justify-end bg-linear-to-l',
          className,
        )}
      >
        <button
          type="button"
          tabIndex={-1}
          // A press here must not take the focus from a field.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const el = targetRef.current
            el?.scrollBy({
              left: (to === 'left' ? -0.8 : 0.8) * el.clientWidth,
              behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            })
          }}
          // A box taller than the screen keeps the arrow in sight.
          className="pointer-events-auto sticky top-4 bottom-[40dvh] mx-1 grid size-6 cursor-pointer place-items-center rounded-full border border-border bg-popover text-muted-foreground opacity-0 shadow-sm transition-opacity group-hover/more:opacity-100 hover:text-foreground pointer-coarse:hidden"
        >
          <Icon className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <>
      {more.left && side('left')}
      {more.right && side('right')}
    </>
  )
}

/** A box that scrolls sideways when its content is wider, and shows when there is more. */
export function ScrollSideways({
  className,
  children,
  ...props
}: ComponentProps<'div'> & { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  return (
    <div className="group/more relative min-w-0">
      <div ref={box} className={cn('overflow-x-auto', className)} {...props}>
        {children}
      </div>
      <ScrollMore targetRef={box} />
    </div>
  )
}
