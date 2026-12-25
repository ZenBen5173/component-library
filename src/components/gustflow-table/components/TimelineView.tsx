"use client";

/**
 * The rows on a timeline (ADR 0075): bars from one date to another, with their words on them. Bars that
 * do not overlap share a line, and each group is a band of its own. It shows one stretch of time that
 * fits the screen, so nothing scrolls sideways.
 */
import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
  type RefObject,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronRight } from "lucide-react";
import { ChartTip } from "@/components/ui/chart-tip";
import { TAG_SOLID, tagColorFor } from "@/components/ui/tag";
import { cn } from "@/lib/utils";
import { toString } from "../columnTypes";
import { columnsOf, dayOf, daysBetween, headingsOf, nameDay, windowName, windowOf } from "../dates";
import { DATED, groupRows, type Row, type RowGroup } from "../rows";
import {
  BESIDE,
  inWords,
  pack,
  placeBar,
  scaleFor,
  spanOf,
  within,
  wordsWidth,
  columnOf,
  xOfDay,
  type Bar,
  type Frame,
  type Placed,
} from "../timeline";
import type { ColumnDef, Scale } from "../types";
import { useGlide } from "../useGlide";
import { PeriodBar } from "./periods";
import { BOX_HEIGHT, FIRST_SCREEN } from "./TableBody";
import { Fields, type CardDef } from "./Views";

const LINE = 34;
/** The names of the groups stand beside the bars, or above them on a narrow screen. */
const NAMES = 176;
const NARROW = 640;
/** Columns that the hover box lists at most. */
const LISTED = 8;
/** The app's own bar covers this much of the top of the screen. */
const APP_BAR = 64;

type Band = {
  key: string;
  /** null: the rows are not grouped. */
  group: RowGroup | null;
  level: 0 | 1;
  /** Only a name: the bars are in the groups inside it. */
  outer: boolean;
  bars: Placed[][];
  /** Its first line in the whole list, where that is in pixels, and how many lines it has. */
  at: number;
  top: number;
  lines: number;
};

const rowsText = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "row" : "rows"}`;

const datesOf = ({ start, end }: Bar) =>
  start === end
    ? nameDay(start, "d MMM yyyy")
    : `${nameDay(start, "d MMM yyyy")} to ${nameDay(end, "d MMM yyyy")}`;

type TipHandle = {
  point: (id: string, el: HTMLElement) => void;
  hide: () => void;
  /** The timeline scrolled: the box goes along with a bar that has the focus, or closes. */
  follow: (box: HTMLElement, headHeight: number) => void;
};

/** The box of the bar that is pointed at. It keeps this to itself, so pointing never draws the bars again. */
function BarTip({
  ref,
  frame,
  bars,
  rowId,
  columns,
  titleKey,
  nameOf,
}: {
  ref: Ref<TipHandle>;
  frame: RefObject<HTMLDivElement | null>;
  bars: Bar[];
  rowId: (r: Row) => string;
  columns: ColumnDef[];
  titleKey?: string;
  nameOf: (r: Row) => string;
}) {
  const tipId = useId();
  /** The bar with its box open, and where that box stands. */
  const [tip, setTip] = useState<{
    id: string;
    el: HTMLElement;
    x: number;
    y: number;
    under: number;
    above: number;
  } | null>(null);
  // It waits a moment before it goes, so on the way to the next bar the same box moves along.
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const open = tip !== null;
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setTip(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  // Looked up each time: the row may have changed, or gone, under the mouse.
  const pointed = tip && bars.find((bar) => rowId(bar.row) === tip.id);
  const described = pointed ? tip.el : null;
  useEffect(() => {
    if (!described) return;
    described.setAttribute("aria-describedby", tipId);
    return () => described.removeAttribute("aria-describedby");
  }, [described, tipId]);

  const point = (id: string, el: HTMLElement) => {
    clearTimeout(timer.current);
    setLeaving(false);
    const outer = frame.current!.getBoundingClientRect();
    const at = el.getBoundingClientRect();
    setTip({
      id,
      el,
      x: at.left - outer.left + at.width / 2,
      y: at.top - outer.top,
      under: at.bottom - outer.top,
      above: outer.top - APP_BAR,
    });
  };
  useImperativeHandle(ref, () => ({
    point,
    hide: () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setLeaving(true);
        timer.current = setTimeout(() => setTip(null), 120);
      }, 60);
    },
    follow: (box, headHeight) => {
      if (!tip) return;
      // Going from bar to bar with the keyboard scrolls too: there the box stays with its bar,
      // for as long as that is on screen.
      const bar = document.activeElement;
      const area = box.getBoundingClientRect();
      const at = bar?.getBoundingClientRect();
      const seen = at && at.top >= area.top + headHeight && at.bottom <= area.bottom;
      if (
        seen &&
        bar instanceof HTMLElement &&
        bar.dataset.rowId === tip.id &&
        bar.matches(":focus-visible")
      )
        point(tip.id, bar);
      else setTip(null);
    },
  }));

  if (!pointed) return null;
  return (
    <ChartTip
      id={tipId}
      x={tip.x}
      y={tip.y}
      above={tip.above}
      under={tip.under}
      glide
      className={cn(
        "max-w-80 rounded-md border border-border bg-popover px-3 py-2 text-popover-foreground shadow-md",
        leaving && "opacity-0",
      )}
    >
      <p className="text-sm font-semibold">{nameOf(pointed.row)}</p>
      <p className="mb-1.5 text-xs text-muted-foreground">{datesOf(pointed)}</p>
      <Fields
        cols={columns
          .filter((c) => c.type !== "actions" && c.type !== "button" && c.key !== titleKey)
          .slice(0, LISTED)}
        row={pointed.row}
      />
    </ChartTip>
  );
}

export function TimelineView({
  rows,
  columns,
  titleCol,
  startCol,
  endCol,
  groupCol,
  subCol,
  colorCol,
  collapsed,
  onToggleGroup,
  def,
  rowId,
  onOpen,
  day,
  today,
  scale: chosen,
  onMove,
  onScale,
  onShown,
  more = false,
  onEnd,
  waiting = false,
  failed = false,
}: {
  rows: Row[];
  /** The columns that this view shows. A bar and its box hold these, beside the title, dates and color. */
  columns: ColumnDef[];
  titleCol?: ColumnDef;
  startCol: ColumnDef;
  endCol?: ColumnDef;
  groupCol?: ColumnDef;
  subCol?: ColumnDef;
  /** The column whose value colors a bar. */
  colorCol?: ColumnDef;
  collapsed: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  def?: CardDef;
  rowId: (r: Row) => string;
  onOpen?: (r: Row) => void;
  day: string;
  today: string;
  /** null: the shortest that shows most rows. */
  scale: Scale | null;
  onMove: (day: string) => void;
  onScale: (scale: Scale) => void;
  /** Told how many rows are in the time on screen. */
  onShown: (rows: number) => void;
  /** There are rows on the server that are not here. */
  more?: boolean;
  onEnd?: () => void;
  /** The rows here still answer the question before this one, as the server has not answered or could not. */
  waiting?: boolean;
  failed?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // Before the browser paints, so the bars never jump.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const { bars, undated } = useMemo(() => {
    const dated: Bar[] = [];
    for (const row of rows) {
      const span = spanOf(row, startCol, endCol);
      if (span) dated.push({ ...span, row });
    }
    return { bars: dated, undated: rows.length - dated.length };
  }, [rows, startCol, endCol]);
  // Chosen once, when the timeline opens: it must not jump while somebody searches.
  const [first] = useState(() => scaleFor(bars, today));
  const scale = chosen ?? (more ? "month" : first);
  const shown = useMemo(() => windowOf(day, scale), [day, scale]);
  const here = useMemo(() => within(bars, shown), [bars, shown]);
  useEffect(() => onShown(here.length), [onShown, here.length]);

  const nameOf = (r: Row) => (titleCol ? toString(r[titleCol.key]) : "") || "Untitled";
  /** What is written on a bar, only from columns that are shown to this person. */
  const parts = useMemo(() => {
    const amount = columns.find((c) => c.type === "number")?.key;
    const wanted = def?.bar ?? [titleCol?.key ?? "", ...(amount ? [amount] : [])];
    return wanted.flatMap((part) => {
      const { key, text } = typeof part === "string" ? { key: part, text: undefined } : part;
      const col = columns.find((c) => c.key === key);
      if (!col) return [];
      const label = (v: unknown) =>
        col.options?.find((o) => o.value === toString(v))?.label ?? toString(v);
      return (r: Row) =>
        text && r[key] != null
          ? text(r[key])
          : DATED.has(col.type)
            ? (dayOf(r, col)?.split("-").reverse().join("/") ?? "")
            : inWords(r[key], col.type === "number", label);
    });
  }, [columns, def?.bar, titleCol?.key]);
  const wordsOf = (r: Row) => {
    const words = parts.map((part) => part(r)).filter(Boolean);
    return words.length ? words : [nameOf(r)];
  };

  const beside = !!groupCol && width >= NARROW;
  const room = Math.max(1, width - (beside ? NAMES : 0));
  const bands = useMemo(() => {
    const list: Band[] = [];
    const at = () => (list.length ? list.at(-1)!.at + list.at(-1)!.lines : 0);
    const byRow = new Map(here.map((bar) => [bar.row, bar]));
    const linesOf = (some: Row[]) =>
      pack(
        some.map((r) => {
          const words = wordsOf(r);
          return placeBar(byRow.get(r)!, shown, room, wordsWidth(words.join(' · ')), wordsWidth(words[0]!)); // prettier-ignore
        }),
      );
    const add = (group: RowGroup | null, level: 0 | 1, some: Row[]) => {
      const placed = group && collapsed.has(group.key) ? [] : linesOf(some);
      // Above the bars a name needs a line of its own.
      const own = group && !beside ? 1 : 0;
      list.push({ key: group?.key ?? 'all', group, level, outer: false, bars: placed, at: at(), top: at() * LINE, lines: Math.max(1, placed.length + own) }); // prettier-ignore
    };
    if (!width) return list;
    const all = here.map((bar) => bar.row);
    if (!groupCol) {
      if (all.length) add(null, 0, all);
      return list;
    }
    for (const group of groupRows(all, groupCol)) {
      if (!subCol) {
        add(group, 0, group.rows);
        continue;
      }
      list.push({
        key: group.key,
        group,
        level: 0,
        outer: true,
        bars: [],
        at: at(),
        top: at() * LINE,
        lines: 1,
      });
      if (!collapsed.has(group.key))
        for (const inner of groupRows(group.rows, subCol))
          add({ ...inner, key: JSON.stringify([group.value, inner.value]) }, 1, inner.rows);
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- wordsOf says what `parts` and the title do
  }, [here, shown, room, width, beside, groupCol, subCol, collapsed, parts, titleCol?.key]);
  const count = bands.length ? bands.at(-1)!.at + bands.at(-1)!.lines : 0;

  const virtual = useVirtualizer({
    count,
    getScrollElement: () => box.current,
    estimateSize: () => LINE,
    overscan: 8,
    initialRect: FIRST_SCREEN,
    useFlushSync: false,
  });
  const drawn = virtual.getVirtualItems();
  const top = drawn[0]?.index ?? 0;
  const bottom = drawn.at(-1)?.index ?? -1;
  const nearEnd = more && collapsed.size === 0 && bottom >= count - 12;
  const askMore = useRef(onEnd);
  useEffect(() => {
    askMore.current = onEnd;
  });
  const canAsk = !!onEnd;
  useEffect(() => {
    if (nearEnd && canAsk) askMore.current?.();
  }, [nearEnd, canAsk, rows.length]);

  // The bars come in one line after the other, only when the timeline opens and not on scrolling.
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setFresh(false), 700);
    return () => clearTimeout(timer);
  }, []);

  const time = useMemo<Frame>(
    () => ({ from: shown.from, days: daysBetween(shown.from, shown.to) + 1, room }),
    [shown, room],
  );
  const height = Math.max(3, count) * LINE;
  useGlide(box, content, { bands, frame: time, height, drawn: `${top} ${bottom}` });

  const tip = useRef<TipHandle>(null);
  const point = (id: string, el: HTMLElement) => tip.current?.point(id, el);
  const hide = () => tip.current?.hide();

  const at = (d: string) => xOfDay(time, d);
  const starts = useMemo(() => columnsOf(shown, scale), [shown, scale]);
  /** The column that has today in it, from line to line. It lies behind the bars and the names. */
  const now = columnOf(today, starts, shown.to, time);
  // One line where every name fits, else two. Where even those do not fit, every other name, and today's.
  const wide = room / starts.length;
  const whole = useMemo(
    () => headingsOf(starts, shown.to, scale).every((h) => wordsWidth(h.whole) + 10 <= wide),
    [starts, shown.to, scale, wide],
  );
  const skips = !whole && wide < (scale === "year" ? 34 : scale === "week" ? 0 : 56);
  const odd = Math.max(0, now ? starts.indexOf(now.day) : 0) % 2;
  const hasName = (i: number) => !skips || i % 2 === odd;
  const headings = useMemo(
    () => headingsOf(starts, shown.to, scale, (i) => !skips || i % 2 === odd),
    [starts, shown.to, scale, skips, odd],
  );
  const headHeight = whole ? 32 : 44;
  const drawToday = (where: "head" | "body") =>
    now && (
      <span
        data-today={where === "body" ? "" : undefined}
        data-glide={`today-${where}`}
        data-key="today"
        data-day={now.day}
        className="absolute inset-y-0"
        style={{ left: now.left, width: now.width }}
      >
        <span
          data-bar
          className="absolute inset-y-0 bg-foreground/[0.06]"
          style={{ left: 0, width: now.width }}
        />
      </span>
    );
  const statusColor = (r: Row) => {
    const value = colorCol ? toString(r[colorCol.key]) : "";
    if (!value) return "bg-gold-solid";
    const label = colorCol!.options?.find((o) => o.value === value)?.label ?? value;
    return def?.lane?.(colorCol!.key, label)?.dot ?? TAG_SOLID[tagColorFor(value)];
  };

  const colorOf = (r: Row) => (def?.alert?.(r) ? "bg-red-500" : statusColor(r));

  const drawBar = (bar: Placed, line: number, bandKey: string) => {
    const key = `${bandKey}:${rowId(bar.row)}`;
    const words = wordsOf(bar.row);
    const color = colorOf(bar.row);
    const inside = bar.words === "in";
    const dot = bar.start === bar.end;
    const [main, ...others] = words;
    const rest = bar.short ? [] : others;
    const text = (
      <>
        <span className="truncate font-medium">{main}</span>
        {rest.map((word, i) => (
          <span key={i} className="shrink-0 tabular-nums">
            <span aria-hidden className="text-muted-foreground">
              {"· "}
            </span>
            {word}
          </span>
        ))}
      </>
    );
    return (
      <button
        key={key}
        type="button"
        data-row-id={rowId(bar.row)}
        data-glide="bar"
        data-key={key}
        data-day={bar.start}
        // Without a page to open, a finger gets the box.
        onClick={(e) => (onOpen ? onOpen(bar.row) : point(rowId(bar.row), e.currentTarget))}
        onPointerEnter={(e) => e.pointerType === "mouse" && point(rowId(bar.row), e.currentTarget)}
        onPointerLeave={hide}
        onFocus={(e) =>
          e.currentTarget.matches(":focus-visible") && point(rowId(bar.row), e.currentTarget)
        }
        onBlur={hide}
        aria-label={`${[...new Set([nameOf(bar.row), ...words])].join(", ")}: ${datesOf(bar)}`}
        style={{
          left: bar.from,
          width: bar.to - bar.from,
          top: line * LINE + 4,
          height: LINE - 8,
          animationDelay: fresh ? `${Math.min(line, 12) * 18}ms` : undefined,
        }}
        className={cn(
          "group/bar absolute text-left text-xs text-foreground outline-none",
          fresh && 'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-left-3 motion-safe:fill-mode-backwards', // prettier-ignore
        )}
      >
        <span
          data-bar
          className={cn(
            "absolute inset-y-0 flex items-center overflow-hidden border border-border bg-card transition-[box-shadow,translate] duration-200 ease-out group-hover/bar:-translate-y-px group-hover/bar:shadow-md group-focus-visible/bar:ring-2 group-focus-visible/bar:ring-ring",
            dot ? "my-auto h-3.5 rounded-full border-0" : "rounded-md",
            !dot && bar.start < shown.from && "rounded-l-none border-l-0",
            !dot && bar.end > shown.to && "rounded-r-none border-r-0",
          )}
          style={{
            left: bar.left - bar.from,
            width: bar.width,
          }}
        >
          <span
            aria-hidden
            className={cn(
              "absolute inset-0 transition-opacity",
              color,
              !dot && "opacity-25 group-hover/bar:opacity-35",
            )}
          />
          {inside && (
            <span className="relative flex min-w-0 items-center gap-1 pr-2 pl-2.5">{text}</span>
          )}
        </span>
        {!inside && bar.words !== "none" && (
          <span
            key={bar.words}
            data-words={bar.words}
            className="absolute inset-y-0 flex items-center gap-1 overflow-hidden whitespace-nowrap"
            style={
              bar.words === "right"
                ? { left: bar.width + BESIDE, right: 0 }
                : { left: 0, right: bar.width + BESIDE, justifyContent: "flex-end" }
            }
          >
            <span className="flex min-w-0 items-center gap-1 px-0.5">{text}</span>
          </span>
        )}
      </button>
    );
  };

  const drawName = (band: Band) => {
    const { group, level, outer } = band;
    if (!group) return null;
    const closed = collapsed.has(group.key);
    const color = colorCol && (level === 0 ? groupCol : subCol) === colorCol && group.rows[0];
    return (
      <button
        type="button"
        aria-expanded={!closed}
        onClick={() => onToggleGroup(group.key)}
        // One less than its line, or it covers the border of the next group.
        style={{ height: LINE - 1 }}
        className={cn(
          // No ground on hover: it would be a hard square in the corner of the band. The arrow answers.
          "group/name flex w-full items-center gap-2 rounded-md px-2.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          level > 0 && "pl-6",
        )}
      >
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-[rotate,scale,color] duration-200 ease-out group-hover/name:scale-125 group-hover/name:text-foreground",
            !closed && "rotate-90",
          )}
        />
        {color && (
          <span aria-hidden className={cn("size-2 shrink-0 rounded-full", statusColor(color))} />
        )}
        <span className={cn("truncate", outer || !subCol ? "font-semibold" : "font-medium")}>
          {group.label}
        </span>
        {/* Open, the bars themselves say how many. */}
        {closed && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {group.rows.length.toLocaleString("en")}
            {more && "+"}
          </span>
        )}
      </button>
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
        title={windowName(shown, scale)}
        titled
      />
      <div ref={frame} className="relative">
        <div
          ref={box}
          onScroll={() => tip.current?.follow(box.current!, headHeight)}
          className="overflow-x-hidden overflow-y-auto rounded-lg [overflow-anchor:none] [scrollbar-gutter:stable] border border-border bg-card"
          // The room of the scrollbar is always kept, as bars would jump when it comes or goes. The
          // ground of the days goes on behind it.
          style={{
            maxHeight: BOX_HEIGHT,
            backgroundImage: `linear-gradient(var(--color-muted) ${headHeight - 1}px, var(--color-border) 0 ${headHeight}px, transparent 0)`,
          }}
        >
          <div
            aria-hidden
            className="sticky top-0 z-[3] border-b border-border bg-muted text-xs text-muted-foreground"
            style={{ height: headHeight }}
          >
            {beside && (
              <span
                className="absolute inset-y-0 left-0 flex items-center truncate pl-2.5"
                style={{ width: NAMES }}
              >
                {groupCol.label}
              </span>
            )}
            <div className="absolute inset-y-0 right-0 overflow-hidden" style={{ width: room }}>
              {drawToday("head")}
              {headings.map((h, i) => (
                <span
                  key={h.day}
                  data-glide="name"
                  data-key={h.day}
                  data-day={h.day}
                  className={cn(
                    "absolute inset-y-0 flex flex-col justify-center border-l border-border pl-1.5 whitespace-nowrap tabular-nums",
                    // A line would run through a name that takes the room of two.
                    ((i === 0 && !beside) || !hasName(i)) && "border-l-transparent",
                  )}
                  style={{
                    left: at(h.day),
                    width: (starts[i + 1] ? at(starts[i + 1]!) : room) - at(h.day),
                  }}
                >
                  {hasName(i) &&
                    (whole ? (
                      h.whole
                    ) : (
                      <>
                        <span>{h.top}</span>
                        {h.under && <span>{h.under}</span>}
                      </>
                    ))}
                </span>
              ))}
            </div>
          </div>
          <div ref={content} className="relative" style={{ height }}>
            {/* Behind the bars: the column of today, and the lines. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 overflow-hidden"
              style={{ width: room }}
            >
              {drawToday("body")}
              {starts.map((day) => (
                <span
                  key={day}
                  data-glide="line"
                  data-key={day}
                  data-day={day}
                  className="absolute inset-y-0 border-l border-border/60"
                  style={{ left: at(day) }}
                />
              ))}
            </div>
            {width > 0 && count === 0 && !failed && (
              <p
                role="status"
                className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-muted-foreground"
              >
                {waiting ? "Loading…" : `Nothing from ${windowName(shown, scale)}.`}
              </p>
            )}
            {bands
              .filter((b) => b.at <= bottom && b.at + b.lines > top)
              .map((band, i) => {
                const own = band.group && !beside ? 1 : 0;
                const from = Math.max(0, top - band.at - own);
                const to = bottom - band.at - own;
                return (
                  <div
                    key={band.key}
                    data-glide="band"
                    data-key={band.key}
                    role={band.group ? "group" : undefined}
                    aria-label={band.group?.label}
                    className={cn(
                      "absolute inset-x-0 border-border",
                      (i > 0 || band.at > 0) && "border-t",
                      band.outer && "bg-muted/60",
                    )}
                    style={{ top: band.top, height: band.lines * LINE }}
                  >
                    {band.group && (
                      <div
                        className={cn(beside && !band.outer && "h-full border-r border-border")}
                        style={{ width: beside && !band.outer ? NAMES : undefined }}
                      >
                        <div
                          className={cn("sticky z-[2]", !band.outer && "bg-card")}
                          style={{ top: headHeight }}
                        >
                          {drawName(band)}
                        </div>
                      </div>
                    )}
                    <div
                      // Bars on their way in or out never pass over the names.
                      className="absolute right-0 [clip-path:inset(-99999px_-2px)]"
                      style={{ top: own * LINE, width: room, height: 0 }}
                    >
                      {/* One flat list, so a bar that changes lines stays the same one and can move there. */}
                      {band.bars
                        .slice(from, to + 1)
                        .flatMap((line, n) => line.map((bar) => drawBar(bar, from + n, band.key)))}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
        <BarTip
          ref={tip}
          frame={frame}
          bars={here}
          rowId={rowId}
          columns={columns}
          titleKey={titleCol?.key}
          nameOf={nameOf}
        />
      </div>
      {(undated > 0 || more) && (
        <p className="mt-2 px-1 text-xs text-muted-foreground">
          {more
            ? "Rows without a date are not on the timeline."
            : `${rowsText(undated)} without a date ${undated === 1 ? "is" : "are"} not on the timeline.`}
        </p>
      )}
    </div>
  );
}
