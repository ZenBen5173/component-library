"use client";

/**
 * The rows on a timeline (ADR 0073): one line each, with a bar from one date to another. It shows one
 * period at a time, so it fits the screen; a row outside the period has an arrow that goes there.
 */
import { useEffect, useMemo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowLeft, ArrowRight, ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayIn, daysBetween, nameDay, periodOf, ticksOf } from "../dates";
import { itemsOf, type Row, type RowGroup } from "../rows";
import type { ColumnDef, Scale } from "../types";
import { PeriodBar } from "./periods";
import { BOX_HEIGHT, FIRST_SCREEN } from "./TableBody";
import type { CardDef } from "./Views";

const LINE = 38;
const NAMES = "w-32 shrink-0 border-r border-border sm:w-64";

export function TimelineView({
  rows,
  titleCol,
  startCol,
  endCol,
  groups,
  groupLabels,
  collapsed,
  onToggleGroup,
  def,
  rowId,
  onOpen,
  day,
  today,
  scale,
  onMove,
  onScale,
  more = false,
  onEnd,
}: {
  rows: Row[];
  titleCol?: ColumnDef;
  startCol: ColumnDef;
  endCol?: ColumnDef;
  groups: RowGroup[] | null;
  groupLabels: string[];
  collapsed: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  def?: CardDef;
  rowId: (r: Row) => string;
  onOpen?: (r: Row) => void;
  day: string;
  today: string;
  scale: Scale;
  onMove: (day: string) => void;
  onScale: (scale: Scale) => void;
  more?: boolean;
  onEnd?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const items = useMemo(
    () => itemsOf(rows, groups, collapsed, rowId),
    [rows, groups, collapsed, rowId],
  );
  const virtual = useVirtualizer({
    count: items.length,
    getScrollElement: () => box.current,
    estimateSize: () => LINE,
    getItemKey: (i) => items[i]?.key ?? i,
    overscan: 8,
    initialRect: FIRST_SCREEN,
    useFlushSync: false,
  });
  const drawn = virtual.getVirtualItems();
  const nearEnd = more && collapsed.size === 0 && (drawn.at(-1)?.index ?? 0) >= items.length - 40;
  const askMore = useRef(onEnd);
  useEffect(() => {
    askMore.current = onEnd;
  });
  const canAsk = !!onEnd;
  useEffect(() => {
    if (nearEnd && canAsk) askMore.current?.();
  }, [nearEnd, canAsk, items.length]);

  const { from, to } = periodOf(day, scale);
  const length = daysBetween(from, to) + 1;
  /** Where a day starts, in percent of the period. */
  const at = (d: string) => (daysBetween(from, d) / length) * 100;
  const ticks = ticksOf(day, scale);
  const nameOf = (r: Row) => String(titleCol ? (r[titleCol.key] ?? "") : "") || "Untitled";

  const bar = (r: Row) => {
    const start = dayIn(r[startCol.key]);
    if (!start) return <span className="px-2 text-xs text-muted-foreground">No date</span>;
    const asked = endCol && dayIn(r[endCol.key]);
    // An end before the start is a mistake in the row: only its start is sure.
    const end = asked && asked > start ? asked : start;
    const said = end === start ? nameDay(start, 'd MMM yyyy') : `${nameDay(start, 'd MMM yyyy')} to ${nameDay(end, 'd MMM yyyy')}`; // prettier-ignore
    if (end < from || start > to) {
      const before = end < from;
      const there = before ? end : start;
      return (
        <button
          type="button"
          onClick={() => onMove(there)}
          aria-label={`Go to ${nameOf(r)}, ${said}`}
          className={cn(
            "absolute inset-y-1 flex items-center gap-1 rounded bg-card px-1.5 text-xs text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
            before ? "left-1" : "right-1",
          )}
        >
          {before && <ArrowLeft className="size-3" />}
          {nameDay(there, "d MMM yyyy")}
          {!before && <ArrowRight className="size-3" />}
        </button>
      );
    }
    const left = Math.max(0, at(start));
    const right = Math.min(100, at(end) + 100 / length);
    return (
      <button
        type="button"
        onClick={() => onOpen?.(r)}
        title={`${nameOf(r)}: ${said}`}
        aria-label={`${nameOf(r)}: ${said}`}
        style={{ left: `${left}%`, width: `max(${right - left}%, 8px)` }}
        className={cn(
          "absolute inset-y-2 overflow-hidden rounded border text-left outline-none transition-[filter] hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring dark:hover:brightness-125",
          def?.alert?.(r)
            ? "border-red-500/60 bg-red-500/20"
            : "border-gold-solid bg-[color-mix(in_oklab,var(--gold-solid)_28%,var(--card))]",
          start < from && "rounded-l-none border-l-0",
          end > to && "rounded-r-none border-r-0",
        )}
      />
    );
  };

  return (
    <div>
      <PeriodBar
        day={day}
        today={today}
        scale={scale}
        scales={["week", "month", "quarter", "year"]}
        onMove={onMove}
        onScale={onScale}
      />
      <div
        ref={box}
        className="overflow-y-auto rounded-lg border border-border bg-card"
        style={{ maxHeight: BOX_HEIGHT }}
      >
        <div className="sticky top-0 z-[3] flex border-b border-border bg-muted text-xs text-muted-foreground">
          <span className={cn(NAMES, "truncate px-3 py-2")}>{titleCol?.label}</span>
          <span aria-hidden className="relative h-8 min-w-0 flex-1 overflow-hidden">
            {ticks.map((t, i) => (
              <span
                key={t.day}
                className={cn(
                  "absolute inset-y-0 truncate border-l border-border py-2 pl-1",
                  // A phone has room for every other name.
                  i % 2 === 1 && ticks.length > 7 && "max-sm:text-transparent",
                )}
                style={{
                  left: `${at(t.day)}%`,
                  width: `${at(ticks[i + 1]?.day ?? to) - at(t.day)}%`,
                }}
              >
                {t.label}
              </span>
            ))}
          </span>
        </div>
        <div className="relative" style={{ height: virtual.getTotalSize() }}>
          {/* The lines behind the bars, and today. */}
          <div aria-hidden className="pointer-events-none absolute inset-0 flex">
            <span className={cn(NAMES, "border-transparent")} />
            <span className="relative min-w-0 flex-1">
              {ticks.map((t) => (
                <span
                  key={t.day}
                  className="absolute inset-y-0 border-l border-border/70"
                  style={{ left: `${at(t.day)}%` }}
                />
              ))}
              {today >= from && today <= to && (
                <span
                  className="absolute inset-y-0 border-l-2 border-gold-solid"
                  style={{ left: `${at(today) + 50 / length}%` }}
                />
              )}
            </span>
          </div>
          {drawn.map((v) => {
            const item = items[v.index];
            if (!item) return null;
            const place = {
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: LINE,
              transform: `translateY(${v.start}px)`,
            } as const;
            if (item.group) {
              const { group, level } = item;
              const closed = collapsed.has(group.key);
              const Icon = closed ? ChevronRight : ChevronDown;
              return (
                <div
                  key={v.key}
                  style={place}
                  className={cn("border-y border-border", level ? "bg-card" : "bg-muted")}
                >
                  <button
                    type="button"
                    aria-expanded={!closed}
                    onClick={() => onToggleGroup(group.key)}
                    className={cn(
                      "flex h-full max-w-full items-center gap-2 px-3 text-xs",
                      level > 0 && "pl-8",
                    )}
                  >
                    <Icon className="size-3.5 shrink-0" />
                    <span className="uppercase text-muted-foreground">{groupLabels[level]}:</span>
                    <span className="truncate text-sm font-semibold">{group.label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {group.rows.length.toLocaleString("en")}
                      {more && "+"}
                    </span>
                  </button>
                </div>
              );
            }
            return (
              <div key={v.key} style={place} data-row-id={rowId(item.row)} className="flex">
                <button
                  type="button"
                  onClick={() => onOpen?.(item.row)}
                  className={cn(
                    NAMES,
                    "truncate px-3 text-left text-sm outline-none transition-colors hover:bg-accent/60 focus-visible:bg-accent",
                    groups?.[0]?.groups && "pl-8",
                  )}
                >
                  {nameOf(item.row)}
                </button>
                <span className="relative flex min-w-0 flex-1 items-center">{bar(item.row)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
