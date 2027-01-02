"use client";

import { useRef, useState, type RefObject } from "react";
import { motion, Reorder, useDragControls } from "motion/react";
import { ScrollMore } from "@/components/scroll-more";
import { SPRING } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { isBuiltIn, type SavedView } from "../types";
import { ActiveTab, AddView, NAV, NAV_BOX, TAB, TabFace, tabLook, type TabsProps } from "./ViewTabs";

/**
 * A tab that can be dragged along the row with a mouse. It stays inside the row and as readable as
 * before, the others slide out of its way, and it glides into its place when let go. By touch the
 * row scrolls instead, and the menu's Move left and Move right do the same job.
 */
function EditableTab({
  view,
  row,
  place,
  onDropped,
  ...p
}: TabsProps & {
  view: SavedView;
  row: RefObject<HTMLDivElement | null>;
  /** Changes only when a tab's place or width can have, so nothing else makes the tabs slide. */
  place: string;
  onDropped: () => void;
}) {
  const [dragging, setDragging] = useState(false);
  // Only a held tab has limits: they do not know that the row has scrolled, and would push the last
  // tab over the one before it.
  const [held, setHeld] = useState(false);
  const moved = useRef(false);
  const controls = useDragControls();
  const active = view === p.active;
  const tab = (
    <Reorder.Item
      as="button"
      value={view.key}
      type="button"
      layout="position"
      layoutDependency={place}
      transition={SPRING.snappy}
      dragListener={false}
      dragControls={controls}
      dragConstraints={held ? row : undefined}
      dragElastic={0}
      dragMomentum={false}
      onPointerDown={(e) => {
        moved.current = false;
        if (e.pointerType !== "mouse" || e.button !== 0 || p.busy || isBuiltIn(view.key)) return;
        setHeld(true);
        controls.start(e);
      }}
      onPointerUp={() => setHeld(false)}
      onDragStart={() => {
        moved.current = true;
        setDragging(true);
      }}
      onDragEnd={() => {
        setDragging(false);
        setHeld(false);
        onDropped();
      }}
      // Letting go after a drag is not a click on the tab.
      onClickCapture={(e) => {
        if (!moved.current) return;
        moved.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      aria-current={active ? "true" : undefined}
      title={active && !dragging ? "View options" : undefined}
      onClick={active ? undefined : () => p.onShow(view.key)}
      className={cn(
        TAB,
        tabLook(active),
        dragging &&
          "cursor-grabbing bg-accent text-foreground hover:bg-accent focus-visible:ring-0",
      )}
    >
      <TabFace view={view} layout={p.layoutOf(view)} on={active} />
    </Reorder.Item>
  );
  return active ? <ActiveTab {...p}>{tab}</ActiveTab> : tab;
}

/**
 * The tabs on a computer of people who may change views. The order they drag to is saved when they let go.
 * On its own, so that a phone does not load `motion` for it.
 */
export function DragTabs(p: TabsProps) {
  const nav = useRef<HTMLElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [from, setFrom] = useState(p.views);
  const [order, setOrder] = useState(() => p.views.map((v) => v.key));
  if (from !== p.views) {
    setFrom(p.views);
    setOrder(p.views.map((v) => v.key));
  }
  const views = order.flatMap((key) => p.views.find((v) => v.key === key) ?? []);
  const place = views.map((v) => `${v.key} ${v.name}`).join();
  const dropped = () => {
    if (order.some((key, i) => key !== p.views[i]?.key))
      void p.edit!.change({ do: "order", keys: order });
  };
  return (
    <div className={NAV_BOX}>
    <motion.nav ref={nav} layoutScroll aria-label="Views" className={NAV}>
      <Reorder.Group
        as="div"
        ref={row}
        axis="x"
        values={order}
        onReorder={setOrder}
        className="flex shrink-0 items-center gap-0.5"
      >
        {views.map((v) => (
          <EditableTab key={v.key} {...p} view={v} row={row} place={place} onDropped={dropped} />
        ))}
      </Reorder.Group>
      <AddView layouts={p.layouts} busy={p.busy} edit={p.edit} />
    </motion.nav>
      <ScrollMore targetRef={nav} />
    </div>
  );
}
