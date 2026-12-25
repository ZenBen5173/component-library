"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardCode,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { cn } from "@/lib/utils";
import type { ColumnDef } from "../types";
import { groupValues, NO_VALUE, type Row } from "../rows";

/** Lets people move a card to another column of the board (issue 303). */
export type CardMove = {
  /** The columns a board may be grouped by for a card to move; under any other one it stays put. */
  by: string[];
  /** Saves the new value. The server decides: a card it refuses goes back, and the message shows. */
  to: (
    row: Row,
    key: string,
    value: string,
  ) => Promise<{ ok: true } | { ok: false; message: string }>;
  /** False for a column this card can never go to. Left out: every column but the one without a value. */
  allowed?: (row: Row, key: string, value: string) => boolean;
};

type Moved = Record<string, { key: string; from: string; to: string; no: number; saved?: boolean }>;
const valueOf = (row: Row, col: ColumnDef) => groupValues(col, row[col.key])[0] ?? NO_VALUE;

/**
 * The moves that still show once new rows came. A saved one is over, whatever the row now says: the
 * action may have asked for an approval instead, or a colleague put the card back. One that is still
 * being saved stays until the row changes.
 */
export function movesLeft(
  moved: Moved,
  rows: Row[],
  col: ColumnDef,
  rowId: (r: Row) => string,
): Moved {
  const now = new Map(rows.map((r) => [rowId(r), r]));
  return Object.fromEntries(
    Object.entries(moved).filter(([id, m]) => {
      const row = now.get(id);
      return row && !m.saved && m.key === col.key && valueOf(row, col) === m.from;
    }),
  );
}

/**
 * The rows with the moves that are being saved already done, until new rows come from the server.
 */
export function useCardMoves(
  rows: Row[],
  col: ColumnDef,
  rowId: (r: Row) => string,
  move?: CardMove,
) {
  const [moved, setMoved] = useState<Moved>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [seen, setSeen] = useState(rows);
  const count = useRef(0);
  if (seen !== rows) {
    setSeen(rows);
    const left = movesLeft(moved, rows, col, rowId);
    if (Object.keys(left).length < Object.keys(moved).length) setMoved(left);
  }
  const can = !!move?.by.includes(col.key) && col.type !== "multi_select";
  const shown = Object.keys(moved).length
    ? rows.map((r) => {
        const m = moved[rowId(r)];
        return m && m.key === col.key ? { ...r, [col.key]: m.to } : r;
      })
    : rows;
  const to = async (row: Row, value: string) => {
    const id = rowId(row);
    const no = ++count.current;
    // The card may have moved already: what the server had before that is what counts.
    const from = valueOf(rows.find((r) => rowId(r) === id) ?? row, col);
    setProblem(null);
    setMoved((m) => ({ ...m, [id]: { key: col.key, from, to: value, no } }));
    const r = await move!.to(row, col.key, value).catch(() => ({
      ok: false as const,
      message: "The card could not be moved. Please try again.",
    }));
    // Only this move: the card may have been moved again meanwhile.
    setMoved((m) => {
      const { [id]: mine, ...others } = m;
      if (mine?.no !== no) return m;
      return r.ok ? { ...others, [id]: { ...mine, saved: true } } : others;
    });
    if (!r.ok) setProblem(r.message);
  };
  return {
    rows: shown,
    problem,
    move: can
      ? {
          to,
          allowed: (row: Row, value: string) =>
            move!.allowed ? move!.allowed(row, col.key, value) : value !== NO_VALUE,
        }
      : undefined,
  };
}

type Held = { row: Row; lane: string; band: string };

// The mouse says where a card goes; from the keyboard it is the nearest column.
const where: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : closestCenter(args);

/** Left and right go one column on, past those this card cannot go to. */
const byKeyboard: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  const step = event.code === KeyboardCode.Right ? 1 : event.code === KeyboardCode.Left ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const lanes = context.droppableContainers
    .getEnabled()
    .flatMap((c) => context.droppableRects.get(c.id) ?? [])
    .sort((a, b) => a.left - b.left);
  const at = context.over ? context.droppableRects.get(context.over.id) : undefined;
  const now = at?.left ?? currentCoordinates.x;
  const next = lanes.filter((l) => (step > 0 ? l.left > now + 1 : l.left < now - 1));
  const lane = step > 0 ? next[0] : next.at(-1);
  return lane && { x: lane.left + 8, y: lane.top + 8 };
};

/** The board around cards that can move, with the copy that follows the mouse. */
export function BoardMoves({
  children,
  onMove,
  card,
  nameOf,
}: {
  children: ReactNode;
  onMove: (row: Row, value: string) => void;
  /** How the card in the hand looks. */
  card: (row: Row) => ReactNode;
  nameOf: (row: Row) => string;
}) {
  const [held, setHeld] = useState<Row | null>(null);
  const sensors = useSensors(
    // A short way or a short wait first, so a click still opens the card and a swipe still scrolls.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: byKeyboard,
      // Enter opens the card, as before.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );
  const say = (data: unknown) => nameOf((data as Held).row);
  const lane = (data: unknown) => (data as { label?: string } | undefined)?.label;
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={where}
      onDragStart={({ active }) => setHeld((active.data.current as Held).row)}
      onDragCancel={() => setHeld(null)}
      onDragEnd={({ active, over }) => {
        setHeld(null);
        const from = active.data.current as Held;
        const to = over?.data.current as { lane: string } | undefined;
        if (to && to.lane !== from.lane) onMove(from.row, to.lane);
      }}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "Enter opens the card. Space picks it up, the left and right arrows choose a column, Space puts it down, and Escape leaves it where it was.",
        },
        announcements: {
          onDragStart: ({ active }) => `Picked up ${say(active.data.current)}.`,
          onDragOver: ({ active, over }) =>
            over ? `${say(active.data.current)} is over ${lane(over.data.current)}.` : undefined,
          onDragEnd: ({ active, over }) =>
            over
              ? `Put ${say(active.data.current)} in ${lane(over.data.current)}.`
              : `${say(active.data.current)} stays where it was.`,
          onDragCancel: ({ active }) => `${say(active.data.current)} stays where it was.`,
        },
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {held && (
          <div className="flex w-full cursor-grabbing flex-col gap-2 rounded-md border border-input bg-card px-3 py-3 text-left shadow-[0_12px_32px_-12px_rgba(0,0,0,.45)]">
            {card(held)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

/** What a card needs to be picked up: spread `handle` on it. */
export function MovableCard({
  id,
  held,
  children,
}: {
  id: string;
  held: Held;
  children: (drag: {
    ref: (el: HTMLElement | null) => void;
    handle: object;
    away: boolean;
  }) => ReactNode;
}) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id, data: held });
  return children({ ref: setNodeRef, handle: { ...attributes, ...listeners }, away: isDragging });
}

/** A column of the board that takes cards. In a board with rows across, a card stays in its row. */
export function DropLane({
  id,
  lane,
  label,
  band,
  allowed,
  className,
  children,
  ...rest
}: {
  id: string;
  lane: string;
  label: string;
  band: string;
  allowed: (row: Row, value: string) => boolean;
  className?: string;
  children: ReactNode;
} & Record<`aria-${string}` | "role", string | undefined>) {
  const [closed, setClosed] = useState(false);
  const { setNodeRef, isOver, active } = useDroppable({
    id,
    data: { lane, label },
    disabled: closed,
  });
  const held = active?.data.current as Held | undefined;
  const shut = !!held && (held.band !== band || (held.lane !== lane && !allowed(held.row, lane)));
  if (shut !== closed) setClosed(shut);
  return (
    <div
      ref={setNodeRef}
      {...rest}
      className={cn(
        className,
        "transition-[opacity,box-shadow] duration-150",
        shut && "opacity-40",
        isOver && held?.lane !== lane && "ring-2 ring-ring/50 ring-inset",
      )}
    >
      {children}
    </div>
  );
}
