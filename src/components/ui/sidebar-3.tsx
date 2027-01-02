"use client";

/**
 * Sidebar 3.0: a whole app frame — the menu, the page beside it, and the phone version.
 *
 * - Header: the mark and name, the show / hide button on the right; under it a page search (⌘/Ctrl K).
 * - Menu: groups that open to an indented list, counts in filled circles, one hover highlight that glides
 *   from row to row (Sidebar 2.0), rows staggering in the first time.
 * - Footer: the account row; its panel opens above it; light / dark on the right of the row.
 * - Desktop: the menu hides completely (button or ⌘/Ctrl B) and a slim top bar with the same button and the
 *   page name takes its place. The choice is kept per device.
 * - Phone: no menu on the page; a top bar with ☰ slides the menu over the page.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Menu, PanelLeft, Search, type LucideIcon } from "lucide-react";
import {
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { GoldText } from "@/components/ui/gold-light";
import type { SearchResult } from "@/components/ui/search-modal";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useIsMobile } from "@/hooks/use-mobile";
import { enter } from "@/lib/enter";
import { DialogNotLoaded, orElse } from "@/lib/later";
import { DURATION } from "@/lib/motion";
import { Present, Swap } from "@/lib/presence";
import { cn } from "@/lib/utils";

/** Every page in the sidebar has its own icon. */
export type Sidebar3Item = {
  id: string;
  label: string;
  /** The name of the page itself, when the menu shows another one. */
  title?: string;
  count?: number;
  icon: LucideIcon;
  /** The tabs on this page: each has its own address, and the search finds it by its own name. */
  tabs?: { id: string; label: string; icon: LucideIcon }[];
};
/** A group with `items` opens to a list; without, it is a page of its own (its id is the page). */
export type Sidebar3Group = Sidebar3Item & { items?: Sidebar3Item[] };

// Only when somebody searches: it is on every page and mostly stays closed.
const SearchModal = lazy(() =>
  orElse(
    import("@/components/ui/search-modal").then((m) => m.SearchModal),
    DialogNotLoaded,
  ).then((part) => ({ default: part })),
);

export interface Sidebar3Props {
  brand: { name: string; sub?: React.ReactNode; logo: React.ReactNode };
  groups: Sidebar3Group[];
  /** the open page */
  active: string;
  onNavigate: (id: string) => void;
  user: {
    name: string;
    detail?: string;
    avatar?: string;
    /** what the account panel holds (links, sign out) */ menu?: React.ReactNode;
  };
  /** small label over the menu */
  label?: string;
  /** kept per device under this key (shown / hidden); omit to not keep it */
  storageKey?: string;
  children: React.ReactNode;
}

/** "Ctrl" or "⌘"; read after mount so the server and the browser render the same first. */
function useMod() {
  const [mod, setMod] = useState("Ctrl");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setMod("⌘");
  }, []);
  return mod;
}

/**
 * The open page for a path: the one with the longest address, its own or of a tab on it, that the path
 * equals or sits under ("/" only matches exactly).
 */
function activeId(groups: Sidebar3Group[], path: string) {
  let best = "";
  let page = path;
  for (const g of groups)
    for (const item of g.items?.length ? g.items : [g])
      for (const { id } of item.tabs ?? [item]) {
        const hit = id === path || (id !== "/" && path.startsWith(id.endsWith("/") ? id : id + "/"));
        if (hit && id.length > best.length) [best, page] = [id, item.id];
      }
  return page;
}

type Box = { top: number; left: number; width: number; height: number };

/** The highlight under the pointer: it glides from row to row, but when it was hidden it only fades in. */
type Glide = { on: boolean; jump: boolean; box?: Box };
const ROW = "[data-slot='sidebar-menu-button'],[data-slot='sidebar-menu-sub-button']";

/** A count in a filled circle; pops when it changes. */
function Badge({ n, className }: { n?: number; className?: string }) {
  if (!n) return null;
  return (
    <span
      key={n}
      className={cn(
        "duration-[670ms] ease-bouncy motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-60",
        "pointer-events-none flex h-5 min-w-5 shrink-0 select-none items-center justify-center rounded-full bg-gold-solid px-1.5 text-[11px] font-semibold tabular-nums text-on-gold shadow-[0_1px_2px_rgba(0,0,0,.12)]",
        className,
      )}
    >
      {n}
    </span>
  );
}

/** The key that opens the page search. By itself, so finding out which one draws only this again. */
function SearchKey() {
  const MOD = useMod();
  return (
    <kbd className="rounded border border-border px-1.5 py-px font-mono text-[11px] max-md:hidden">
      {MOD} K
    </kbd>
  );
}

function Toggle() {
  const { open, openMobile, isMobile, toggleSidebar } = useSidebar();
  const MOD = useMod();
  // on the phone it closes the slide-over menu
  const shown = isMobile ? openMobile : open;
  const label = isMobile
    ? shown
      ? "Close menu"
      : "Open menu"
    : `${shown ? "Hide" : "Show"} menu (${MOD} B)`;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={shown}
      onClick={toggleSidebar}
      className="group/tog grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-[color,background-color,scale] active:scale-90 hover:bg-sidebar-accent hover:text-foreground"
    >
      <PanelLeft className="size-[18px] transition-transform duration-200 group-hover/tog:scale-110" />
    </button>
  );
}

function Nav({
  groups,
  active,
  label,
  onNavigate,
}: Pick<Sidebar3Props, "groups" | "active" | "label"> & { onNavigate: (id: string) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [glide, setGlide] = useState<Glide>({ on: false, jump: true });
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  // one handler for the whole menu: it finds the row under the pointer
  const track = (e: React.PointerEvent) => {
    const row = (e.target as HTMLElement).closest(ROW);
    const host = hostRef.current;
    if (!row || !host || !host.contains(row)) return;
    const r = row.getBoundingClientRect();
    const h = host.getBoundingClientRect();
    const box = { top: r.top - h.top, left: r.left - h.left, width: r.width, height: r.height };
    setGlide((g) => ({ on: true, jump: !g.on, box }));
  };
  // the component's instant hover fill is off, or it paints under the gliding one and you see both
  const noInstantHover = "relative hover:bg-transparent";
  let i = 0;
  const row = () => {
    const come = enter(i++, { from: "left", ms: 500 });
    return { ...come, className: cn("group/menu-item relative", come.className) };
  };

  return (
    <SidebarGroup>
      {label ? <SidebarGroupLabel>{label}</SidebarGroupLabel> : null}
      <SidebarGroupContent>
        <div
          ref={hostRef}
          className="relative"
          onPointerOver={track}
          onPointerLeave={() => setGlide((g) => ({ ...g, on: false }))}
        >
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute z-0 rounded-md bg-sidebar-accent motion-reduce:transition-none",
              !glide.on
                ? "opacity-0 transition-opacity duration-200 ease-expressive"
                : glide.jump
                  ? "transition-opacity duration-[410ms] ease-spring"
                  : "transition-[opacity,top,left,width,height] duration-[410ms] ease-spring",
            )}
            style={glide.box}
          />
          <SidebarMenu>
            {groups.map((g) => {
              const Icon = g.icon;
              if (!g.items?.length) {
                return (
                  <li key={g.id} data-slot="sidebar-menu-item" data-sidebar="menu-item" {...row()}>
                    <SidebarMenuButton
                      isActive={active === g.id}
                      aria-current={active === g.id ? "page" : undefined}
                      onClick={() => onNavigate(g.id)}
                      className={noInstantHover}
                    >
                      <Icon className={cn(active === g.id && "text-gold")} />
                      <span className="min-w-0 truncate">{g.label}</span>
                      <Badge n={g.count} className="ml-auto" />
                    </SidebarMenuButton>
                  </li>
                );
              }
              const hasOpenPage = g.items.some((x) => x.id === active);
              const isClosed = !!closed[g.id] && !hasOpenPage;
              const total = g.items.reduce((a, x) => a + (x.count || 0), 0);
              return (
                <li key={g.id} data-slot="sidebar-menu-item" data-sidebar="menu-item" {...row()}>
                  <SidebarMenuButton
                    aria-expanded={!isClosed}
                    onClick={() => setClosed((c) => ({ ...c, [g.id]: !isClosed }))}
                    className={noInstantHover}
                  >
                    <Icon />
                    <span className="min-w-0 truncate">{g.label}</span>
                    {isClosed && total ? <Badge n={total} className="ml-auto" /> : null}
                    <ChevronRight
                      className={cn(
                        "size-4 shrink-0 transition-transform duration-200",
                        !(isClosed && total) && "ml-auto",
                        !isClosed && "rotate-90",
                      )}
                    />
                  </SidebarMenuButton>
                  <Present
                    show={!isClosed}
                    enter="motion-safe:animate-unfold"
                    leave="motion-safe:animate-fold"
                    className="grid grid-rows-[1fr]"
                  >
                    <div className="min-h-0 overflow-hidden">
                      <SidebarMenuSub>
                        {g.items.map((x) => (
                          <SidebarMenuSubItem key={x.id}>
                            <SidebarMenuSubButton
                              asChild
                              isActive={active === x.id}
                              className={cn(noInstantHover, "w-full cursor-pointer")}
                            >
                              <button
                                type="button"
                                aria-current={active === x.id ? "page" : undefined}
                                onClick={() => onNavigate(x.id)}
                                className="group/sub"
                              >
                                {x.icon && (
                                  <x.icon
                                    aria-hidden
                                    className={cn(
                                      "transition-[transform,color] duration-200 ease-out group-hover/sub:scale-110 motion-reduce:transition-none motion-reduce:group-hover/sub:scale-100",
                                      active === x.id
                                        ? "!text-gold"
                                        : "!text-muted-foreground group-hover/sub:!text-foreground",
                                    )}
                                  />
                                )}
                                <span className="min-w-0 truncate">{x.label}</span>
                                <Badge n={x.count} className="ml-auto" />
                              </button>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                      </SidebarMenuSub>
                    </div>
                  </Present>
                </li>
              );
            })}
          </SidebarMenu>
        </div>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** The account row; its panel opens above it; light / dark sits on the right of the row, in its middle. */
function Account({ user }: Pick<Sidebar3Props, "user">) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const pic = (cls: string) =>
    user.avatar ? (
      <img src={user.avatar} alt="" className={cn("size-full object-cover", cls)} />
    ) : (
      <span className="grid size-full place-items-center bg-primary/15 text-xs font-semibold text-primary">
        {user.name.slice(0, 2).toUpperCase()}
      </span>
    );
  return (
    <div ref={box} className="relative">
      <div
        role="menu"
        aria-label="Account"
        aria-hidden={!open}
        inert={!open}
        className={cn(
          "absolute inset-x-0 bottom-full z-50 mb-1.5 origin-bottom-left rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-[0_12px_32px_-8px_rgba(0,0,0,0.22)] transition-[opacity,translate,scale] motion-reduce:transition-opacity",
          open
            ? "duration-[370ms] ease-snappy"
            : "pointer-events-none translate-y-1.5 scale-[0.98] opacity-0 duration-200 ease-expressive",
        )}
      >
        <div className="flex items-center gap-2.5 px-2 pb-2 pt-1.5">
          <span className="size-8 shrink-0 overflow-hidden rounded-md ring-1 ring-border">
            {pic("")}
          </span>
          <span className="grid min-w-0 leading-tight">
            <span className="truncate text-sm font-medium">{user.name}</span>
            {user.detail ? (
              <span className="truncate text-xs text-muted-foreground">{user.detail}</span>
            ) : null}
          </span>
        </div>
        {user.menu}
      </div>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            size="lg"
            aria-haspopup="menu"
            aria-expanded={open}
            isActive={open}
            onClick={() => setOpen((o) => !o)}
            className="group/profile"
          >
            <span className="size-8 shrink-0 overflow-hidden rounded-md">
              {pic("transition-transform duration-300 group-hover/profile:scale-110")}
            </span>
            <span className="grid flex-1 pr-9 text-left leading-tight">
              <span className="truncate text-sm font-medium">{user.name}</span>
              {user.detail ? (
                <span className="truncate text-xs text-muted-foreground">{user.detail}</span>
              ) : null}
            </span>
          </SidebarMenuButton>
          {/* beside the button, not inside it */}
          <ThemeToggle className="absolute right-2 top-1/2 -translate-y-1/2" />
        </SidebarMenuItem>
      </SidebarMenu>
    </div>
  );
}

function Frame({
  brand,
  groups,
  active: path,
  onNavigate,
  user,
  label,
  children,
  instant,
}: Omit<Sidebar3Props, "storageKey"> & { instant?: boolean }) {
  const isMobile = useIsMobile();
  const active = useMemo(() => activeId(groups, path), [groups, path]);
  const { open, openMobile, setOpenMobile } = useSidebar();
  const hidden = !isMobile && !open;
  const [searchOpen, setSearchOpen] = useState(false);
  // Neither is drawn before it is first wanted: the page search, and on a phone the menu.
  const [searchUsed, setSearchUsed] = useState(false);
  if (searchOpen && !searchUsed) setSearchUsed(true);
  const [menuUsed, setMenuUsed] = useState(false);
  if ((openMobile || !isMobile) && !menuUsed) setMenuUsed(true);
  useEffect(() => {
    // Heard here and not by the search window, which may not be loaded yet.
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      e.stopPropagation();
      setSearchOpen((v) => !v);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);
  const go = (id: string) => {
    onNavigate(id);
    if (isMobile) setOpenMobile(false);
  };
  const pages = useMemo(
    () =>
      groups.flatMap((g) => {
        const grouped = !!g.items?.length;
        return (grouped ? g.items! : [g])
          .flatMap((x: Sidebar3Item) =>
            x.tabs?.length
              ? x.tabs.map((t) => ({ id: t.id, name: t.label, meta: x.label, Icon: t.icon }))
              : [{ id: x.id, name: x.label, meta: x.title ?? (grouped ? g.label : undefined), Icon: x.icon }],
          )
          .map(({ Icon: I, ...p }) => ({ ...p, icon: <I className="size-4" /> }));
      }),
    [groups],
  );
  const shown = groups
    .flatMap((g): Sidebar3Item[] => (g.items?.length ? g.items : [g]))
    .find((x) => x.id === active);
  const title = shown?.title ?? shown?.label ?? brand.name;
  // Escape closes the phone menu
  useEffect(() => {
    if (!isMobile || !openMobile) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpenMobile(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [isMobile, openMobile, setOpenMobile]);
  // the rail's width is set in both cases: a width left from the desktop would squeeze the phone menu
  // Going from a computer's width to a phone's, or back, is no move of the menu.
  const [drawnFor, setDrawnFor] = useState(isMobile);
  useEffect(() => setDrawnFor(isMobile), [isMobile]);
  const still = instant || drawnFor !== isMobile;

  return (
    <div className="flex min-h-dvh w-full">
      <aside
        aria-label="Menu"
        inert={isMobile ? !openMobile : hidden}
        style={
          isMobile
            ? {
                width: 256,
                translate: openMobile ? "0" : "-120%",
                transition: still ? "none" : "translate 0.65s var(--ease-soft)",
              }
            : {
                width: hidden ? 0 : 256,
                transition: still ? "none" : `width ${DURATION.base}s var(--ease-expressive)`,
              }
        }
        className={cn(
          "motion-reduce:!transition-none",
          "flex flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
          isMobile
            ? "fixed inset-y-0 left-0 z-40 max-w-[86vw] shadow-[0_0_40px_rgba(0,0,0,.35)]"
            : cn("sticky top-0 h-dvh shrink-0", hidden && "border-r-transparent"),
        )}
      >
        {/* keeps its width while the rail closes, so nothing squeezes: it slides out of view */}
        {isMobile && !openMobile && !menuUsed ? null : (
          <div className="flex min-h-0 w-[min(16rem,86vw)] flex-1 flex-col md:w-64">
            <SidebarHeader>
              <SidebarMenu>
                <SidebarMenuItem>
                  <div className="flex h-12 w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left">
                    <span
                      aria-hidden
                      className="grid size-8 shrink-0 place-items-center transition-[rotate,scale] duration-[670ms] ease-bouncy hover:rotate-[18deg] hover:scale-[1.06] motion-reduce:transition-none"
                    >
                      {brand.logo}
                    </span>
                    <span className="grid flex-1 text-left leading-tight">
                      <span className="truncate text-sm font-semibold">
                        <GoldText>{brand.name}</GoldText>
                      </span>
                      {brand.sub ? (
                        <span className="truncate text-xs text-muted-foreground">{brand.sub}</span>
                      ) : null}
                    </span>
                    <Toggle />
                  </div>
                </SidebarMenuItem>
              </SidebarMenu>
              <button
                type="button"
                onClick={() => {
                  if (isMobile) setOpenMobile(false);
                  setSearchOpen(true);
                }}
                className="group flex w-full cursor-pointer items-center gap-2 rounded-md border border-sidebar-border bg-background px-2.5 py-[7px] text-xs text-muted-foreground shadow-[0_1px_2px_rgba(0,0,0,.04)] transition-[border-color,box-shadow] hover:border-input hover:shadow-[0_2px_8px_rgba(0,0,0,.06)]"
              >
                <Search className="size-3.5 transition-transform duration-200 group-hover:scale-110" />
                <span className="flex-1 text-left">Go to a page…</span>
                <SearchKey />
              </button>
            </SidebarHeader>
            <SidebarContent>
              <Nav groups={groups} active={active} label={label} onNavigate={go} />
            </SidebarContent>
            <SidebarFooter>
              <Account user={user} />
            </SidebarFooter>
          </div>
        )}
      </aside>

      <Present
        show={isMobile && openMobile}
        enter="animate-in fade-in-0 duration-200 ease-expressive"
        leave="animate-out fade-out-0 fill-mode-forwards duration-200 ease-expressive"
        className="fixed inset-0 z-[35] bg-black/45 backdrop-blur-[2px]"
        onClick={() => setOpenMobile(false)}
      />

      <div className="min-w-0 flex-1">
        {/* phone, and desktop while the menu is hidden */}
        {isMobile || hidden ? (
          <header className="sticky top-0 z-20 flex h-14 items-center gap-2.5 border-b border-sidebar-border bg-sidebar pl-3 pr-4 text-sidebar-foreground md:h-16">
            {isMobile ? (
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setOpenMobile(true)}
                className="grid cursor-pointer place-items-center rounded-md p-1.5 transition-[scale] active:scale-90"
              >
                <Menu className="size-[22px]" />
              </button>
            ) : (
              <Toggle />
            )}
            <span aria-hidden className="grid size-6 shrink-0 place-items-center [&>*]:size-6">
              {brand.logo}
            </span>
            <Swap
              id={title}
              enter="animate-in fade-in-0 motion-safe:slide-in-from-bottom-1.5 duration-200 ease-expressive"
              leave="animate-out fade-out-0 motion-safe:slide-out-to-top-1.5 fill-mode-forwards duration-200 ease-expressive"
              className="min-w-0 truncate text-lg font-semibold"
            >
              {(name) => name}
            </Swap>
            <span className="ml-auto">
              <ThemeToggle className="border border-border bg-card" />
            </span>
          </header>
        ) : null}
        {children}
      </div>

      {searchUsed ? (
        // Around it alone, or the whole page waits for its file.
        <Suspense>
          <SearchModal
            modal
            open={searchOpen}
            onOpenChange={setSearchOpen}
            placeholder="Go to a page…"
            tags={[]}
            quickActions={[]}
            files={[]}
            results={pages as SearchResult[]}
            onSelectResult={(r) => {
              setSearchOpen(false);
              go((r as SearchResult & { id: string }).id);
            }}
            overlayClassName="z-[60]"
          />
        </Suspense>
      ) : null}
    </div>
  );
}

export function Sidebar3({ storageKey, ...props }: Sidebar3Props) {
  const [open, setOpen] = useState(true);
  // A menu hidden on an earlier visit is hidden without animating; moves after that animate.
  const [instant, setInstant] = useState(false);
  useEffect(() => {
    let stored: string | null = null;
    try {
      if (storageKey) stored = localStorage.getItem(storageKey); // gf-allow: browser-storage (UI preference only, no record data)
    } catch {
      // storage blocked: keep the default
    }
    if (stored !== "0") return;
    setOpen(false);
    setInstant(true);
    const f = requestAnimationFrame(() => setInstant(false));
    return () => cancelAnimationFrame(f);
  }, [storageKey]);
  return (
    <SidebarProvider
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        try {
          if (storageKey) localStorage.setItem(storageKey, o ? "1" : "0"); // gf-allow: browser-storage (UI preference only, no record data)
        } catch {
          // storage blocked: the choice lasts this visit only
        }
      }}
      className="min-h-0"
    >
      <Frame {...props} instant={instant} />
    </SidebarProvider>
  );
}

export default Sidebar3;
