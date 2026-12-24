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
) {
  return {
    left: Math.max(0, Math.min(mark.x - box.width / 2, chart - box.width)),
    top: Math.max(-above, mark.y - GAP - box.height),
  };
}

/**
 * The box a chart shows on hover. Every chart uses this one, so it always stands in the same place: it
 * belongs to the bar or point, never to the mouse. Put it in the chart's own `relative` box, and give
 * the middle of the mark and the top of whatever is written above it.
 */
export function ChartTip({
  x,
  y,
  above,
  className,
  children,
}: {
  /** From the left, in pixels or as a share of the chart, such as "40%". */
  x: number | `${number}%`;
  y: number;
  /** How far above the chart the box may reach. */
  above?: number;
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
    );
    el.style.left = `${at.left}px`;
    el.style.top = `${at.top}px`;
  });
  return (
    <div
      ref={ref}
      data-slot="chart-tip"
      className={cn("pointer-events-none absolute top-0 left-0 z-10 w-max", className)}
    >
      {children}
    </div>
  );
}
