"use client";

/**
 * @name Sidebar 3.0
 * @description A whole app frame: name with a show / hide button, page search, a menu whose hover glides from row to row, counts, an account row with light / dark — hides completely on desktop and slides over the page on phones.
 * @tags sidebar, navigation, app, shell, hover, sliding-indicator, collapsible, responsive, must-have
 * @height 720
 * @deps motion, lucide-react, next-themes
 * @note Built on the stock Sidebar's pieces (header, content, footer, menu buttons) and its provider, which brings ⌘/Ctrl B. Hiding is all or nothing, as Claude and Notion do: the rail animates to width 0 while its inner column keeps 16rem, so the menu slides out instead of squeezing; the page then gets a slim top bar holding the same button and the page name. Give every phone/desktop case a width in `animate` — a width left over from the desktop squeezes the phone menu. On phones (under 768px) there is no rail: ☰ in the top bar slides it over a dimmed page. The hidden / shown choice is read after mount (`storageKey`), so the server render matches. The page search is the Search Modal fed with the menu's own pages. Every sub-item has its own `icon` (required): muted until active, grows on hover, and shown in the page search. `active` may be a path: the longest menu id it equals or sits under ("/" only exactly) is highlighted. An entry without `items` is a page by itself and can stand anywhere between the groups. Any page can have `tabs`, each with its own id: the page stays highlighted on all of them, and the search lists the tabs by their own names. `title` is the page's full name for the top bar when the menu shows a shorter one.
 * @source src/components/ui/sidebar-3.tsx
 */
import { useState } from "react";
import { BarChart3, Boxes, CheckSquare, ClipboardCheck, ClipboardList, Contact, FilePlus, FileText, HandCoins, Inbox, LayoutDashboard, LogOut, Receipt, Send, Settings, ShoppingCart, Tags, Truck, Users, Wallet } from "lucide-react";
import { Sidebar3, type Sidebar3Group } from "@/components/ui/sidebar-3";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const GROUPS: Sidebar3Group[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "tasks", label: "My tasks", icon: CheckSquare, count: 6 },
  {
    id: "approvals",
    label: "Approvals",
    icon: ClipboardCheck,
    items: [
      { id: "waiting", label: "Waiting for me", count: 2, icon: Inbox },
      { id: "mine", label: "My requests", icon: Send },
      { id: "new-request", label: "New request", icon: FilePlus },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    icon: ShoppingCart,
    items: [
      { id: "stock", label: "Stock & prices", icon: Tags },
      { id: "customers", label: "Customers", icon: Contact },
      { id: "quotes", label: "Quotes", count: 3, icon: FileText },
    ],
  },
  {
    id: "money/invoices",
    label: "Money",
    title: "Invoices and payments",
    icon: Wallet,
    tabs: [
      { id: "money/invoices", label: "Invoices", icon: Receipt },
      { id: "money/payments", label: "Payments", icon: HandCoins },
    ],
  },
  {
    id: "inventory",
    label: "Inventory",
    icon: Boxes,
    items: [
      { id: "stock-take", label: "Stock take", icon: ClipboardList },
      { id: "receiving", label: "Receiving", icon: Truck },
    ],
  },
  { id: "people", label: "People", icon: Users },
  { id: "reports", label: "Reports", icon: BarChart3 },
];

const ITEM = "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent";

export default function Sidebar3Demo() {
  const [page, setPage] = useState("dashboard");
  const open = GROUPS.flatMap((g) => (g.items?.length ? g.items : [g])).find((x) => x.id === page || x.tabs?.some((t) => t.id === page));
  return (
    <Sidebar3
      brand={{ name: "Northwind", sub: "Trading Co.", logo: <span className="size-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-600" /> }}
      groups={GROUPS}
      active={page}
      onNavigate={setPage}
      label="Modules"
      storageKey="sidebar-3-demo"
      user={{
        name: "Alex Tan",
        detail: "alex@northwind.test",
        menu: (
          <>
            <button type="button" className={ITEM}>
              <Settings className="size-4" /> Settings
            </button>
            <button type="button" className={ITEM}>
              <LogOut className="size-4" /> Sign out
            </button>
          </>
        ),
      }}
    >
      <main className="p-6 md:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{open?.title ?? open?.label}</h1>
        <p className="mt-2 max-w-prose text-sm text-muted-foreground">Hide the menu with the panel button next to the name, or ⌘/Ctrl B. Narrow the window under 768px for the phone menu.</p>
        {open?.tabs && (
          <Tabs value={page} onValueChange={setPage} className="mt-6">
            <TabsList>
              {open.tabs.map((t) => (
                <TabsTrigger key={t.id} value={t.id}>
                  <t.icon /> {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-28 rounded-xl border border-border bg-card" />
          ))}
        </div>
      </main>
    </Sidebar3>
  );
}
