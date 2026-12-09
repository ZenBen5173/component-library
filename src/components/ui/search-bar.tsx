"use client";

/**
 * Search Bar: one box for a whole list. Typing shows last searches, filter suggestions (they become chips)
 * and matching items; the slider icon on the right opens an advanced filter inside the same drop-down.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, ChevronDown, History, ListFilter, LoaderCircle, Package, Plus, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { tween } from "@/lib/motion";
import { cn } from "@/lib/utils";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-ring";

export type Hit = { code: string; desc: string; stock: string; photo: string };
export type Rule = {
  key: string;
  label: string;
  options: [string, string][];
  value: string;
  /** the value that filters nothing */
  neutral: string;
  set: (v: string) => void;
  /** several at once ("Search in") */
  many?: string[];
  toggle?: (k: string) => void;
};

/** The words typed stand out in the suggestion. */
function Mark({ text, q }: { text: string; q: string }) {
  const words = q.trim().replace(/^"([^"]+)"$/, "$1").split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return <>{text}</>;
  return (
    <>
      {text.split(new RegExp(`(${words.join("|")})`, "ig")).map((p, i) =>
        i % 2 ? (
          <b key={i} className="font-medium">
            {p}
          </b>
        ) : (
          p
        ),
      )}
    </>
  );
}

export type Facet = { id: string; label: string; value: string; rest: string; pick: () => void };
export type Chip = { key: string; label: string; off: () => void };
export type Quick = { key: string; label: string; on: boolean; toggle: () => void };
type SearchProps = {
  q: string;
  recent: string[];
  loading: boolean;
  suggest: (q: string) => Hit[];
  /** a slower, fuller search (e.g. the server); its answer joins under the quick list when typing pauses */
  ask?: (q: string, signal: AbortSignal) => Promise<Hit[]>;
  facets: (q: string) => Facet[];
  chips: Chip[];
  /** one-press filters above the list (pages without suggestions) */
  quick?: Quick[];
  onQ: (q: string) => void;
  onSearch: () => void;
  /** panel: the filter drawn inside the drop-down, above the last searches; without it the page shows its own */
  advanced: { open: boolean; on: boolean; toggle: () => void; panel?: (close: () => void) => React.ReactNode };
  /** the + on an item row (e.g. add to a basket) */
  onAdd?: ((code: string) => void) | null;
  /** words and ids */
  placeholder?: string;
  label?: string;
  inputId?: string;
};
type SuggestRow = { id: string; text: string; hit?: Hit; facet?: Facet };

export function SearchBox({ q: outer, recent, loading, suggest, ask, facets, chips, quick = [], onQ, onSearch, advanced, onAdd, placeholder = "Search an item", label = "Search", inputId = "search-q" }: SearchProps) {
  const [q, setQ] = useState(outer);
  const [focus, setFocus] = useState(false);
  const [typed, setTyped] = useState(false);
  // the filter inside the drop-down: it shows with the last searches and stays while its boxes are used
  const inPanel = !!advanced.panel;
  const [filt, setFilt] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!filt) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Element;
      if (box.current?.contains(t) || t.closest?.("[data-radix-popper-content-wrapper]")) return;
      setFilt(false);
    };
    // Escape in an open choice closes only that choice
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[data-radix-popper-content-wrapper]") && setFilt(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [filt]);
  // pages with their own filter below: the list and that filter take turns (focus + click arrive together, so close once)
  const closing = useRef(false);
  const showList = () => {
    setFocus(true);
    if (inPanel || !advanced.open || closing.current) return;
    closing.current = true;
    advanced.toggle();
    setTimeout(() => (closing.current = false), 0);
  };
  const [atId, setAtId] = useState(""); // the row, not its place: rows arrive while the list is open
  const [found, setFound] = useState<{ q: string; hits: Hit[]; err: boolean } | null>(null);
  const [added, setAdded] = useState(""); // the item just added: its + turns into a tick for a moment
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setQ(outer), [outer]); // a search started elsewhere shows its words here
  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(""), 1400);
    return () => clearTimeout(t);
  }, [added]);
  const picks = focus && typed ? facets(q) : [];
  // the quick list shows at once; the fuller answer joins under it when the typing pauses
  const want = q.trim();
  const asking = !!ask && focus && typed && want.length > 1;
  const askRef = useRef(ask);
  askRef.current = ask;
  useEffect(() => {
    setFound(null);
    if (!asking) return;
    const stop = new AbortController();
    const done = (hits: Hit[], err: boolean) => !stop.signal.aborted && setFound({ q: want, hits, err });
    const t = setTimeout(() => askRef.current!(want, stop.signal).then((h) => done(h, false), () => done([], true)), 300);
    return () => {
      clearTimeout(t);
      stop.abort();
    };
  }, [want, asking]);
  const answer = asking && found?.q === want ? found : null;
  const own = focus ? suggest(q) : [];
  const known = new Set(own.map((h) => h.code.toUpperCase()));
  const hits = [...own, ...(answer?.hits ?? []).filter((h) => !known.has(h.code.toUpperCase()))].slice(0, 6);
  const recents = focus || filt ? recent.filter((r) => r !== q.trim() && (!q.trim() || r.toLowerCase().includes(q.trim().toLowerCase()))).slice(0, hits.length ? 2 : 5) : [];
  const rows: SuggestRow[] = [
    ...recents.map((r) => ({ id: "r" + r, text: r })),
    ...picks.map((f) => ({ id: "f" + f.id, text: f.value, facet: f })),
    ...hits.map((h) => ({ id: "h" + h.code, text: h.code, hit: h })),
  ];
  const at = rows.findIndex((r) => r.id === atId);
  const setAt = (i: number) => setAtId(rows[i]?.id ?? "");
  const wait = asking && !answer && hits.length < 6;
  const note = wait ? "Searching…" : answer && !hits.length ? (answer.err ? "Can't search right now" : "No quick match") : "";
  const write = (t: string) => {
    setQ(t);
    onQ(t);
  };
  const go = (text: string) => {
    write(text);
    setFocus(false);
    setFilt(false);
    setTyped(false);
    setAt(-1);
    input.current?.blur();
    onSearch();
  };
  // a brand, group …: it becomes a chip, the words it came from go, and the typing can carry on
  const take = (f: Facet) => {
    write(f.rest);
    setFocus(false);
    setTyped(false);
    setAt(-1);
    f.pick();
    input.current?.focus({ preventScroll: true });
    setFocus(false);
  };
  const choose = (r: SuggestRow) => (r.facet ? take(r.facet) : go(r.text));
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setFocus(false);
    if (e.key === "Enter") {
      e.preventDefault();
      const r = rows[at];
      return r ? choose(r) : go(q);
    }
    if (e.key === "Backspace" && !e.repeat && !q && chips.length) return chips[chips.length - 1]!.off();
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step || !rows.length) return;
    e.preventDefault();
    if (!focus) return setFocus(true);
    setAt(Math.max(-1, Math.min(rows.length - 1, at + step)));
  };
  const showQuick = !typed && quick.length > 0;
  const open = (focus && (rows.length > 0 || showQuick || !!note)) || filt;
  // the list's parts, each with its small heading (the library's Search Modal)
  const part = (kind: "r" | "f" | "h") => rows.map((r, i) => [r, i] as const).filter(([r]) => (kind === "f" ? !!r.facet : kind === "h" ? !!r.hit : !r.facet && !r.hit));
  const head = (text: string, n?: number) => (
    <p className="px-2.5 pb-1 pt-2 text-xs text-muted-foreground">
      {text}
      {n != null ? <span className="pl-2 text-foreground/70 tabular-nums">{n}</span> : null}
    </p>
  );
  const row = (r: SuggestRow, i: number) => (
    <div
      key={r.id}
      id={`search-s-${i}`}
      role="option"
      aria-selected={i === at}
      onPointerDown={(e) => e.preventDefault()}
      onPointerEnter={() => setAt(i)}
      onClick={() => choose(r)}
      className={cn("group/row flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors", i === at && "bg-black/[0.04] dark:bg-white/[0.06]")}
    >
      {r.facet ? (
        <>
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary dark:bg-primary/25 dark:text-indigo-200">
            <ListFilter className="size-4" aria-hidden />
          </span>
          <span className="shrink-0 text-muted-foreground">{r.facet.label}</span>
          <span className="min-w-0 truncate font-medium">{r.facet.value}</span>
        </>
      ) : r.hit ? (
        <>
          <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground ring-1 ring-border">
            {r.hit.photo ? <img src={r.hit.photo} alt="" className="size-full bg-white object-contain transition-transform duration-200 group-hover/row:scale-110" /> : <Package className="size-4" aria-hidden />}
          </span>
          <span className="min-w-0 flex-1 sm:truncate">
            <span className="block truncate sm:inline">
              <Mark text={r.hit.desc} q={q} />
            </span>
            <span className="block truncate font-mono text-xs text-muted-foreground sm:inline sm:pl-1.5">{r.hit.code}</span>
          </span>
          {r.hit.stock ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{r.hit.stock}</span> : null}
          {onAdd ? (
            <button
              type="button"
              title="Add"
              aria-label={`Add ${r.hit.desc}`}
              onPointerDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                setAdded(r.hit!.code);
                onAdd(r.hit!.code);
              }}
              className={cn("grid size-7 shrink-0 place-items-center rounded-md transition-[color,background-color,opacity] duration-150", FOCUS, added === r.hit.code ? "text-emerald-600 dark:text-emerald-400 opacity-100" : "text-muted-foreground opacity-70 hover:bg-primary/10 hover:text-primary group-hover/row:opacity-100")}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={added === r.hit.code ? "ok" : "add"} initial={{ opacity: 0, scale: 0.5, rotate: -45 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.5 }} transition={tween("fast")} className="grid place-items-center">
                  {added === r.hit.code ? <Check className="size-4" /> : <Plus className="size-4" />}
                </motion.span>
              </AnimatePresence>
            </button>
          ) : null}
        </>
      ) : (
        <>
          <span className="grid size-8 shrink-0 place-items-center text-muted-foreground">
            <History className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 truncate">{r.text}</span>
          <ArrowRight className="size-4 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-[opacity,transform] duration-200 group-hover/row:translate-x-0 group-hover/row:opacity-100" aria-hidden />
        </>
      )}
    </div>
  );
  const parts = [
    { rows: part("r"), title: "Last search" },
    { rows: part("f"), title: "Filters" },
    { rows: part("h"), title: "Items" },
  ].filter((x) => x.rows.length);
  const filterBtn = () => {
    if (!inPanel) {
      setFocus(false);
      return advanced.toggle();
    }
    setFilt((f) => !f);
  };
  const filterOpen = inPanel ? filt : advanced.open;
  return (
    <div ref={box} role="search" className={cn("relative", open && "z-30")}>
      <div
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          input.current?.focus();
        }}
        className={cn(
          "flex min-h-11 w-full cursor-text flex-wrap items-center gap-x-1.5 gap-y-1 border py-1 pl-10 transition-[border-color,box-shadow,border-radius,background-color] duration-200",
          q ? "pr-20" : "pr-11",
          open
            ? cn("rounded-t-2xl border-black/[0.07] border-b-black/[0.06] dark:border-white/[0.08] dark:border-b-white/[0.06]", inPanel ? "bg-card" : "bg-card/95 shadow-[0_10px_40px_-14px_rgba(0,0,0,0.22)] backdrop-blur-xl")
            : "rounded-2xl border-black/[0.06] bg-black/[0.035] hover:bg-black/[0.05] focus-within:border-ring focus-within:bg-card focus-within:shadow-[0_0_0_4px_color-mix(in_srgb,var(--ring)_18%,transparent)] dark:border-white/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.07]",
        )}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {chips.map((c) => (
            <motion.span key={c.key} layout="position" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} transition={tween("fast")} className="inline-flex h-7 max-w-full items-center rounded-full bg-primary/10 pl-2.5 text-xs text-primary ring-1 ring-inset ring-primary/15 dark:bg-primary/25 dark:text-indigo-200">
              <span className="truncate">{c.label}</span>
              <button type="button" aria-label={`Remove ${c.label}`} onPointerDown={(e) => e.preventDefault()} onClick={c.off} className={cn("grid size-7 shrink-0 place-items-center rounded-full transition-colors hover:bg-primary/15", FOCUS)}>
                <X className="size-3.5" />
              </button>
            </motion.span>
          ))}
        </AnimatePresence>
        <input
          ref={input}
          id={inputId}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls="search-suggest"
          aria-activedescendant={at >= 0 ? `search-s-${at}` : undefined}
          aria-busy={loading}
          placeholder={chips.length ? "" : placeholder}
          value={q}
          onChange={(e) => {
            write(e.target.value);
            setAt(-1);
            setTyped(true);
            showList();
          }}
          onFocus={showList}
          onClick={showList}
          onBlur={() =>
            setTimeout(() => {
              if (document.activeElement === input.current) return;
              setFocus(false);
              setTyped(false);
            }, 150)
          }
          onKeyDown={key}
          className="h-8 min-w-24 flex-1 border-0 bg-transparent p-0 text-base text-foreground caret-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
        />
      </div>
      <span className="pointer-events-none absolute left-3.5 top-3 grid size-5 place-items-center text-muted-foreground" aria-hidden>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={loading ? "wait" : "look"} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={tween("fast")} className="grid place-items-center">
            {loading ? <LoaderCircle className="size-[18px] animate-spin" /> : <Search className="size-[18px]" />}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className="absolute right-1.5 top-1.5 flex items-center gap-0.5">
        <AnimatePresence initial={false}>
          {q ? (
            <motion.button
              key="clear"
              type="button"
              aria-label="Clear"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={tween("fast")}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                write("");
                setTyped(false);
                input.current?.focus();
              }}
              className={cn("grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/[0.08]", FOCUS)}
            >
              <X className="size-4" />
            </motion.button>
          ) : null}
        </AnimatePresence>
        <button type="button" title="Advanced filter" aria-label="Advanced filter" aria-expanded={filterOpen} onPointerDown={(e) => e.preventDefault()} onClick={filterBtn} className={cn("relative grid size-8 place-items-center rounded-lg transition-colors", FOCUS, filterOpen ? "bg-primary/10 text-primary dark:bg-primary/25 dark:text-indigo-200" : advanced.on ? "text-primary hover:bg-primary/10 dark:text-indigo-200" : "text-muted-foreground hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/[0.08]")}>
          <SlidersHorizontal className={cn("size-[18px] transition-transform duration-300", filterOpen && "rotate-90")} />
          {advanced.on ? <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary ring-2 ring-card" aria-hidden /> : null}
        </button>
      </span>
      <AnimatePresence>
        {open ? (
          <motion.div
            // with an in-panel filter the drop-down sits in the page and pushes what is below down; otherwise it floats over
            initial={inPanel ? { height: 0, opacity: 0 } : { opacity: 0, y: -4 }}
            animate={inPanel ? { height: "auto", opacity: 1 } : { opacity: 1, y: 0 }}
            exit={inPanel ? { height: 0, opacity: 0 } : { opacity: 0, y: -4 }}
            transition={tween(inPanel ? "base" : "fast")}
            className={cn(
              "rounded-b-2xl border border-t-0 border-black/[0.07] dark:border-white/[0.08]",
              inPanel ? "overflow-hidden bg-card" : "absolute inset-x-0 top-full z-30 max-h-[min(75vh,40rem)] overflow-y-auto overscroll-contain bg-card/95 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.22)] backdrop-blur-xl",
            )}
          >
            <AnimatePresence initial={false}>
              {inPanel && filt ? (
                <motion.div key="filter" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={tween("base")} className="overflow-hidden border-b border-black/[0.06] dark:border-white/[0.06]">
                  <div className="px-4 pb-3.5 pt-3">
                    <p className="pb-2.5 text-xs text-muted-foreground">Filter</p>
                    {advanced.panel!(() => setFilt(false))}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
            <div className="px-1.5 pb-1.5">
              {showQuick ? (
                <div role="group" aria-label="Filters" className="flex flex-wrap gap-1.5 px-1 pt-2.5">
                  {quick.map((x) => (
                    <button key={x.key} type="button" aria-pressed={x.on} onPointerDown={(e) => e.preventDefault()} onClick={x.toggle} className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs ring-1 ring-inset transition-colors", FOCUS, x.on ? "bg-primary/10 text-primary ring-primary/30 dark:bg-primary/25 dark:text-indigo-200" : "bg-black/[0.04] ring-black/[0.04] hover:bg-black/[0.07] dark:bg-white/[0.06] dark:ring-white/[0.06]")}>
                      {x.on ? <Check className="size-3.5" aria-hidden /> : null}
                      {x.label}
                    </button>
                  ))}
                </div>
              ) : null}
              <div id="search-suggest" role="listbox" aria-label="Suggestions">
                {parts.map((x, k) => (
                  <motion.div key={x.title} role="group" aria-label={x.title} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ ...tween("fast"), delay: k * 0.04 }} className={cn(k > 0 && "mt-1 border-t border-black/[0.06] dark:border-white/[0.06]")}>
                    {head(x.title, x.rows.length)}
                    {x.rows.map(([r, i]) => row(r, i))}
                  </motion.div>
                ))}
              </div>
              {/* lined up with the bar above: same icon spot, same text start, same height */}
              <p role="status" className={cn("relative -mx-1.5 flex items-center pl-10 pr-3 text-sm text-muted-foreground", note && "min-h-11")}>
                {note ? (
                  <>
                    <span className="absolute left-[13px] top-1/2 grid size-5 -translate-y-1/2 place-items-center" aria-hidden>
                      {wait ? <LoaderCircle className="size-[18px] animate-spin" /> : <Search className="size-[18px]" />}
                    </span>
                    {note}
                  </>
                ) : null}
              </p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

const BOX = cn("inline-flex h-8 min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 text-sm transition-colors hover:border-input", FOCUS);

/** A choice in the rule, drawn like the data table's. Long lists (groups, brands) can be searched. */
export function Choose({ label, value, options, onPick, many, className }: { label: string; value: string; options: [string, string][]; onPick: (v: string) => void; many?: string[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const shown = find ? options.filter(([, t]) => t.toLowerCase().includes(find.toLowerCase())) : options;
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setFind("");
      }}
    >
      <PopoverTrigger asChild>
        <button type="button" aria-label={label} className={cn(BOX, className)}>
          <span className={cn("truncate", !value && "text-muted-foreground")}>{value || "Choose"}</span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1">
        {options.length > 8 ? <input aria-label="Find" placeholder="Find" value={find} onChange={(e) => setFind(e.target.value)} className="mb-1 h-8 w-full rounded-md border border-border bg-card px-2.5 text-sm outline-none focus:border-ring" /> : null}
        <div role="listbox" aria-label={label} className="max-h-72 overflow-y-auto">
          {shown.slice(0, 200).map(([v, t]) => {
            const on = many ? many.includes(v) : t === value;
            return (
              <button
                key={v}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => {
                  onPick(v);
                  if (!many) setOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1 truncate">{t}</span>
                <Check className={cn("size-4 shrink-0", on ? "opacity-100" : "opacity-0")} aria-hidden />
              </button>
            );
          })}
          {!shown.length ? <p className="px-2 py-1.5 text-sm text-muted-foreground">{options.length ? "Nothing found" : "Loading"}</p> : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export const activeRules = (rules: Rule[]) => rules.filter((r) => r.value !== r.neutral);

export function FilterPane({ rules, onClear, err }: { rules: Rule[]; onClear: () => void; err: string }) {
  // a rule just added stays on screen until it is given a value or removed
  const [draft, setDraft] = useState<string[]>([]);
  const on = rules.filter((r) => r.value !== r.neutral || draft.includes(r.key));
  const free = rules.filter((r) => !on.includes(r));
  const drop = (r: Rule) => {
    setDraft((d) => d.filter((k) => k !== r.key));
    if (r.value !== r.neutral) r.set(r.neutral);
  };
  const add = (key: string) => {
    const r = rules.find((x) => x.key === key)!;
    setDraft((d) => [...d, key]);
    if (!r.many && r.options.length === 1) r.set(r.options[0]![0]); // only one thing it can be
  };
  const text = (r: Rule) => (r.many ? r.options.filter(([v]) => r.many!.includes(v)).map(([, t]) => t).join(", ") : (r.options.find(([v]) => v === r.value)?.[1] ?? r.value));
  return (
    <div className="w-full max-w-2xl rounded-lg border border-border bg-muted/40 p-2">
      {on.map((r, i) => (
        <motion.div key={r.key} layout="position" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={tween("fast")} className="grid grid-cols-[52px_minmax(0,1fr)_32px] items-center gap-2 px-1 py-1 @min-[560px]:grid-cols-[52px_170px_40px_minmax(0,1fr)_32px]">
          <span className="text-sm text-muted-foreground">{i ? "And" : "Where"}</span>
          <Choose
            label="Filter by"
            value={r.label}
            options={[r, ...free].map((x) => [x.key, x.label] as [string, string])}
            onPick={(k) => {
              if (k === r.key) return;
              drop(r);
              add(k);
            }}
          />
          <span className="hidden text-center text-sm text-muted-foreground @min-[560px]:block">Is</span>
          <Choose label={r.label} value={text(r)} options={r.options} many={r.many} onPick={(v) => (r.toggle ? r.toggle(v) : r.set(v))} className="col-start-2 @min-[560px]:col-start-auto" />
          <button type="button" aria-label={`Remove ${r.label}`} onClick={() => drop(r)} className={cn("col-start-3 row-start-1 grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground @min-[560px]:col-start-auto @min-[560px]:row-start-auto", FOCUS)}>
            <X className="size-4" />
          </button>
        </motion.div>
      ))}
      {free.length ? (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className={cn("mt-1 inline-flex h-8 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground", FOCUS)}>
              <Plus className="size-4" />
              Add filter rule
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-52 p-1">
            {free.map((r) => (
              <button key={r.key} type="button" onClick={() => add(r.key)} className="flex w-full rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
                {r.label}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      ) : null}
      {on.length ? (
        <button
          type="button"
          onClick={() => {
            setDraft([]);
            onClear();
          }}
          className={cn("flex h-8 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground", FOCUS)}
        >
          <Trash2 className="size-4" />
          Delete filter
        </button>
      ) : null}
      {err ? <p className="px-2 py-1 text-xs text-red-700 dark:text-red-300">{err}</p> : null}
    </div>
  );
}

export function RuleChip({ n, open, onToggle }: { n: number; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-expanded={open} onClick={onToggle} className={cn("inline-flex h-7 items-center gap-1.5 rounded-full bg-primary/10 px-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/15", FOCUS)}>
      <ListFilter className="size-3.5" aria-hidden />
      {n} {n === 1 ? "rule" : "rules"}
      <motion.span animate={{ rotate: open ? 180 : 0 }} transition={tween("fast")}>
        <ChevronDown className="size-3.5" aria-hidden />
      </motion.span>
    </button>
  );
}
