"use client";

import { useState, type PointerEvent } from "react";
import { motion } from "motion/react";
import { Check, ImageOff, LayoutGrid, Table2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { SPRING, tween } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { CatalogueChip, CatalogueDef, ColumnDef } from "../types";
import { CellRenderer } from "./CellRenderer";
import { ShowMore } from "./Views";

type Row = Record<string, unknown>;
export type CatalogueView = "catalogue" | "table";

/** Catalogue / Table, drawn at the left of the toolbar; the underline slides between them. */
export function ViewTabs({
  view,
  onView,
  id,
}: {
  view: CatalogueView;
  onView: (v: CatalogueView) => void;
  id: string;
}) {
  const tabs = [
    { id: "catalogue" as const, label: "Catalogue", Icon: LayoutGrid },
    { id: "table" as const, label: "Table", Icon: Table2 },
  ];
  return (
    <nav aria-label="Views" className="-mb-px flex items-center gap-1">
      {tabs.map(({ id: v, label, Icon }) => {
        const on = v === view;
        return (
          <button
            key={v}
            type="button"
            aria-current={on ? "page" : undefined}
            onClick={() => onView(v)}
            className="group relative pb-1.5 text-sm outline-none"
          >
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2 py-1.5 transition-colors duration-200 group-hover:bg-muted/60 group-focus-visible:ring-2 group-focus-visible:ring-ring",
                on
                  ? "font-medium text-foreground"
                  : "text-muted-foreground group-hover:text-foreground",
              )}
            >
              <Icon className="size-4 transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110" />
              {label}
            </span>
            {on ? (
              <motion.span
                layoutId={`catalogue-tab-${id}`}
                transition={SPRING.default}
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-foreground"
              />
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}

const TONE: Record<NonNullable<CatalogueChip["tone"]>, string> = {
  ok: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  warn: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  bad: "bg-red-500/15 text-red-600 dark:text-red-400",
  neutral: "bg-muted text-muted-foreground",
};

/** Chips that come in one after another, a beat apart. */
function Chips({ chips }: { chips: CatalogueChip[] }) {
  return (
    <span className="flex min-w-0 flex-wrap gap-1">
      {chips.map((c, i) => (
        <motion.span
          key={`${c.label}-${i}`}
          initial={{ opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ ...tween("fast"), delay: 0.12 + i * 0.05 }}
          title={c.title}
          className={cn(
            "inline-flex items-baseline gap-1 rounded-md px-1.5 py-0.5 text-xs tabular-nums",
            TONE[c.tone ?? "neutral"],
            c.title && "cursor-help",
          )}
        >
          {c.label}
        </motion.span>
      ))}
    </span>
  );
}

/** A ribbon on the picture's corner: an icon-sized tab that slides open to its word on hover or tap. */
function Ribbon({ text, color }: { text: string; color?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.span
      initial={{ x: 12, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={tween("base")}
      role="img"
      aria-label={text}
      data-open={open || undefined}
      onPointerEnter={(e) => e.pointerType !== "touch" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType !== "touch" && setOpen(false)}
      onClick={(e) => {
        e.stopPropagation();
        setOpen(!open);
      }}
      style={{ background: color ?? "#b4483a" }}
      className="group/ribbon absolute right-0 top-2 flex cursor-default items-center py-1.5 pl-[13px] pr-[9px] text-white drop-shadow-sm [clip-path:polygon(0_0,100%_0,100%_100%,0_100%,9px_50%)]"
    >
      <span className="grid max-w-0 overflow-hidden text-xs font-medium whitespace-nowrap opacity-0 transition-[max-width,opacity,margin] duration-300 ease-out group-data-[open]/ribbon:mr-1.5 group-data-[open]/ribbon:max-w-28 group-data-[open]/ribbon:opacity-100">
        {text}
      </span>
      <span aria-hidden className="size-2 rounded-full bg-white/90" />
    </motion.span>
  );
}

function Picture({ src, alt }: { src?: string; alt: string }) {
  const [bad, setBad] = useState(false);
  return src && !bad ? (
    // eslint-disable-next-line @next/next/no-img-element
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

/** The hover action: hidden under the card's foot until the pointer arrives, then a tick when pressed. */
function ActionButton({ action, row }: { action: NonNullable<CatalogueDef["action"]>; row: Row }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        action.onClick(row);
        setDone(true);
        window.setTimeout(() => setDone(false), 1200);
      }}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium outline-none",
        "translate-y-1 opacity-0 transition-[opacity,transform,background-color] duration-200 ease-out",
        "group-hover/card:translate-y-0 group-hover/card:opacity-100 group-focus-within/card:translate-y-0 group-focus-within/card:opacity-100",
        "focus-visible:ring-2 focus-visible:ring-ring [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100",
        done ? "bg-emerald-500 text-white" : "bg-foreground text-background hover:bg-foreground/85",
      )}
    >
      <motion.span
        key={String(done)}
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={SPRING.snappy}
        className="inline-flex"
      >
        {done ? <Check className="size-3.5" /> : (action.icon ?? null)}
      </motion.span>
      {done ? (action.doneLabel ?? "Done") : action.label}
    </button>
  );
}

function Card({
  row,
  rowId,
  index,
  def,
  titleCol,
  fieldCols,
  onOpen,
  selected,
  onToggle,
  className,
}: {
  row: Row;
  rowId: string;
  index: number;
  def: CatalogueDef;
  titleCol?: ColumnDef;
  fieldCols: ColumnDef[];
  onOpen?: (row: Row) => void;
  selected?: boolean;
  onToggle?: () => void;
  className?: string;
}) {
  const title = String((titleCol ? row[titleCol.key] : "") ?? "");
  const chips = def.chips?.(row) ?? [];
  const ribbon = def.ribbon?.(row);
  // The glow follows the pointer through CSS variables, so a move costs no React render.
  const track = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
  };
  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      // Past the first dozen the cards arrive together: a long stagger makes the last page feel slow.
      transition={{ ...tween("slow"), delay: Math.min(index, 12) * 0.035 }}
      onPointerMove={track}
      data-row-id={rowId}
      onClick={onOpen ? () => onOpen(row) : undefined}
      className={cn(
        "group/card relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card",
        "transition-[translate,border-color,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:border-foreground/20 hover:shadow-[0_12px_32px_-12px_rgba(0,0,0,.45)]",
        onOpen && "cursor-pointer",
        selected && "border-primary ring-1 ring-primary",
        className,
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-300 group-hover/card:opacity-100"
        style={{
          background:
            "radial-gradient(240px circle at var(--x, 50%) var(--y, 0px), color-mix(in oklab, var(--foreground) 7%, transparent), transparent 70%)",
        }}
      />
      <div className="relative aspect-[4/3] overflow-hidden border-b border-border bg-muted">
        <Picture src={def.image(row)} alt={title} />
        {ribbon ? <Ribbon text={ribbon.text} color={ribbon.color} /> : null}
        {onToggle ? (
          <span
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "absolute left-2 top-2 z-20 grid size-7 place-items-center rounded-md bg-background/80 backdrop-blur transition-opacity duration-200",
              selected
                ? "opacity-100"
                : "opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100 [@media(hover:none)]:opacity-100",
            )}
          >
            <Checkbox
              aria-label={`Select ${title}`}
              checked={!!selected}
              onCheckedChange={onToggle}
              animateIn={false}
            />
          </span>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        <div className="min-w-0">
          <h3 className="text-sm font-medium leading-snug [overflow-wrap:anywhere]">
            {onOpen ? (
              // A real button, so the card can be opened from the keyboard too.
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen(row);
                }}
                className="rounded-sm text-left underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                {title || "Untitled"}
              </button>
            ) : (
              title || <span className="text-muted-foreground">Untitled</span>
            )}
          </h3>
          {def.subtitle ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{def.subtitle(row)}</p>
          ) : null}
        </div>
        {fieldCols.length ? (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 text-xs">
            {fieldCols.map((col) => (
              <div key={col.key} className="contents">
                <dt className="text-muted-foreground">{col.label}</dt>
                <dd className="min-w-0 overflow-hidden">
                  <CellRenderer column={col} value={row[col.key]} row={row} isWrapped={false} />
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <Chips chips={chips} />
          {def.action ? <ActionButton action={def.action} row={row} /> : null}
        </div>
      </div>
    </motion.article>
  );
}

/** The same rows as the table, as picture cards: filters, search, sort and paging all carry over. */
export function CatalogueGrid({
  rows,
  columns,
  def,
  titleKey,
  rowId,
  rowClassName,
  onRowClick,
  selectedIds,
  onToggle,
}: {
  rows: Row[];
  columns: ColumnDef[];
  def: CatalogueDef;
  titleKey?: string;
  rowId: (row: Row) => string;
  rowClassName?: (row: Row) => string | undefined;
  onRowClick?: (row: Row) => void;
  selectedIds?: ReadonlySet<string>;
  onToggle?: (id: string) => void;
}) {
  const titleCol =
    columns.find((c) => c.key === (def.title ?? titleKey)) ??
    columns.find((c) => c.type === "title");
  const fieldCols = (def.fields ?? [])
    .map((k) => columns.find((c) => c.key === k))
    .filter((c): c is ColumnDef => !!c);
  // a long list draws in steps, so thousands of pictures are not loaded at once
  const [max, setMax] = useState(60);
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
        {rows.slice(0, max).map((row, i) => {
          const id = rowId(row);
          return (
            <Card
              key={id || i}
              row={row}
              rowId={id}
              index={i}
              def={def}
              titleCol={titleCol}
              fieldCols={fieldCols}
              onOpen={onRowClick}
              selected={selectedIds?.has(id)}
              onToggle={onToggle ? () => onToggle(id) : undefined}
              className={rowClassName?.(row)}
            />
          );
        })}
      </div>
      <ShowMore left={rows.length - max} step={60} onMore={() => setMax(max + 60)} />
    </>
  );
}
