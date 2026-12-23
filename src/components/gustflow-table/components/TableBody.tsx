"use client";

import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import {
  defaultRangeExtractor,
  observeElementOffset,
  useVirtualizer,
  type Range,
} from "@tanstack/react-virtual";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import type { ColumnDef } from "../types";
import type { Row, RowGroup } from "../rows";
import { COLUMN_TYPE_REGISTRY } from "../columnTypes";
import { CellRenderer } from "./CellRenderer";

export const ROW_HEIGHT = 45;
export const TICK_WIDTH = 36;
/** The table fits the screen and scrolls inside, so column names and totals never leave it. */
export const BOX_HEIGHT = "max(26rem, calc(100dvh - 15rem))";
/** Rows kept ready above and below the screen, so a quick scroll does not show a gap. */
const OVERSCAN = 6;
/** How many rows before the last one the next page is asked for. */
const NEAR_END = 40;
/** Below this many columns, leaving the ones off screen out saves less than it costs. */
const MANY_COLUMNS = 10;
/** The screen assumed before the browser has measured, so the server already draws the first rows. */
export const FIRST_SCREEN = { width: 1280, height: 640 };

/** True only while React takes over a page the server drew. */
const never = () => () => {};
const isFalse = () => false;
const isTrue = () => true;

/**
 * A column's width lives in a CSS variable on the table, not on each cell, so a new width moves the
 * cells without React drawing a single row.
 */
export const widthVar = (index: number) => `--w${index}`;
export const widthStyle = (index: number): CSSProperties => ({ width: `var(${widthVar(index)})` });
export const FROZEN: CSSProperties = {
  position: "sticky",
  left: 0,
  zIndex: 5,
  background: "var(--background)",
  boxShadow: "inset -1px 0 0 var(--border)",
};

/** The columns on screen, [first, last), as they change with sideways scrolling. */
export type Window = { from: number; to: number };

export function useColumnWindow(
  scroller: React.RefObject<HTMLElement | null>,
  widths: number[],
  /** Wrapped text sets a row's height, so every column must stay in place to keep rows steady. */
  all: boolean,
): Window {
  const everything = all || widths.length <= MANY_COLUMNS;
  const measure = (left: number, width: number): Window => {
    let from = 0;
    let edge = 0;
    while (from < widths.length - 1 && edge + widths[from]! < left) edge += widths[from++]!;
    let to = from;
    while (to < widths.length && edge < left + width) edge += widths[to++]!;
    return { from: Math.max(0, from - 1), to: Math.min(widths.length, to + 1) };
  };
  const [shown, setShown] = useState<Window>(() => measure(0, FIRST_SCREEN.width));
  const latest = useRef(measure);
  latest.current = measure;
  const sizes = widths.join();
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || everything) return;
    const look = () => {
      const next = latest.current(el.scrollLeft, el.clientWidth);
      setShown((now) => (now.from === next.from && now.to === next.to ? now : next));
    };
    look();
    el.addEventListener("scroll", look, { passive: true });
    const resized = new ResizeObserver(look);
    resized.observe(el);
    return () => {
      el.removeEventListener("scroll", look);
      resized.disconnect();
    };
  }, [scroller, everything, sizes]);
  return everything ? { from: 0, to: widths.length } : shown;
}

/** What a row can do. One object for the whole table, so it never makes a row draw again. */
export type RowActions = {
  open?: (row: Row) => void;
  edit?: (id: string, key: string, value: unknown) => void;
  tick?: (id: string) => void;
};

type CellsProps = {
  row: Row;
  id: string;
  columns: ColumnDef[];
  from: number;
  to: number;
  ticked: boolean;
  wrapped: ReadonlySet<string>;
  titleKey?: string;
  frozen: boolean;
  actions: RowActions;
};

/** One row's cells. Memoised: a tick, a scroll or a new search draws only rows that really changed. */
const Cells = memo(function Cells(p: CellsProps) {
  const { row, id, columns, actions } = p;
  const cell = (col: ColumnDef, index: number) => {
    const editable =
      !!actions.edit && (col.editable ?? COLUMN_TYPE_REGISTRY[col.type].defaultEditable);
    return (
      <div
        key={col.key}
        role="cell"
        aria-colindex={index + 1}
        data-col={index}
        // Hidden overflow keeps a wide value, such as a file chip, out of its neighbour.
        className="shrink-0 overflow-hidden border-r border-[var(--border)] px-3 py-2.5 text-[var(--foreground)] last:grow last:border-r-0"
        style={p.frozen && index === 0 ? { ...widthStyle(index), ...FROZEN } : widthStyle(index)}
      >
        <CellRenderer
          column={col}
          value={row[col.key]}
          row={row}
          isWrapped={p.wrapped.has(col.key)}
          onEdit={editable ? (value) => actions.edit!(id, col.key, value) : undefined}
          onRowClick={actions.open}
          isTitleColumn={p.titleKey ? col.key === p.titleKey : col.type === "title"}
        />
      </div>
    );
  };
  /** The room of columns left out, so the ones on screen stay where they are. */
  const gap = (from: number, to: number) =>
    to > from && (
      <div
        role="none"
        className="shrink-0"
        style={{
          width: `calc(${Array.from({ length: to - from }, (_, i) => `var(${widthVar(from + i)})`).join(" + ")})`,
        }}
      />
    );
  const pinned = p.frozen && p.from > 0 ? 1 : 0;
  return (
    <>
      {actions.tick && (
        <div
          role="cell"
          className="flex shrink-0 items-center justify-center border-r border-[var(--border)] px-2"
          style={{ width: TICK_WIDTH }}
          onClick={(e) => e.stopPropagation()}
        >
          <Checkbox
            aria-label="Select row"
            checked={p.ticked}
            onCheckedChange={() => actions.tick!(id)}
            animateIn={false}
          />
        </div>
      )}
      {pinned > 0 && cell(columns[0]!, 0)}
      {gap(pinned, p.from)}
      {columns.slice(p.from, p.to).map((col, i) => cell(col, p.from + i))}
      {gap(p.to, columns.length)}
    </>
  );
});

type Item = { key: string; row: Row; group?: undefined } | { key: string; group: RowGroup };

/** Rows in one list with their group headings, so grouped tables scroll as cheaply as plain ones. */
function useItems(
  rows: Row[],
  groups: RowGroup[] | null,
  collapsed: ReadonlySet<string>,
  rowId: (row: Row) => string,
) {
  return useMemo(() => {
    const headings: number[] = [];
    if (!groups)
      return { headings, items: rows.map((row, i): Item => ({ key: rowId(row) || `#${i}`, row })) };
    const items: Item[] = [];
    for (const group of groups) {
      headings.push(items.length);
      items.push({ key: `group:${group.value}`, group });
      if (collapsed.has(group.value)) continue;
      // A row can stand in more than one group, so its key names the group too.
      group.rows.forEach((row, i) =>
        items.push({ key: `${group.value}:${rowId(row) || `#${i}`}`, row }),
      );
    }
    return { headings, items };
  }, [rows, groups, collapsed, rowId]);
}

/**
 * The rows of a table. Only the rows on screen exist in the page, whether the table holds fifty or
 * fifty thousand, grouped or not.
 */
export function TableBody({
  scroller,
  rows,
  groups,
  groupLabel,
  collapsed,
  onToggleGroup,
  rowId,
  rowClassName,
  columns,
  shown,
  ticked,
  wrapped,
  titleKey,
  frozen,
  actions,
  more = false,
  onEnd,
}: {
  scroller: React.RefObject<HTMLDivElement | null>;
  rows: Row[];
  groups: RowGroup[] | null;
  groupLabel: string;
  collapsed: ReadonlySet<string>;
  onToggleGroup: (value: string) => void;
  rowId: (row: Row) => string;
  rowClassName?: (row: Row) => string | undefined;
  columns: ColumnDef[];
  shown: Window;
  ticked: ReadonlySet<string>;
  wrapped: ReadonlySet<string>;
  titleKey?: string;
  frozen: boolean;
  actions: RowActions;
  /** There are more rows on the server, so a group's count is only of the rows here. */
  more?: boolean;
  /** Asks for more rows, when the last ones are nearly on screen. */
  onEnd?: () => void;
}) {
  const { items, headings } = useItems(rows, groups, collapsed, rowId);
  /** The heading of the group being scrolled through: it stays under the column names. */
  const current = useRef(-1);
  // Somebody may scroll the rows the server drew before the page is ready. That place is kept; a view
  // opened later starts at its top.
  const takesOver = useRef(useSyncExternalStore(never, isFalse, isTrue));
  const virtual = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (i) => items[i]?.key ?? i,
    overscan: OVERSCAN,
    initialRect: FIRST_SCREEN,
    observeElementOffset: (v, tell) => {
      const stop = observeElementOffset(v, tell);
      const at = v.scrollElement?.scrollTop;
      if (takesOver.current && at) tell(at, false);
      takesOver.current = false;
      return stop;
    },
    // Drawing at once inside the scroll event makes the scroll itself wait.
    useFlushSync: false,
    rangeExtractor: (range: Range) => {
      const seen = defaultRangeExtractor(range);
      current.current = headings.findLast((i) => i <= range.startIndex) ?? -1;
      return current.current < 0 || current.current >= seen[0]! ? seen : [current.current, ...seen];
    },
  });

  const drawn = virtual.getVirtualItems();
  // With a group closed the end is always near, and every row would be fetched to fill the screen.
  const nearEnd =
    more && collapsed.size === 0 && (drawn.at(-1)?.index ?? 0) >= items.length - NEAR_END;
  const askMore = useRef(onEnd);
  useEffect(() => {
    askMore.current = onEnd;
  });
  const canAsk = !!onEnd;
  useEffect(() => {
    if (nearEnd && canAsk) askMore.current?.();
  }, [nearEnd, canAsk, items.length]);

  return (
    <div
      role="rowgroup"
      style={{ height: virtual.getTotalSize(), width: "100%", position: "relative" }}
    >
      {drawn.map((v) => {
        const item = items[v.index];
        if (!item) return null;
        const place: CSSProperties = {
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          transform: `translateY(${v.start}px)`,
        };
        if (item.group) {
          const { group } = item;
          const closed = collapsed.has(group.value);
          const stuck = v.index === current.current;
          return (
            <div
              key={v.key}
              ref={virtual.measureElement}
              data-index={v.index}
              role="row"
              className="z-[6] border-y border-[var(--border)] bg-muted"
              style={stuck ? { position: "sticky", top: ROW_HEIGHT, zIndex: 7 } : place}
            >
              <div role="cell" className="sticky left-0 w-fit">
                <button
                  type="button"
                  aria-expanded={!closed}
                  onClick={() => onToggleGroup(group.value)}
                  className="flex items-center gap-2 px-3 py-2 text-left text-xs font-medium transition-colors hover:text-foreground"
                >
                  {closed ? (
                    <ChevronRight className="size-3.5" />
                  ) : (
                    <ChevronDown className="size-3.5" />
                  )}
                  <span className="uppercase text-[var(--muted-foreground)]">{groupLabel}:</span>
                  <span className="text-sm font-semibold text-[var(--foreground)]">
                    {group.label}
                  </span>
                  <span className="tabular-nums text-[var(--muted-foreground)]">
                    {group.rows.length.toLocaleString("en")}
                    {more && "+"}
                  </span>
                </button>
              </div>
            </div>
          );
        }
        const { row } = item;
        const id = rowId(row);
        return (
          <div
            key={v.key}
            ref={virtual.measureElement}
            data-index={v.index}
            data-row-id={id}
            role="row"
            // The column names are row 1.
            aria-rowindex={v.index + 2}
            className={cn(
              "flex border-t border-[var(--border)] transition-colors hover:bg-muted/40",
              actions.open && "cursor-pointer",
              rowClassName?.(row),
            )}
            onClick={actions.open ? () => actions.open!(row) : undefined}
            style={place}
          >
            <Cells
              row={row}
              id={id}
              columns={columns}
              from={shown.from}
              to={shown.to}
              ticked={ticked.has(id)}
              wrapped={wrapped}
              titleKey={titleKey}
              frozen={frozen}
              actions={actions}
            />
          </div>
        );
      })}
    </div>
  );
}
