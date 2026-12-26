"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayKey, move, periodName } from "../dates";
import type { Scale } from "../types";

const onFocus = (changed: () => void) => {
  window.addEventListener("focus", changed);
  return () => window.removeEventListener("focus", changed);
};

/**
 * Today as YYYY-MM-DD. null while the server draws: only the person's own browser knows their day. Also null
 * while it is not `needed`, because learning the day draws the whole table a second time.
 */
export const useToday = (needed: boolean) =>
  useSyncExternalStore(
    onFocus,
    () => (needed ? dayKey(new Date()) : null),
    () => null,
  );

const SCALE_NAMES: Record<Scale, string> = {
  week: "Week",
  month: "Month",
  quarter: "Quarter",
  year: "Year",
};
const STEP =
  "grid h-full place-items-center text-xs font-medium text-muted-foreground outline-none transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/**
 * The row above a calendar or timeline. Left: which time it shows. Right: how much of it. The arrows come
 * before the date, so they stay under the mouse while the date gets longer or shorter.
 */
export function PeriodBar({
  day,
  today,
  scale,
  scales,
  onMove,
  onScale,
  title,
  titled = false,
}: {
  day: string;
  today: string;
  scale: Scale;
  scales: Scale[];
  onMove: (day: string) => void;
  onScale: (scale: Scale) => void;
  /** What is shown, when that is not the period itself. */
  title?: string;
  /** The headings below already say it: then it is only read out, not shown a second time. */
  titled?: boolean;
}) {
  const name = SCALE_NAMES[scale].toLowerCase();
  // The ground of the chosen length slides to the next one.
  const group = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const on = group.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    const el = ground.current;
    if (!on || !el) return;
    const first = !el.style.width;
    if (first) el.style.transition = "none";
    el.style.width = `${on.offsetWidth}px`;
    el.style.translate = `${on.offsetLeft}px`;
    if (first) {
      void el.offsetWidth;
      el.style.transition = "";
    }
  }, [scale]);
  const here = day === today;
  const shown = title ?? periodName(day, scale);
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="mr-auto flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex h-8 divide-x divide-border overflow-hidden rounded-lg border border-border">
          <button
            type="button"
            aria-label={`The ${name} before`}
            onClick={() => onMove(move(day, scale, -1))}
            className={cn(STEP, "w-8")}
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            aria-disabled={here}
            onClick={() => !here && onMove(today)}
            className={cn(STEP, "px-3", here && "pointer-events-none opacity-50")}
          >
            Today
          </button>
          <button
            type="button"
            aria-label={`The next ${name}`}
            onClick={() => onMove(move(day, scale, 1))}
            className={cn(STEP, "w-8")}
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        <h3
          aria-live="polite"
          className={cn(
            "font-sans text-sm font-medium tracking-normal tabular-nums",
            titled && "sr-only",
          )}
        >
          <span key={shown} className="inline-block animate-in duration-200 fade-in-0">
            {shown}
          </span>
        </h3>
      </div>
      <div
        ref={group}
        role="group"
        aria-label="Show"
        className="relative flex h-8 rounded-lg bg-muted p-0.5"
      >
        <span
          ref={ground}
          aria-hidden
          className="absolute inset-y-0.5 left-0 rounded-md bg-background shadow-sm transition-[translate,width] duration-200 ease-out dark:bg-input/60"
        />
        {scales.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === scale}
            onClick={() => onScale(s)}
            className={cn(
              "relative h-full rounded-md px-2.5 text-xs font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring",
              s === scale ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {SCALE_NAMES[s]}
          </button>
        ))}
      </div>
    </div>
  );
}
