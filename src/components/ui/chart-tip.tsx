"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const GAP = 6;
/** A chart's heading stands above it. The box may cover that, and nothing higher. */
const HEADING = 56;

/** Centered above the mark. Near an edge it moves only as far as it must to stay inside. */
export function tipPlace(
  mark: { x: number; y: number },
  box: { width: number; height: number },
  chart: number,
  above = HEADING,
  /** Where the mark ends. With it, a box that has no room above the mark goes below it. */
  under?: number,
) {
  const top = mark.y - GAP - box.height;
  return {
    left: Math.max(0, Math.min(mark.x - box.width / 2, chart - box.width)),
    top: under !== undefined && top < -above ? under + GAP : Math.max(-above, top),
  };
}

/**
 * The box a chart shows on hover. Every chart uses this one, so it always stands in the same place: it
 * belongs to the bar or point, never to the mouse. Put it in the chart's own `relative` box, and give
 * the middle of the mark and the top of whatever is written above it.
 */
export function ChartTip({
  id,
  x,
  y,
  above,
  under,
  glide = false,
  className,
  children,
}: {
  /** For the `aria-describedby` of a mark that can have the focus. */
  id?: string;
  /** From the left, in pixels or as a share of the chart, such as "40%". */
  x: number | `${number}%`;
  y: number;
  /** How far above the chart the box may reach. */
  above?: number;
  /** The bottom of the mark: the box goes there when it has no room above. */
  under?: number;
  /** Fades in, and moves along when the next mark is pointed at, where marks stand close together. */
  glide?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Its size is known only once it is drawn. This runs before the browser paints, so it never jumps.
  useLayoutEffect(() => {
    const el = ref.current;
    const chart = el?.offsetParent;
    if (!el || !chart) return;
    const at = tipPlace(
      { x: typeof x === "number" ? x : (parseFloat(x) / 100) * chart.clientWidth, y },
      { width: el.offsetWidth, height: el.offsetHeight },
      chart.clientWidth,
      above,
      under,
    );
    // The first place is where it appears, not somewhere it moves to.
    const first = glide && !el.style.left;
    if (first) el.style.transition = "none";
    el.style.left = `${at.left}px`;
    el.style.top = `${at.top}px`;
    if (first) {
      void el.offsetWidth;
      el.style.transition = "";
    }
  });
  return (
    <div
      ref={ref}
      id={id}
      data-slot="chart-tip"
      className={cn(
        "pointer-events-none absolute top-0 left-0 z-10 w-max",
        glide && 'animate-in transition-[left,top,opacity] duration-150 ease-out fade-in-0 zoom-in-[0.98]', // prettier-ignore
        className,
      )}
    >
      {children}
    </div>
  );
}
