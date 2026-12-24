"use client";

import { useRef, useState, type RefObject } from "react";
import { motion, Reorder, useDragControls } from "motion/react";
import {
  ArrowLeft,
  CalendarDays,
  ChartColumn,
  ChartGantt,
  ArrowRight,
  Check,
  CopyPlus,
  KanbanSquare,
  LayoutGrid,
  Link,
  List,
  Plus,
  Table2,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SPRING } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { FIRST_VIEW, isBuiltIn, type Layout, type SavedView, type ViewChange } from "../types";

export const LAYOUT_CHOICES: Record<Layout, { label: string; icon: LucideIcon }> = {
  table: { label: "Table", icon: Table2 },
  board: { label: "Board", icon: KanbanSquare },
  gallery: { label: "Gallery", icon: LayoutGrid },
  list: { label: "List", icon: List },
  calendar: { label: "Calendar", icon: CalendarDays },
  timeline: { label: "Timeline", icon: ChartGantt },
  chart: { label: "Chart", icon: ChartColumn },
};
export const VIEW_NAME_MAX = 40;

const ITEM =
  "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-40";
const TAB =
  "inline-flex h-8 max-w-52 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const tabLook = (active: boolean) =>
  active
    ? "bg-accent font-medium text-foreground"
    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground";

type TabsProps = {
  views: SavedView[];
  active: SavedView;
  /** The layout a view opens in, for its icon. */
  layoutOf: (view: SavedView) => Layout;
  layouts: Layout[];
  onShow: (key: string) => void;
  linkTo: (key: string) => string;
  busy: boolean;
  /** Only for people who may change views for everyone. */
  edit?: {
    change: (what: ViewChange) => Promise<boolean>;
    add: (name: string, layout: Layout) => Promise<boolean>;
    /** Copies the open view as it looks now, unsaved changes included. */
    duplicate: () => Promise<boolean>;
  };
};

function TabFace({ view, layout, on }: { view: SavedView; layout: Layout; on: boolean }) {
  const { icon: Icon } = LAYOUT_CHOICES[layout];
  return (
    <>
      <Icon aria-hidden className={cn("size-4 shrink-0", on && "text-gold")} />
      <span className="truncate">{view.name}</span>
    </>
  );
}

/** The open view's own menu: name, copy, order, link and delete. A built-in view has only its link. */
function ViewMenu({ onDone, ...p }: TabsProps & { onDone: () => void }) {
  const { views, active, edit, busy } = p;
  const [name, setName] = useState(active.name);
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  // Views from code keep their place: moving goes among the saved views only.
  const saved = views.filter((v) => !isBuiltIn(v.key));
  const at = saved.indexOf(active);
  const fixed = isBuiltIn(active.key);
  const rename = async () => {
    const next = name.trim();
    if (next && next !== active.name) await edit!.change({ do: "save", ...active, name: next });
    onDone();
  };
  const move = (by: number) => {
    const keys = saved.map((v) => v.key);
    keys.splice(at + by, 0, keys.splice(at, 1)[0]!);
    void edit!.change({ do: "order", keys });
  };
  if (sure)
    return (
      <div className="space-y-3 p-2">
        <p className="text-sm">
          Delete “{active.name}” for everyone? The rows themselves are not touched.
        </p>
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setSure(false)}>
            Keep
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={busy}
            onClick={async () => {
              await edit!.change({ do: "delete", key: active.key });
              onDone();
            }}
          >
            Delete view
          </Button>
        </div>
      </div>
    );
  const link = (
    <button
      type="button"
      className={ITEM}
      onClick={async () => {
        await navigator.clipboard.writeText(p.linkTo(active.key));
        setCopied(true);
      }}
    >
      {copied ? (
        <Check className="size-4 text-primary" />
      ) : (
        <Link className="size-4 text-muted-foreground" />
      )}
      {copied ? "Link copied" : "Copy link to view"}
    </button>
  );
  if (fixed) return link;
  return (
    <>
      <form
        className="flex gap-1 p-1"
        onSubmit={(e) => {
          e.preventDefault();
          void rename();
        }}
      >
        <Input
          aria-label="View name"
          value={name}
          maxLength={VIEW_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          className="h-8"
        />
        <Button
          type="submit"
          size="sm"
          className="h-8"
          disabled={busy || !name.trim() || name.trim() === active.name}
        >
          Rename
        </Button>
      </form>
      <div className="my-1 border-t border-border" />
      <button
        type="button"
        className={ITEM}
        disabled={busy}
        onClick={async () => {
          await edit!.duplicate();
          onDone();
        }}
      >
        <CopyPlus className="size-4 text-muted-foreground" />
        Duplicate
      </button>
      {link}
      <button type="button" className={ITEM} disabled={busy || at === 0} onClick={() => move(-1)}>
        <ArrowLeft className="size-4 text-muted-foreground" />
        Move left
      </button>
      <button
        type="button"
        className={ITEM}
        disabled={busy || at === saved.length - 1}
        onClick={() => move(1)}
      >
        <ArrowRight className="size-4 text-muted-foreground" />
        Move right
      </button>
      {active.key !== FIRST_VIEW && (
        <>
          <div className="my-1 border-t border-border" />
          <button
            type="button"
            className={cn(ITEM, "text-red-600 hover:bg-red-500/10 dark:text-red-400")}
            onClick={() => setSure(true)}
          >
            <Trash2 className="size-4" />
            Delete view
          </button>
        </>
      )}
    </>
  );
}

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
  const [open, setOpen] = useState(false);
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
  if (!active) return tab;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{tab}</PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1">
        <ViewMenu {...p} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function AddView({ layouts, busy, edit }: Pick<TabsProps, "layouts" | "busy" | "edit">) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [layout, setLayout] = useState<Layout>(layouts[0]!);
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setName("");
        setLayout(layouts[0]!);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Add a view"
          title="Add a view"
          className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            await edit!.add(name.trim() || LAYOUT_CHOICES[layout].label, layout);
            setOpen(false);
          }}
        >
          <Input
            aria-label="View name"
            placeholder={LAYOUT_CHOICES[layout].label}
            value={name}
            maxLength={VIEW_NAME_MAX}
            onChange={(e) => setName(e.target.value)}
            className="h-8"
          />
          {layouts.length > 1 && (
            <div role="group" aria-label="Layout" className="grid grid-cols-4 gap-1">
              {layouts.map((l) => {
                const { icon: Icon, label } = LAYOUT_CHOICES[l];
                return (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={l === layout}
                    onClick={() => setLayout(l)}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-md border px-1 py-2 text-xs transition-colors",
                      l === layout
                        ? "border-transparent bg-accent font-medium text-foreground [&_svg]:text-gold"
                        : "border-transparent text-muted-foreground hover:bg-accent",
                    )}
                  >
                    <Icon aria-hidden className="size-4" />
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          <Button type="submit" size="sm" className="w-full" disabled={busy}>
            Add for everyone
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/** The tabs of people who may change views. The order they drag to is saved when they let go. */
function EditableTabs(p: TabsProps) {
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
  );
}

/** The table's views as tabs. Clicking the open one shows its menu to people who may change it. */
export function ViewTabs(p: TabsProps) {
  return (
    <motion.nav
      layoutScroll
      aria-label="Views"
      className="flex min-w-0 items-center gap-0.5 overflow-x-auto"
    >
      {p.edit ? (
        <EditableTabs {...p} />
      ) : (
        p.views.map((v) => (
          <button
            key={v.key}
            type="button"
            aria-current={v === p.active ? "true" : undefined}
            onClick={() => p.onShow(v.key)}
            className={cn(TAB, tabLook(v === p.active))}
          >
            <TabFace view={v} layout={p.layoutOf(v)} on={v === p.active} />
          </button>
        ))
      )}
      {p.edit && <AddView layouts={p.layouts} busy={p.busy} edit={p.edit} />}
    </motion.nav>
  );
}
