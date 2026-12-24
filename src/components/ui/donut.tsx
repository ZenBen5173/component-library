"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export type DonutPart = {
  key: string;
  label: string;
  value: number;
  /** Any CSS color. */
  color: string;
  /** A second value beside the first, such as the amount. */
  detail?: string;
};

const SHORT = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const LONG = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const R = 84;
const ROUND = 2 * Math.PI * R;

const shareOf = (value: number, total: number) => {
  const share = total ? (value / total) * 100 : 0;
  return share > 0 && share < 0.5 ? "<1%" : `${Math.round(share)}%`;
};

/**
 * Parts of one whole, with their names, values and shares beside it. The one donut of Gustflow: the
 * chart of a table draws with it, and so does a screen that splits its records by status.
 */
export function Donut({
  parts,
  title,
  name = "in all",
  picked = null,
  onPick,
  className,
}: {
  parts: DonutPart[];
  /** What it shows, for a screen reader. */
  title: string;
  /** What the total in the middle counts. */
  name?: string;
  /** The part that was picked: the others step back. */
  picked?: string | null;
  /** Makes every part a button. */
  onPick?: (key: string) => void;
  className?: string;
}) {
  const [over, setOver] = useState<string | null>(null);
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const detailed = parts.some((p) => p.detail !== undefined);
  const chosen = parts.find((p) => p.key === picked);
  const said = parts.find((p) => p.key === over) ?? chosen;
  const faded = (p: DonutPart) => !!chosen && p !== chosen && p.key !== over;
  const starts = parts.map(
    (_, i) => (parts.slice(0, i).reduce((sum, p) => sum + p.value, 0) / (total || 1)) * ROUND,
  );
  return (
    <div
      className={cn("flex flex-wrap items-center justify-center gap-x-10 gap-y-4 py-2", className)}
      onPointerLeave={() => setOver(null)}
    >
      <svg role="img" aria-label={title} viewBox="-110 -110 220 220" className="size-56 shrink-0">
        {total === 0 && <circle r={R} fill="none" stroke="var(--border)" strokeWidth={28} />}
        {parts.map((p, i) => {
          const long = (p.value / (total || 1)) * ROUND;
          // Two pixels of the ground between slices, unless there is only one.
          const gap = long >= ROUND ? 0 : Math.min(2, long / 2);
          return long ? (
            <circle
              key={p.key}
              data-part={p.key}
              r={R}
              fill="none"
              stroke={p.color}
              strokeWidth={over === p.key ? 34 : 28}
              strokeDasharray={`${long - gap} ${ROUND - long + gap}`}
              strokeDashoffset={-starts[i]!}
              transform="rotate(-90)"
              className={cn(
                "transition-[stroke-width,opacity]",
                onPick && "cursor-pointer",
                faded(p) && "opacity-25",
              )}
              onPointerEnter={() => setOver(p.key)}
              onClick={() => onPick?.(p.key)}
            />
          ) : null;
        })}
        <text textAnchor="middle" y={4} className="fill-foreground text-2xl font-semibold">
          {SHORT.format(said ? said.value : total)}
        </text>
        <text textAnchor="middle" y={22} className="fill-muted-foreground text-[11px]">
          {said ? said.label.slice(0, 20) : name}
        </text>
      </svg>
      <ul
        className={cn(
          "grid max-w-full min-w-48 gap-y-0.5 text-sm",
          detailed
            ? "grid-cols-[auto_minmax(0,1fr)_auto_auto_auto]"
            : "grid-cols-[auto_minmax(0,1fr)_auto_auto]",
        )}
      >
        {parts.map((p) => {
          const row = (
            <>
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-[3px]"
                style={{ background: p.color }}
              />
              <span className="max-w-40 truncate text-left">{p.label}</span>
              <span className="pl-4 text-right tabular-nums">{LONG.format(p.value)}</span>
              {detailed && <span className="pl-3 text-right tabular-nums">{p.detail}</span>}
              <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
                {shareOf(p.value, total)}
              </span>
            </>
          );
          const look = cn(
            "col-span-full grid grid-cols-subgrid items-center gap-x-2 rounded-md px-2 py-1",
            (over === p.key || p === chosen) && "bg-accent/60",
          );
          return (
            <li key={p.key} className="contents" onPointerEnter={() => setOver(p.key)}>
              {onPick ? (
                <button
                  type="button"
                  aria-pressed={chosen ? p === chosen : undefined}
                  onClick={() => onPick(p.key)}
                  className={cn(
                    look,
                    "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  )}
                >
                  {row}
                </button>
              ) : (
                <span className={look}>{row}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
