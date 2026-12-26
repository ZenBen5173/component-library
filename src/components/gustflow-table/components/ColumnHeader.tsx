"use client";

import { useRef, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronUp, ChevronDown, ChevronsUpDown, Eye, EyeOff, GripVertical } from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import type {
  ColumnDef,
  ColumnLook,
  ColumnLookChange,
  ColumnType,
  SortDir,
  FilterRule,
} from "../types";
import { AnimatedLucide, type IconHandle } from "@/components/ui/animated-lucide";
import { columnIconName, columnTypeName } from "../column-icons";
import { PropertyMenu, type GivenType } from "./PropertyMenu";
import { widthStyle } from "./TableBody";

/** Dragging moves along one line only, and never past the list it belongs to. */
const along =
  (axis: "x" | "y"): Modifier =>
  ({ transform, draggingNodeRect: node, containerNodeRect: list }) => {
    const [start, end] = axis === "x" ? (["left", "right"] as const) : (["top", "bottom"] as const);
    const held =
      node && list
        ? Math.min(Math.max(transform[axis], list[start] - node[start]), list[end] - node[end])
        : transform[axis];
    return { ...transform, x: 0, y: 0, [axis]: held };
  };
const SIDEWAYS = [along("x")];
const UP_AND_DOWN = [along("y")];

// --- Sort icon ---

function SortIcon({
  column,
  sort,
}: {
  column: ColumnDef;
  sort: Array<{ key: string; dir: SortDir }>;
}) {
  const idx = sort.findIndex((s) => s.key === column.key);
  if (idx === -1) return <ChevronsUpDown className="h-3 w-3 opacity-40" />;
  // idx !== -1 guard above ensures sort[idx] is defined
  const entry = sort[idx]!;
  // J1: show 1↑ / 2↓ etc when chained (length > 1) so the position is visible.
  return (
    <span className="inline-flex items-center gap-0.5">
      {sort.length > 1 && <span className="text-[9px] font-semibold opacity-70">{idx + 1}</span>}
      {entry.dir === "asc" ? (
        <ChevronUp className="h-3 w-3" />
      ) : (
        <ChevronDown className="h-3 w-3" />
      )}
    </span>
  );
}

// --- Column config panel ---

// --- Column visibility menu ---

export interface ColumnVisibilityMenuProps {
  columns: ColumnDef[];
  hiddenColumns: Set<string>;
  toggleColumn: (key: string) => void;
  /** The canonical order, hidden columns included. */
  columnOrder: string[];
  setColumnOrder: (order: string[]) => void;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
}

/**
 * One row of the properties menu: shown or hidden, and draggable either way.
 *
 * Only the handle drags. Making the whole row draggable would mean every
 * attempt to toggle a column risks becoming a two-pixel drag instead, and
 * toggling is what people come here to do.
 */
function ColumnMenuRow({
  column,
  hidden,
  onToggle,
}: {
  column: ColumnDef;
  hidden: boolean;
  onToggle: () => void;
}) {
  const sortable = useSortable({ id: column.key });
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = sortable;

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
      }}
      className={cn(
        "flex items-center gap-1 rounded px-1 transition-colors hover:bg-[var(--card)]",
        isDragging && "relative z-10 bg-[var(--card)]",
      )}
    >
      <span
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${column.label}`}
        className="grid size-4 shrink-0 cursor-grab place-items-center text-[var(--muted-foreground)]/50 transition-colors hover:text-[var(--muted-foreground)] active:cursor-grabbing"
      >
        <GripVertical className="size-3.5" />
      </span>
      <button
        onClick={onToggle}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-xs transition-colors",
          hidden ? "text-[var(--muted-foreground)]" : "text-[var(--foreground)]",
        )}
      >
        {/* Both eyes take the row's own colour. The shown one used to be the
            primary blue, which made it the loudest thing in a menu of grey and
            white and read as a state rather than as an icon. Shown is
            foreground, hidden is muted — the same pair the labels use, and it
            reads correctly in either theme. */}
        {hidden ? <EyeOff className="size-3.5 shrink-0" /> : <Eye className="size-3.5 shrink-0" />}
        <span className="truncate">{column.label}</span>
      </button>
    </div>
  );
}

export function ColumnVisibilityMenu({
  columns,
  hiddenColumns,
  toggleColumn,
  columnOrder,
  setColumnOrder,
  onClose,
  anchorRef,
}: ColumnVisibilityMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const hideableColumns = columns.filter((c) => c.type !== "actions");

  useEffect(() => {
    if (!anchorRef.current) return;
    const rect = anchorRef.current.getBoundingClientRect();
    let left = rect.right - 232;
    if (left < 8) left = 8;
    setPos({ top: rect.bottom + 4, left });
  }, [anchorRef]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (
        ref.current &&
        !ref.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      )
        onClose();
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose, anchorRef]);

  /**
   * Listed in the order the table uses, not the order they were declared —
   * otherwise dragging a row here moves a column somewhere else on screen and
   * the list does not agree with the table it is describing.
   */
  const ordered = [...hideableColumns].sort((a, b) => {
    const ai = columnOrder.indexOf(a.key);
    const bi = columnOrder.indexOf(b.key);
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  });

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    // Reordered against the canonical list, hidden columns included, so a
    // column revealed later comes back where it was put rather than at the end.
    const from = columnOrder.indexOf(active.id as string);
    const to = columnOrder.indexOf(over.id as string);
    if (from === -1 || to === -1) return;
    const next = [...columnOrder];
    next.splice(from, 1);
    next.splice(to, 0, active.id as string);
    setColumnOrder(next);
  }

  const shownCount = ordered.filter((c) => !hiddenColumns.has(c.key)).length;

  return createPortal(
    <div
      ref={ref}
      className="fixed w-[232px] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--background)] shadow-card-lg"
      style={{ top: pos.top, left: pos.left, zIndex: 9999 }}
    >
      <p className="border-b border-[var(--border)] px-3 py-2 text-[11px] text-[var(--muted-foreground)]">
        {shownCount} of {ordered.length} shown · drag to reorder
      </p>
      <div className="max-h-64 overflow-y-auto p-1">
        <DndContext
          id="column-visibility"
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={UP_AND_DOWN}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={ordered.map((c) => c.key)} strategy={verticalListSortingStrategy}>
            {ordered.map((c) => (
              <ColumnMenuRow
                key={c.key}
                column={c}
                hidden={hiddenColumns.has(c.key)}
                onToggle={() => toggleColumn(c.key)}
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>
    </div>,
    document.body,
  );
}

// --- Main header row ---

interface ColumnHeaderRowProps {
  columns: ColumnDef[];
  sort: Array<{ key: string; dir: SortDir }>;
  toggleSort: (key: string, opts?: { shiftKey?: boolean; dir?: "asc" | "desc" }) => void;
  /** Every rule in force, so a heading can say it is filtered. */
  rules: FilterRule[];
  onFilterColumn: (key: string) => void;
  toggleColumn: (key: string) => void;
  wrapped: ReadonlySet<string>;
  toggleWrap: (key: string) => void;
  /** Each shown column's width now, in pixels. */
  widths: number[];
  /** Called all through a drag, then once with `done` when the edge is let go. */
  onResize: (index: number, width: number, done: boolean) => void;
  /** Sprint 4.3 — drag-reorder via dnd-kit. Pass through from useDataTable. */
  setColumnOrder: (order: string[]) => void;
  columnOrder: string[];
  /** Sprint 4.3 — sticky-pin the first non-actions column to the left edge. */
  frozen?: boolean;
  /** No column menu and no moving columns: the person may not change the view . */
  locked?: boolean;
  /** Body container ref so double-click "fit-to-content" can measure cells. */
  bodyRef?: React.RefObject<HTMLElement | null>;
  /** Sprint 5.5 — group-by state + setter. */
  groupBy: string | null;
  setGroupBy: (key: string | null) => void;
  /** What was changed for everyone about each column's look, and how to change it . */
  looks?: Record<string, ColumnLook>;
  /** This column opens the record, so only its name and icon can change. */
  titleKey?: string;
  onLook?: (key: string, change: ColumnLookChange) => void;
  givenType?: (column: ColumnDef) => GivenType;
  /** Present only when the consumer owns its column list. */
  onRename?: (key: string, label: string) => void;
  onChangeType?: (key: string, type: ColumnType) => void;
  onSetIcon?: (key: string, icon: string | undefined) => void;
  onSetIdPrefix?: (key: string, prefix: string) => void;
  /** Section J7 polish — checkbox header rendered as the first column
   *  when bulk-actions are enabled. Sets/unsets selection for all rows
   *  on the current page. */
  selectionHeader?: React.ReactNode;
}

interface SortableColumnHeaderProps {
  col: ColumnDef;
  index: number;
  width: number;
  isSortable: boolean;
  filterCount: number;
  hasFilter: boolean;
  sort: Array<{ key: string; dir: SortDir }>;
  toggleSort: (key: string, opts?: { shiftKey?: boolean; dir?: "asc" | "desc" }) => void;
  onFilterColumn: (key: string) => void;
  /** What was changed for everyone about each column's look, and how to change it . */
  looks?: Record<string, ColumnLook>;
  titleKey?: string;
  onLook?: (key: string, change: ColumnLookChange) => void;
  givenType?: (column: ColumnDef) => GivenType;
  onRename?: (key: string, label: string) => void;
  onChangeType?: (key: string, type: ColumnType) => void;
  onSetIcon?: (key: string, icon: string | undefined) => void;
  onSetIdPrefix?: (key: string, prefix: string) => void;
  toggleColumn: (key: string) => void;
  columnConfigOpen: string | null;
  openColumnConfig: (key: string) => void;
  closeColumnConfig: () => void;
  isWrapped: boolean;
  toggleWrap: (key: string) => void;
  onResize: (index: number, width: number, done: boolean) => void;
  reorderable: boolean;
  locked?: boolean;
  bodyRef?: React.RefObject<HTMLElement | null>;
  /** Sprint 4.3 — when true, this header sticks left and gets a darker background. */
  frozen?: boolean;
  /** Sprint 5.5 — group-by support. */
  isGroupedBy: boolean;
  setGroupBy: (key: string | null) => void;
}

function SortableColumnHeader({
  col,
  index,
  width,
  isSortable,
  filterCount,
  hasFilter,
  sort,
  toggleSort,
  onFilterColumn,
  columnConfigOpen,
  openColumnConfig,
  closeColumnConfig,
  isWrapped,
  toggleWrap,
  onResize,
  reorderable,
  locked,
  bodyRef,
  frozen,
  isGroupedBy,
  setGroupBy,
  toggleColumn,
  looks,
  titleKey,
  onLook,
  givenType,
  onRename,
  onChangeType,
  onSetIcon,
  onSetIdPrefix,
}: SortableColumnHeaderProps) {
  const headerRef = useRef<HTMLDivElement | null>(null);
  // Drag-reorder hook. Disabled for non-reorderable columns (actions).
  const sortable = useSortable({ id: col.key, disabled: !reorderable });
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = sortable;

  // The heading plays the icon, not the glyph: a 14px hover target is not a
  // hover target. Same contract the hand-built animated icons use.
  const iconRef = useRef<IconHandle>(null);
  const sorted = sort.find((s) => s.key === col.key);

  const style: React.CSSProperties = {
    ...widthStyle(index),
    transform: CSS.Translate.toString(transform),
    transition,
    // Above the columns it passes, and as readable as before.
    ...(isDragging ? { zIndex: 10, background: "var(--accent)" } : {}),
    ...(frozen
      ? {
          position: "sticky",
          left: 0,
          zIndex: 11,
          background: "var(--muted)",
        }
      : {}),
  };

  /**
   * Sprint 4.3 — fit-to-content. Measure every body cell with this
   * column's data attribute and pick the widest. Add ~24px padding so
   * the result doesn't clip the cell's own padding.
   */
  function fitToContent() {
    const root = bodyRef?.current ?? document.body;
    const cells = root.querySelectorAll<HTMLElement>(`[data-col="${index}"]`);
    if (cells.length === 0) return;
    let max = 80; // header minimum
    // The cell clips its content, so its own width is just the column width
    // again; the widest thing inside it is what the text actually needs.
    cells.forEach((cell) => {
      for (const el of cell.querySelectorAll<HTMLElement>("*")) {
        if (el.scrollWidth > max) max = el.scrollWidth;
      }
    });
    onResize(index, Math.min(640, max + 24), true);
  }

  return (
    <div
      ref={(el) => {
        setNodeRef(el);
        headerRef.current = el;
      }}
      style={style}
      // Gustflow change (WCAG 4.1.2): pointer drag only on the heading; a role=button wrapper
      // around the heading's own button was a nested control.
      {...(reorderable ? { ...listeners } : {})}
      // The heading drives its own icon. Pointing at a 14px glyph to make it
      // move is not an interaction anyone can perform on purpose.
      onMouseEnter={() => iconRef.current?.startAnimation()}
      onMouseLeave={() => iconRef.current?.stopAnimation()}
      className="relative shrink-0 border-r border-[var(--border)] bg-muted px-3 py-2.5 text-left last:grow last:border-r-0"
      data-col={index}
      data-col-key={col.key}
      role="columnheader"
      aria-colindex={index + 1}
      aria-sort={sorted ? (sorted.dir === "asc" ? "ascending" : "descending") : undefined}
    >
      <div className="flex items-center gap-1">
        {/* A column of buttons has nothing to sort, filter or change, so its heading is only text. */}
        {col.type === "actions" ? (
          <span className="inline-flex min-h-6 items-center text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted-foreground)]">
            {col.label || <span className="sr-only">Actions</span>}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (columnConfigOpen === col.key) closeColumnConfig();
              else openColumnConfig(col.key);
            }}
            className={cn(
              "inline-flex min-h-6 min-w-0 items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.06em] whitespace-nowrap transition-colors",
              "cursor-pointer text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
              hasFilter && "text-primary",
            )}
          >
            {/* The property's icon, the way Notion labels its columns — the
                fastest way to see that "Updated" is a date and not text. */}
            <span
              aria-hidden
              title={`Type: ${columnTypeName(col)}`}
              data-icon={columnIconName(col)}
              className="inline-flex shrink-0"
            >
              <AnimatedLucide
                ref={iconRef}
                name={columnIconName(col) as never}
                size={14}
                trigger="manual"
                className="opacity-70"
              />
            </span>
            {/* In a column made narrow the name is cut, so it never pushes the table wider. */}
            <span className="truncate">{col.label}</span>
            {filterCount > 1 && (
              <span className="text-[10px] bg-primary text-primary-foreground rounded-full px-1 min-w-[16px] text-center leading-4">
                {filterCount}
              </span>
            )}
            {isSortable && <SortIcon column={col} sort={sort} />}
          </button>
        )}
      </div>

      {/* Resize handle — drag to resize, double-click to fit-to-content */}
      {col.type !== "actions" && (
        <div
          className="absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/30 active:bg-primary/50"
          // The heading is also a drag handle; without this a resize moves the column too.
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => {
            e.preventDefault();
            const startX = e.clientX;
            // The last column can be wider on screen than the width it was given.
            const startW = headerRef.current?.offsetWidth ?? width;
            function onMove(ev: MouseEvent) {
              onResize(index, startW + ev.clientX - startX, false);
            }
            function onUp(ev: MouseEvent) {
              // A click on the edge, without a drag, changes nothing.
              if (ev.clientX !== startX) onResize(index, startW + ev.clientX - startX, true);
              document.removeEventListener("mousemove", onMove);
              document.removeEventListener("mouseup", onUp);
            }
            document.addEventListener("mousemove", onMove);
            document.addEventListener("mouseup", onUp);
          }}
          onDoubleClick={(e) => {
            e.preventDefault();
            fitToContent();
          }}
          title="Drag to resize · double-click to fit content"
        />
      )}

      {/* The property menu */}
      {columnConfigOpen === col.key && (
        // The menu is a portal, but React events still bubble to the heading's
        // drag listeners: selecting text or pressing Space in the rename box would start a column move.
        <span
          className="contents"
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => (e.key === " " || e.key === "Enter") && e.stopPropagation()}
        >
          <PropertyMenu
            column={col}
            locked={locked}
            sort={sort}
            toggleSort={toggleSort}
            onFilterColumn={onFilterColumn}
            isWrapped={isWrapped}
            toggleWrap={toggleWrap}
            isGroupedBy={isGroupedBy}
            setGroupBy={setGroupBy}
            toggleColumn={toggleColumn}
            look={looks?.[col.key]}
            isTitle={col.key === titleKey}
            onLook={onLook}
            givenType={givenType?.(col)}
            onRename={onRename}
            onChangeType={onChangeType}
            onSetIcon={onSetIcon}
            onSetIdPrefix={onSetIdPrefix}
            onClose={closeColumnConfig}
            anchorRef={headerRef}
          />
        </span>
      )}
    </div>
  );
}

export function ColumnHeaderRow({
  columns,
  sort,
  toggleSort,
  rules,
  onFilterColumn,
  toggleColumn,
  wrapped,
  toggleWrap,
  widths,
  onResize,
  setColumnOrder,
  columnOrder,
  frozen,
  locked,
  bodyRef,
  groupBy,
  setGroupBy,
  selectionHeader,
  looks,
  titleKey,
  onLook,
  givenType,
  onRename,
  onChangeType,
  onSetIcon,
  onSetIdPrefix,
}: ColumnHeaderRowProps) {
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    // Reorder by moving `active` to the slot of `over` in the canonical
    // columnOrder. Includes hidden columns so the next reveal preserves
    // the user's intended position.
    const oldIndex = columnOrder.indexOf(active.id as string);
    const newIndex = columnOrder.indexOf(over.id as string);
    if (oldIndex === -1 || newIndex === -1) return;
    const next = [...columnOrder];
    next.splice(oldIndex, 1);
    next.splice(newIndex, 0, active.id as string);
    setColumnOrder(next);
  }

  // Reorderable items exclude the actions column.
  const reorderableKeys = columns.filter((c) => c.type !== "actions").map((c) => c.key);

  /**
   * The DndContext's id, which every sortable header points at through
   * `aria-describedby`.
   *
   * Left to itself dnd-kit numbers this per mount, so the server and the
   * client disagree and React throws the server HTML away. This used to be a
   * `useId()`, on the belief that useId agrees across the two — it only does
   * when the component sits at the same place in both trees, and a lazily
   * imported one does not. The column keys are the same on both sides
   * whatever wraps the table, so they are what the id is built from.
   */
  const dndId = `gf-dnd-${reorderableKeys.join("_")}`;

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={SIDEWAYS}
      onDragEnd={handleDragEnd}
      // dnd-kit's live region may not sit inside role="table". It is drawn only after mount.
      accessibility={{ container: typeof document === "undefined" ? undefined : document.body }}
    >
      <SortableContext items={reorderableKeys} strategy={horizontalListSortingStrategy}>
        <div
          role="row"
          className="flex sticky top-0 z-10 border-b border-[var(--border)] bg-muted shadow-[0_1px_0_0_var(--border),0_4px_10px_-8px_rgb(0_0_0/0.35)] group"
        >
          {selectionHeader}
          {columns.map((col, index) => {
            const isSortable = col.sortable !== false && col.type !== "actions";
            // How many of the bar's rules point at this column — so a
            // heading still says it is filtered, from the one filter model
            // rather than a second one of its own.
            const filterCount = rules.filter((r) => r.key === col.key).length;
            const hasFilter = filterCount > 0;

            return (
              <SortableColumnHeader
                key={col.key}
                col={col}
                index={index}
                width={widths[index]!}
                isSortable={isSortable}
                filterCount={filterCount}
                hasFilter={hasFilter}
                sort={sort}
                toggleSort={toggleSort}
                onFilterColumn={onFilterColumn}
                columnConfigOpen={menuOpen}
                openColumnConfig={setMenuOpen}
                closeColumnConfig={() => setMenuOpen(null)}
                isWrapped={wrapped.has(col.key)}
                toggleWrap={toggleWrap}
                onResize={onResize}
                reorderable={col.type !== "actions" && !locked}
                locked={locked}
                bodyRef={bodyRef}
                frozen={!!frozen && index === 0}
                isGroupedBy={groupBy === col.key}
                setGroupBy={setGroupBy}
                toggleColumn={toggleColumn}
                looks={looks}
                titleKey={titleKey}
                onLook={onLook}
                givenType={givenType}
                onRename={onRename}
                onChangeType={onChangeType}
                onSetIcon={onSetIcon}
                onSetIdPrefix={onSetIdPrefix}
              />
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
}
