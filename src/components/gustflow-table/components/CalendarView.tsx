"use client";

/**
 * The rows on a calendar, each on the day of one date column (ADR 0073). A wide screen shows the
 * names in the days; a phone shows how many, and the chosen day's rows below.
 */
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { calendarOf, dayOf, daysOf, nameDay } from "../dates";
import type { Row } from "../rows";
import type { ColumnDef, Scale } from "../types";
import { PeriodBar } from "./periods";
import { ListView, type CardDef } from "./Views";

const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const IN_A_DAY = { month: 3, week: 14 };
const plural = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "row" : "rows"}`;

export function CalendarView({
  rows,
  columns,
  titleCol,
  dateCol,
  shown,
  def,
  rowId,
  onOpen,
  day,
  today,
  scale: chosen,
  onMove,
  onScale,
  onShown,
  note,
}: {
  rows: Row[];
  columns: ColumnDef[];
  titleCol?: ColumnDef;
  dateCol: ColumnDef;
  shown: Set<string>;
  def?: CardDef;
  rowId: (r: Row) => string;
  onOpen?: (r: Row) => void;
  day: string;
  today: string;
  scale: Scale;
  onMove: (day: string) => void;
  onScale: (scale: Scale) => void;
  /** Told how many rows are in the time on screen. */
  onShown: (rows: number) => void;
  /** Said below, about rows that are not here. */
  note?: string;
}) {
  const scale = chosen === "week" ? "week" : "month";
  const [picked, setPicked] = useState<string | "none" | null>(null);
  const byDay = useMemo(() => {
    const days = new Map<string, Row[]>();
    for (const row of rows) {
      const at = dayOf(row, dateCol) ?? "none";
      const known = days.get(at);
      if (known) known.push(row);
      else days.set(at, [row]);
    }
    return days;
  }, [rows, dateCol]);
  const days = daysOf(calendarOf(day, scale));
  const here = days.reduce((n, d) => n + (byDay.get(d)?.length ?? 0), 0);
  useEffect(() => onShown(here), [onShown, here]);
  const month = day.slice(0, 7);
  const none = byDay.get("none");
  // A day that is no longer on screen is no longer chosen.
  const open = picked === "none" ? picked : days.includes(picked ?? "") ? picked : null;
  const list = open ? (byDay.get(open) ?? []) : [];
  const nameOf = (r: Row) => String(titleCol ? (r[titleCol.key] ?? "") : "") || "Untitled";

  return (
    <div>
      <PeriodBar
        day={day}
        today={today}
        scale={scale}
        scales={["week", "month"]}
        onMove={onMove}
        onScale={onScale}
      />
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div aria-hidden className="grid grid-cols-7 border-b border-border bg-muted/60">
          {NAMES.map((n) => (
            <span
              key={n}
              className="px-2 py-1.5 text-center text-xs text-muted-foreground sm:text-left"
            >
              {n}
            </span>
          ))}
        </div>
        <ol aria-label={`Rows by ${dateCol.label}`} className="grid grid-cols-7">
          {days.map((d, i) => {
            const all = byDay.get(d) ?? [];
            const fits = all.length > IN_A_DAY[scale] ? IN_A_DAY[scale] - 1 : all.length;
            const outside = scale === "month" && !d.startsWith(month);
            return (
              <li
                key={d}
                className={cn(
                  "relative flex min-w-0 flex-col gap-1 border-border p-1 sm:p-1.5",
                  scale === "month" ? "min-h-14 sm:min-h-28" : "min-h-14 sm:min-h-96",
                  i % 7 !== 0 && "border-l",
                  i > 6 && "border-t",
                  outside && "bg-muted/40",
                  open === d && "bg-accent",
                )}
              >
                {/* On a phone the whole day is the button; on a wide screen only its number is. */}
                <button
                  type="button"
                  aria-pressed={open === d}
                  onClick={() => setPicked(open === d ? null : d)}
                  className="flex flex-col items-center gap-1 rounded outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring sm:items-start"
                >
                  <span className="sr-only">
                    {`${nameDay(d)}${d === today ? ", today" : ""}, ${plural(all.length)}`}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs tabular-nums",
                      d === today
                        ? "bg-gold-solid font-semibold text-on-gold"
                        : outside
                          ? "text-muted-foreground"
                          : "text-foreground",
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  {all.length > 0 && (
                    <span
                      aria-hidden
                      className="rounded-full bg-muted px-1.5 text-[11px] font-medium tabular-nums sm:hidden"
                    >
                      {all.length}
                    </span>
                  )}
                </button>
                {all.slice(0, fits).map((r, n) => (
                  <button
                    key={rowId(r) || n}
                    type="button"
                    title={nameOf(r)}
                    onClick={() => onOpen?.(r)}
                    className="relative hidden w-full min-w-0 items-center gap-1.5 rounded border border-border bg-background px-1.5 py-0.5 text-left text-xs outline-none transition-colors hover:border-input hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring sm:flex"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        def?.alert?.(r) ? "bg-red-500" : "bg-muted-foreground/50",
                      )}
                    />
                    <span className="truncate">{nameOf(r)}</span>
                  </button>
                ))}
                {all.length > fits && (
                  <span
                    aria-hidden
                    className="hidden px-1.5 text-xs text-muted-foreground tabular-nums sm:block"
                  >
                    {all.length - fits} more
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      {none && open !== "none" && (
        <button
          type="button"
          onClick={() => setPicked("none")}
          className="mt-2 px-1 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          {plural(none.length)} without a date
        </button>
      )}
      {note && <p className="mt-2 px-1 text-xs text-muted-foreground">{note}</p>}
      {open && (
        <section className="mt-4 space-y-2" aria-label="The chosen day">
          <h4 className="px-1 text-sm font-medium">
            {open === "none" ? `No ${dateCol.label}` : nameDay(open)}
            <span className="ml-2 font-normal text-muted-foreground">{plural(list.length)}</span>
          </h4>
          {list.length > 0 && (
            <ListView
              key={open}
              {...{ rows: list, columns, titleCol, shown, def, rowId, onOpen }}
            />
          )}
        </section>
      )}
    </div>
  );
}
