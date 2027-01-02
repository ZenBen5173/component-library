"use client";

/**
 * the table's other layouts, like Notion's database views. Each one draws the same rows the table would
 * (after search, filter and sort), so switching view keeps everything that is set:
 *   Board   columns of cards, one per value of the group-by property (always grouped)
 *   Gallery picture cards in a grid (the component library's Data Catalogue card)
 *   List    one compact line per row
 * Which properties a card or line shows comes from View settings → Card shows.
 */
import {
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { ScrollSideways } from "@/components/scroll-more";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronDown, ChevronRight, ImageOff } from "lucide-react";
import { enter } from "@/lib/enter";
import { cn } from "@/lib/utils";
import type { ColumnDef } from "../types";
import { groupRows, NO_VALUE, type Row, type RowGroup } from "../rows";
import { BOX_HEIGHT, FIRST_SCREEN } from "./TableBody";
import { CellRenderer } from "./CellRenderer";
import { BoardMoves, DropLane, MovableCard, useCardMoves, type CardMove } from "./BoardMove";

export type LaneStyle = { pill: string; dot: string; tint: string; strong?: boolean };
/** What a page can add to its cards (all optional; without them a card is drawn from its columns). */
export type CardDef = {
  /** the card's picture (Gallery) */
  image?: (row: Row) => string | undefined;
  subtitle?: (row: Row) => ReactNode;
  /** the page's own card body, given the properties picked in Card shows */
  render?: (row: Row, shown: Set<string>) => ReactNode;
  /** properties a card shows until the person picks their own */
  fields?: string[];
  /** a lane's colours, by group property and value */
  lane?: (key: string, value: string) => LaneStyle | undefined;
  /** a card that needs a person's eye (red border) */
  alert?: (row: Row) => boolean;
  /**
   * The columns written on a timeline's bar, in order. Left out: the title and the first number. One
   * that the person does not have, or that the view hides, is not written.
   */
  bar?: (string | { key: string; text: (value: unknown) => string })[];
  /** The dates a timeline runs between until somebody chooses. Left out: from created to the first other date. */
  time?: { start: string; end?: string };
  /** Lets a card be moved to another column of the board. */
  move?: CardMove;
};

const GREY: LaneStyle = {
  pill: "bg-muted text-foreground",
  dot: "bg-muted-foreground",
  tint: "bg-muted/40",
};

export function Fields({ cols, row }: { cols: ColumnDef[]; row: Row }) {
  if (!cols.length) return null;
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 text-xs">
      {cols.map((col) => (
        <div key={col.key} className="contents">
          <dt className="text-muted-foreground">{col.label}</dt>
          <dd className="min-w-0 overflow-hidden">
            <CellRenderer column={col} value={row[col.key]} row={row} isWrapped={false} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------- Board ---------- */
/** Rows across a board drawn at first: each holds a cell for every lane. */
const ACROSS = 20;

export function BoardView({
  rows: given,
  columns,
  titleCol,
  groupCol,
  subCol,
  collapsed,
  onToggleGroup,
  shown,
  def,
  rowId,
  onOpen,
  hideEmpty,
}: {
  rows: Row[];
  columns: ColumnDef[];
  titleCol?: ColumnDef;
  groupCol: ColumnDef;
  /** Rows across the board, one for each value of this column. */
  subCol?: ColumnDef;
  collapsed: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  shown: Set<string>;
  def?: CardDef;
  rowId: (r: Row) => string;
  onOpen?: (r: Row) => void;
  hideEmpty: boolean;
}) {
  const [more, setMore] = useState<Record<string, number>>({});
  const [across, setAcross] = useState(ACROSS);
  const { rows, move, problem } = useCardMoves(given, groupCol, rowId, def?.move);
  // the property's own options give the lanes and their order (empty ones too, like Notion); otherwise biggest first
  const lanes = useMemo(() => {
    const all = groupRows(rows, groupCol, true);
    if (groupCol.options?.length) return all;
    const size = (g: (typeof all)[number]) => (g.value === NO_VALUE ? -1 : g.rows.length);
    return all.sort((a, b) => size(b) - size(a));
  }, [rows, groupCol]);
  const show = lanes.filter((l) => !hideEmpty || l.rows.length);
  const bands = useMemo(
    () =>
      subCol
        ? groupRows(rows, subCol).map((g) => ({
            ...g,
            key: `across:${g.value}`,
            cells: new Map(groupRows(g.rows, groupCol).map((c) => [c.value, c.rows])),
          }))
        : null,
    [rows, groupCol, subCol],
  );
  const fieldCols = columns.filter((c) => shown.has(c.key) && c.key !== titleCol?.key);
  const grid = {
    gridTemplateColumns: `repeat(${show.length}, minmax(260px, 1fr))`,
  };
  const look = (label: string) => def?.lane?.(groupCol.key, label) ?? GREY;
  const heading = (lane: RowGroup) => {
    const st = look(lane.label);
    return (
      <span className="flex items-center gap-2.5 px-1 py-1">
        <span
          className={cn(
            "inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-0.5 text-sm font-medium",
            st.pill,
            st.strong && "font-semibold",
          )}
        >
          <span className={cn("size-2 shrink-0 rounded-full", st.dot)} />
          {lane.label}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">{lane.rows.length}</span>
      </span>
    );
  };
  const inside = (r: Row) =>
    def?.render ? (
      def.render(r, shown)
    ) : (
      <>
        <span className="line-clamp-2 text-sm font-medium">{nameOf(r)}</span>
        {def?.subtitle ? (
          <span className="truncate text-xs text-muted-foreground">{def.subtitle(r)}</span>
        ) : null}
        <Fields cols={fieldCols} row={r} />
      </>
    );
  const nameOf = (r: Row) => String(titleCol ? (r[titleCol.key] ?? "") : "") || "Untitled";
  const cards = (list: Row[], key: string, step: number, lane: string, band: string) => {
    const max = more[key] ?? step;
    const card = (
      r: Row,
      i: number,
      drag?: Parameters<Parameters<typeof MovableCard>[0]["children"]>[0],
    ) => (
      <button
        key={rowId(r) || i}
        ref={drag?.ref}
        type="button"
        {...drag?.handle}
        onClick={() => onOpen?.(r)}
        style={enter(i).style}
        className={cn(
          enter(i).className,
          drag?.away && "opacity-35",
          "flex w-full min-w-0 flex-col gap-2 rounded-md border bg-card px-3 py-3 text-left shadow-[0_1px_2px_rgba(0,0,0,.05)] outline-none transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-px hover:shadow-[0_4px_14px_rgba(0,0,0,.08)] focus-visible:ring-2 focus-visible:ring-ring",
          def?.alert?.(r) ? "border-red-500/60" : "border-border hover:border-input",
        )}
      >
        {inside(r)}
      </button>
    );
    return (
      <>
        {list.slice(0, max).map((r, i) =>
          move && rowId(r) ? (
            <MovableCard key={rowId(r)} id={`${band}${rowId(r)}`} held={{ row: r, lane, band }}>
              {(drag) => card(r, i, drag)}
            </MovableCard>
          ) : (
            card(r, i)
          ),
        )}
        {list.length > max ? (
          <button
            type="button"
            onClick={() => setMore({ ...more, [key]: max + 20 })}
            className="rounded-md px-2 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            Show {Math.min(20, list.length - max)} more of {list.length - max}
          </button>
        ) : null}
      </>
    );
  };
  /** One column of cards. */
  const column = (
    lane: RowGroup,
    band: string,
    label: string,
    className: string,
    body: ReactNode,
  ) =>
    move ? (
      <DropLane
        key={lane.value}
        id={`${band} ${lane.value}`}
        lane={lane.value}
        label={lane.label}
        band={band}
        allowed={move.allowed}
        role="group"
        aria-label={label}
        className={className}
      >
        {body}
      </DropLane>
    ) : (
      <div key={lane.value} role="group" aria-label={label} className={className}>
        {body}
      </div>
    );
  const movable = (board: ReactNode) => (
    <>
      {problem && (
        <p role="alert" className="mb-2 text-sm text-red-600 dark:text-red-400">
          {problem}
        </p>
      )}
      {move ? (
        <BoardMoves onMove={(r, v) => void move.to(r, v)} card={inside} nameOf={nameOf}>
          {board}
        </BoardMoves>
      ) : (
        board
      )}
    </>
  );
  if (!bands)
    return movable(
      <ScrollSideways className="grid gap-3 pb-2" style={grid}>
        {show.map((lane) =>
          column(
            lane,
            "",
            lane.label,
            cn("flex min-w-0 flex-col gap-2 rounded-lg p-2", look(lane.label).tint),
            <>
              {heading(lane)}
              {cards(lane.rows, lane.value, 20, lane.value, "")}
            </>,
          ),
        )}
      </ScrollSideways>,
    );
  return movable(
    <ScrollSideways className="pb-2">
      {/* As wide as its lanes, so every band's lanes stand under the same names. */}
      <div className="space-y-1" style={{ minWidth: show.length * 272 }}>
        <div className="grid gap-3" style={grid}>
          {show.map((lane) => (
            <div key={lane.value} className="px-2">
              {heading(lane)}
            </div>
          ))}
        </div>
        {bands.slice(0, across).map((band) => {
          const closed = collapsed.has(band.key);
          const Icon = closed ? ChevronRight : ChevronDown;
          return (
            <section key={band.key} aria-label={band.label} className="border-t border-border pt-1">
              <button
                type="button"
                aria-expanded={!closed}
                onClick={() => onToggleGroup(band.key)}
                className="sticky left-0 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <Icon className="size-3.5" />
                <span className="font-semibold">{band.label}</span>
                <span className="text-muted-foreground tabular-nums">{band.rows.length}</span>
              </button>
              {!closed && (
                <div className="grid gap-3 pb-2" style={grid}>
                  {show.map((lane) => {
                    const list = band.cells.get(lane.value) ?? [];
                    return column(
                      lane,
                      band.key,
                      `${band.label}, ${lane.label}`,
                      cn(
                        "flex min-h-12 min-w-0 flex-col gap-2 rounded-lg p-2",
                        look(lane.label).tint,
                      ),
                      cards(list, `${band.key} ${lane.value}`, 5, lane.value, band.key),
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <ShowMore
        left={bands.length - across}
        step={ACROSS}
        onMore={() => setAcross(across + ACROSS)}
      />
    </ScrollSideways>,
  );
}

/** The rest of a long list, a step at a time. */
export function ShowMore({
  left,
  step,
  onMore,
}: {
  left: number;
  step: number;
  onMore: () => void;
}) {
  if (left <= 0) return null;
  return (
    <button
      type="button"
      onClick={onMore}
      className="mt-3 w-full rounded-md border border-border px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      Show {Math.min(step, left)} more of {left.toLocaleString("en")}
    </button>
  );
}

/* ---------- Gallery (the library's Data Catalogue card) ---------- */
function Picture({ src, alt }: { src?: string; alt: string }) {
  const [bad, setBad] = useState(false);
  return src && !bad ? (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      draggable={false}
      onError={() => setBad(true)}
      className="size-full object-cover transition-transform duration-500 ease-out group-hover/card:scale-[1.06]"
    />
  ) : (
    <span
      aria-hidden
      className="grid size-full place-items-center bg-muted text-muted-foreground/60"
    >
      <ImageOff className="size-8" strokeWidth={1.25} />
    </span>
  );
}
const STEP = 60;
const ONE_SCREEN = 16;
export function GalleryView({
  rows,
  columns,
  titleCol,
  shown,
  def,
  rowId,
  onOpen,
}: {
  rows: Row[];
  columns: ColumnDef[];
  titleCol?: ColumnDef;
  shown: Set<string>;
  def?: CardDef;
  rowId: (r: Row) => string;
  onOpen?: (r: Row) => void;
}) {
  const fieldCols = columns.filter((c) => shown.has(c.key) && c.key !== titleCol?.key);
  // A long list draws in steps of 60. Of the first step only one screen comes with the page, and the browser
  // draws the rest between other work, so a phone answers a tap sooner.
  const [max, setMax] = useState(ONE_SCREEN);
  useEffect(() => startTransition(() => setMax((now) => Math.max(now, STEP))), []);
  const track = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
  };
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">
        {rows.slice(0, max).map((r, i) => {
          const title = String(titleCol ? (r[titleCol.key] ?? "") : "");
          return (
            <article
              key={rowId(r) || i}
              style={enter(i).style}
              onPointerMove={track}
              onClick={onOpen ? () => onOpen(r) : undefined}
              className={cn(
                enter(i).className,
                "group/card relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card transition-[translate,border-color,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:border-foreground/20 hover:shadow-[0_12px_32px_-12px_rgba(0,0,0,.45)]",
                def?.alert?.(r) ? "border-red-500/60" : "border-border",
                onOpen &&
                  "cursor-pointer has-[>button:focus-visible]:ring-2 has-[>button:focus-visible]:ring-ring",
              )}
            >
              {/* The whole card opens with a click; this is the same for a keyboard or screen reader. */}
              {onOpen && (
                <button
                  type="button"
                  className="sr-only"
                  aria-label={`Open ${title || "Untitled"}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpen(r);
                  }}
                />
              )}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-300 group-hover/card:opacity-100"
                style={{
                  background:
                    "radial-gradient(240px circle at var(--x, 50%) var(--y, 0px), color-mix(in oklab, var(--foreground) 7%, transparent), transparent 70%)",
                }}
              />
              {def?.image ? (
                <div className="relative aspect-[4/3] overflow-hidden border-b border-border bg-muted">
                  <Picture src={def.image(r)} alt={title} />
                </div>
              ) : null}
              <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
                {def?.render ? (
                  def.render(r, shown)
                ) : (
                  <>
                    <h3 className="text-sm font-medium leading-snug [overflow-wrap:anywhere]">
                      {title || "Untitled"}
                    </h3>
                    {def?.subtitle ? (
                      <p className="-mt-1 truncate text-xs text-muted-foreground">
                        {def.subtitle(r)}
                      </p>
                    ) : null}
                    <Fields cols={fieldCols} row={r} />
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <ShowMore
        left={rows.length - Math.max(max, STEP)}
        step={STEP}
        onMore={() => setMax(Math.max(max, STEP) + STEP)}
      />
    </>
  );
}

/* ---------- List ---------- */
export function ListView({
  rows,
  columns,
  titleCol,
  shown,
  def,
  rowId,
  onOpen,
}: {
  rows: Row[];
  columns: ColumnDef[];
  titleCol?: ColumnDef;
  shown: Set<string>;
  def?: CardDef;
  rowId: (r: Row) => string;
  onOpen?: (r: Row) => void;
}) {
  const fieldCols = columns.filter((c) => shown.has(c.key) && c.key !== titleCol?.key);
  const box = useRef<HTMLDivElement>(null);
  // Only the lines on screen exist, as in the table, so ten thousand rows open as fast as ten.
  const virtual = useVirtualizer({
    count: rows.length,
    getScrollElement: () => box.current,
    estimateSize: () => 41,
    getItemKey: (i) => (rows[i] && rowId(rows[i])) || i,
    overscan: 8,
    initialRect: FIRST_SCREEN,
    useFlushSync: false,
  });
  return (
    <div
      ref={box}
      className="overflow-y-auto rounded-lg border border-border bg-card"
      style={{ maxHeight: BOX_HEIGHT }}
    >
      <div className="relative" style={{ height: virtual.getTotalSize() }}>
        {virtual.getVirtualItems().map((v) => {
          const r = rows[v.index];
          if (!r) return null;
          return (
            <button
              key={v.key}
              ref={virtual.measureElement}
              data-index={v.index}
              type="button"
              onClick={() => onOpen?.(r)}
              style={{ transform: `translateY(${v.start}px)` }}
              className={cn(
                "group/line absolute left-0 top-0 flex w-full min-w-0 items-center gap-4 px-3 py-2.5 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50",
                v.index > 0 && "border-t border-border",
              )}
            >
              <span
                className={cn(
                  "size-1.5 shrink-0 rounded-full transition-transform group-hover/line:scale-150",
                  def?.alert?.(r) ? "bg-red-500" : "bg-muted-foreground/40",
                )}
              />
              <span className="min-w-40 flex-1 truncate text-sm font-medium">
                {String(titleCol ? (r[titleCol.key] ?? "") : "") || "Untitled"}
              </span>
              {fieldCols.length ? (
                // what doesn't fit fades out at the right edge instead of being cut off
                <span className="hidden min-w-0 items-center gap-4 overflow-hidden pr-6 [mask-image:linear-gradient(to_left,transparent,black_1.5rem)] sm:flex">
                  {fieldCols.map((c) => (
                    <span
                      key={c.key}
                      className="max-w-48 shrink-0 truncate text-xs text-muted-foreground"
                    >
                      <CellRenderer column={c} value={r[c.key]} row={r} isWrapped={false} />
                    </span>
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
