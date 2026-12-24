"use client";

import { useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayKey, move, periodName } from "../dates";
import type { Scale } from "../types";

const onFocus = (changed: () => void) => {
  window.addEventListener("focus", changed);
  return () => window.removeEventListener("focus", changed);
};

/** Today as YYYY-MM-DD. null while the server draws: only the person's own browser knows their day. */
export const useToday = () =>
  useSyncExternalStore(
    onFocus,
    () => dayKey(new Date()),
    () => null,
  );

const SCALE_NAMES: Record<Scale, string> = {
  week: "Week",
  month: "Month",
  quarter: "Quarter",
  year: "Year",
};
const BUTTON =
  "grid h-8 place-items-center rounded-md px-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

/** The row above a calendar or timeline: which period it shows, and how long that is. */
export function PeriodBar({
  day,
  today,
  scale,
  scales,
  onMove,
  onScale,
}: {
  day: string;
  today: string;
  scale: Scale;
  scales: Scale[];
  onMove: (day: string) => void;
  onScale: (scale: Scale) => void;
}) {
  const name = SCALE_NAMES[scale].toLowerCase();
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-1 gap-y-2">
      <h3 aria-live="polite" className="mr-auto pl-1 text-sm font-semibold">
        {periodName(day, scale)}
      </h3>
      <div className="flex items-center">
        <button
          type="button"
          aria-label={`The ${name} before`}
          onClick={() => onMove(move(day, scale, -1))}
          className={BUTTON}
        >
          <ChevronLeft className="size-4" />
        </button>
        <button type="button" onClick={() => onMove(today)} className={BUTTON}>
          Today
        </button>
        <button
          type="button"
          aria-label={`The next ${name}`}
          onClick={() => onMove(move(day, scale, 1))}
          className={BUTTON}
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div role="group" aria-label="Show" className="flex gap-0.5">
        {scales.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === scale}
            onClick={() => onScale(s)}
            className={cn(
              "h-8 rounded-md px-2.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              s === scale
                ? "bg-accent font-medium text-foreground"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            {SCALE_NAMES[s]}
          </button>
        ))}
      </div>
    </div>
  );
}
