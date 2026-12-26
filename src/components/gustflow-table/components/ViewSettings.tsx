"use client";

/**
 * one "view settings" icon, like Notion's database menu. Everything that changes how the list is laid out
 * (not what is in it: search, filter and sort keep their own icons) sits here, page by page:
 *   Layout (Table / Board) · Properties (show / hide) · Group by (+ hide empty groups) · Card shows (board) ·
 *   Export (Excel, CSV, PDF, copy, JSON) · Import (a file, or rows pasted from a spreadsheet).
 * Each section only shows when the page hands it in, so the same menu fits the table on its own and a page's board.
 */
import { useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Download,
  FileUp,
  Upload,
  LayoutGrid,
  LayoutList,
  Rows3,
  Eye,
  EyeOff,
  type LucideIcon,
} from "lucide-react";
import { Settings as Settings2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Swap } from "@/lib/presence";
import { cn } from "@/lib/utils";

export type Choice = { value: string; label: string; icon?: LucideIcon };
/** One more thing to choose for a layout, with a page of its own: a chart's kind, a calendar's date. */
export type Picker = {
  key: string;
  name: string;
  icon: LucideIcon;
  value: string | null;
  options: Choice[];
  onChange: (v: string | null) => void;
  /** What choosing nothing is called. Left out: something is always chosen. */
  none?: string;
};
export type Toggle = { key: string; label: string; on: boolean };
export type ViewSettingsProps = {
  layout?: { value: string; options: Choice[]; onChange: (v: string) => void };
  properties?: { items: Toggle[]; onToggle: (key: string) => void };
  group?: {
    value: string | null;
    options: Choice[];
    onChange: (v: string | null) => void;
    hideEmpty?: boolean;
    onHideEmpty?: (on: boolean) => void;
    /** a board always groups */ always?: boolean;
  };
  card?: { items: Toggle[]; onToggle: (key: string) => void };
  pickers?: Picker[];
  /** download / copy the rows (all of them after search and filter, or the ticked ones) */
  exports?: {
    key: string;
    label: string;
    hint: string;
    icon: LucideIcon;
    run: () => void | Promise<void>;
  }[];
  /** add rows from a file or a paste; resolves to how many were added */
  imports?: { run: (src: File | string) => Promise<number> };
};
type Page =
  "main" | "layout" | "properties" | "group" | "card" | "export" | "import" | `pick-${string}`;

const ROW =
  "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-accent";

export function ViewSettings(p: ViewSettingsProps) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<Page>("main");
  const [done, setDone] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const runImport = async (src: File | string) => {
    setBusy(true);
    setMsg(null);
    try {
      const n = await p.imports!.run(src);
      setMsg({ ok: true, text: `Added ${n} row${n === 1 ? "" : "s"}` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not read that" });
    } finally {
      setBusy(false);
    }
  };
  const go = (to: Page) => setPage(to);
  const shown = (t: Toggle[]) => t.filter((x) => x.on).length;
  const label = (o: Choice[], v: string | null) => o.find((x) => x.value === v)?.label;

  // one row on the first page: name, what it is set to, an arrow into its own page
  const Nav = ({
    to,
    name,
    now,
    icon: Icon,
  }: {
    to: Page;
    name: string;
    now?: string;
    icon: LucideIcon;
  }) => (
    <button type="button" onClick={() => go(to)} className={cn(ROW, "group/row")}>
      <Icon className="size-4 text-muted-foreground transition-[color,transform] duration-200 group-hover/row:scale-110 group-hover/row:text-foreground" />
      <span className="flex-1">{name}</span>
      {now ? <span className="max-w-32 truncate text-muted-foreground">{now}</span> : null}
      <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover/row:translate-x-0.5" />
    </button>
  );
  const Head = ({ title }: { title: string }) => (
    <button
      type="button"
      onClick={() => go("main")}
      className="mb-1 flex w-full items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-accent"
    >
      <ChevronLeft className="size-4 text-muted-foreground" />
      {title}
    </button>
  );
  const Pick = ({
    on,
    icon: Icon,
    children,
    onClick,
  }: {
    on: boolean;
    icon?: LucideIcon;
    children: ReactNode;
    onClick: () => void;
  }) => (
    <button type="button" onClick={onClick} className={ROW}>
      {Icon ? <Icon className="size-4 text-muted-foreground" /> : null}
      <span className="flex-1">{children}</span>
      {on ? <Check className="size-4 text-primary" /> : null}
    </button>
  );
  const Switch = ({
    on,
    onChange,
    children,
  }: {
    on: boolean;
    onChange: (on: boolean) => void;
    children: ReactNode;
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={ROW}
    >
      <span className="flex-1">{children}</span>
      <span
        className={cn(
          "relative h-4 w-7 rounded-full transition-colors",
          on ? "bg-gold-solid" : "bg-muted-foreground/30",
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 top-0.5 size-3 rounded-full bg-white shadow transition-[translate] duration-200 ease-expressive motion-reduce:transition-none",
            on && "translate-x-3",
          )}
        />
      </span>
    </button>
  );
  const Eyes = ({ items, onToggle }: { items: Toggle[]; onToggle: (k: string) => void }) => (
    <div className="max-h-72 overflow-y-auto">
      {items.map((x) => (
        <button
          key={x.key}
          type="button"
          onClick={() => onToggle(x.key)}
          className={cn(ROW, !x.on && "text-muted-foreground")}
        >
          <span className="flex-1 truncate">{x.label}</span>
          {x.on ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
        </button>
      ))}
    </div>
  );

  const body: Partial<Record<Page, ReactNode>> = {
    main: (
      <>
        <p className="px-2 pb-1 pt-1 text-xs font-medium text-muted-foreground">View settings</p>
        {p.layout ? (
          <Nav
            to="layout"
            name="Layout"
            icon={p.layout.options.find((o) => o.value === p.layout!.value)?.icon ?? LayoutGrid}
            now={label(p.layout.options, p.layout.value)}
          />
        ) : null}
        {p.properties ? (
          <Nav
            to="properties"
            name="Properties"
            icon={Eye}
            now={`${shown(p.properties.items)} shown`}
          />
        ) : null}
        {p.group ? (
          <Nav
            to="group"
            name="Group"
            icon={Rows3}
            now={label(p.group.options, p.group.value) ?? "None"}
          />
        ) : null}
        {p.pickers?.map((x) => (
          <Nav
            key={x.key}
            to={`pick-${x.key}`}
            name={x.name}
            icon={x.icon}
            now={label(x.options, x.value) ?? x.none}
          />
        ))}
        {p.card ? (
          <Nav
            to="card"
            name="Card shows"
            icon={LayoutList}
            now={`${shown(p.card.items)} fields`}
          />
        ) : null}
        {p.exports?.length ? (
          <>
            <div className="my-1 border-t border-border" />
            <Nav to="export" name="Export" icon={Download} />
            {p.imports ? <Nav to="import" name="Import" icon={Upload} /> : null}
          </>
        ) : p.imports ? (
          <>
            <div className="my-1 border-t border-border" />
            <Nav to="import" name="Import" icon={Upload} />
          </>
        ) : null}
      </>
    ),
    layout: p.layout ? (
      <>
        <Head title="Layout" />
        {p.layout.options.map((o) => (
          <Pick
            key={o.value}
            on={o.value === p.layout!.value}
            icon={o.icon}
            onClick={() => p.layout!.onChange(o.value)}
          >
            {o.label}
          </Pick>
        ))}
      </>
    ) : null,
    properties: p.properties ? (
      <>
        <Head title="Properties" />
        <Eyes {...p.properties} />
      </>
    ) : null,
    group: p.group ? (
      <>
        <Head title="Group by" />
        {p.group.options.map((o) => (
          <Pick
            key={o.value}
            on={o.value === p.group!.value}
            icon={o.icon}
            onClick={() => p.group!.onChange(o.value)}
          >
            {o.label}
          </Pick>
        ))}
        {p.group.value !== null && !p.group.always ? (
          <Pick on={false} onClick={() => p.group!.onChange(null)}>
            <span className="text-muted-foreground">No grouping</span>
          </Pick>
        ) : null}
        {p.group.onHideEmpty ? (
          <>
            <div className="my-1 border-t border-border" />
            <Switch on={!!p.group.hideEmpty} onChange={p.group.onHideEmpty}>
              Hide empty groups
            </Switch>
          </>
        ) : null}
      </>
    ) : null,
    card: p.card ? (
      <>
        <Head title="Card shows" />
        <Eyes {...p.card} />
      </>
    ) : null,
    export: p.exports ? (
      <>
        <Head title="Export" />
        {p.exports.map((x) => (
          <button
            key={x.key}
            type="button"
            onClick={async () => {
              await x.run();
              if (x.key === "copy") {
                setDone(x.key);
                setTimeout(() => setDone(""), 1400);
              } else setOpen(false);
            }}
            className={cn(ROW, "group/row")}
          >
            <x.icon className="size-4 text-muted-foreground transition-transform group-hover/row:-translate-y-px" />
            <span className="flex-1">{done === x.key ? "Copied" : x.label}</span>
            {done === x.key ? (
              <Check className="size-4 text-primary" />
            ) : (
              <span className="text-xs text-muted-foreground">{x.hint}</span>
            )}
          </button>
        ))}
      </>
    ) : null,
    import: p.imports ? (
      <>
        <Head title="Import" />
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.csv,.tsv,.txt,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void runImport(f);
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className={cn(ROW, "group/row disabled:opacity-50")}
        >
          <FileUp className="size-4 text-muted-foreground transition-transform group-hover/row:-translate-y-px" />
          <span className="flex-1">File</span>
          <span className="text-xs text-muted-foreground">.xlsx .csv .json</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            try {
              const t = await navigator.clipboard.readText();
              if (!t.trim()) return setMsg({ ok: false, text: "Clipboard is empty" });
              void runImport(t);
            } catch {
              setMsg({ ok: false, text: "Allow clipboard access to paste" });
            }
          }}
          className={cn(ROW, "group/row disabled:opacity-50")}
        >
          <ClipboardPaste className="size-4 text-muted-foreground transition-transform group-hover/row:-translate-y-px" />
          <span className="flex-1">Paste rows</span>
          <span className="text-xs text-muted-foreground">from Excel</span>
        </button>
        <Swap
          // The kind goes with the words, so the old line keeps its look while it goes.
          id={busy ? "busy:Reading…" : msg ? `${msg.ok ? "ok" : "bad"}:${msg.text}` : ""}
          enter="animate-in fade-in-0 duration-200 ease-expressive motion-safe:slide-in-from-top-1"
          leave="animate-out fade-out-0 fill-mode-forwards duration-200 ease-expressive"
          className="block"
        >
          {(line) => {
            if (!line) return null;
            const kind = line.slice(0, line.indexOf(":"));
            return (
              <span
                className={cn(
                  "flex items-center gap-1.5 px-2 pb-1 pt-1.5 text-xs",
                  kind === "busy"
                    ? "text-muted-foreground"
                    : kind === "ok"
                      ? "text-primary"
                      : "text-destructive",
                )}
              >
                {kind === "ok" ? <Check className="size-3.5" /> : null}
                {line.slice(kind.length + 1)}
              </span>
            );
          }}
        </Swap>
        <p className="px-2 pb-1 pt-1 text-xs text-muted-foreground">First row = column names</p>
      </>
    ) : null,
  };

  if (
    !p.layout &&
    !p.properties &&
    !p.group &&
    !p.card &&
    !p.pickers?.length &&
    !p.exports?.length &&
    !p.imports
  )
    return null;
  const pageBody = (at: Page) => {
    const picker = p.pickers?.find((x) => at === `pick-${x.key}`);
    return picker ? (
      <>
        <Head title={picker.name} />
        <div className="max-h-72 overflow-y-auto">
          {picker.none !== undefined && (
            <Pick on={picker.value === null} onClick={() => picker.onChange(null)}>
              <span className="text-muted-foreground">{picker.none}</span>
            </Pick>
          )}
          {picker.options.map((o) => (
            <Pick
              key={o.value}
              on={o.value === picker.value}
              icon={o.icon}
              onClick={() => picker.onChange(o.value)}
            >
              {o.label}
            </Pick>
          ))}
        </div>
      </>
    ) : (
      body[at]
    );
  };
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setPage("main");
          setMsg(null);
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          title="View settings"
          aria-label="View settings"
          className={cn(
            "group/vs grid size-8 shrink-0 place-items-center rounded-md leading-none transition-colors [&>*]:block",
            open
              ? "bg-primary/10 text-primary"
              : "text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]",
          )}
        >
          <Settings2 className="h-4 w-4 transition-transform duration-300 group-hover/vs:rotate-45" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 overflow-hidden p-1">
        <Swap
          id={page}
          enter={cn(
            "animate-in fade-in-0 duration-200 ease-expressive",
            page === "main"
              ? "motion-safe:slide-in-from-left-2"
              : "motion-safe:slide-in-from-right-2",
          )}
          leave={cn(
            "animate-out fade-out-0 fill-mode-forwards duration-200 ease-expressive",
            page === "main"
              ? "motion-safe:slide-out-to-right-2"
              : "motion-safe:slide-out-to-left-2",
          )}
          className="block"
        >
          {pageBody}
        </Swap>
      </PopoverContent>
    </Popover>
  );
}
