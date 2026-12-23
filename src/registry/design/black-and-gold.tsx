"use client";

/**
 * @name Black & Gold
 * @description The theme this library runs on: neutral black and white with a little gold, in both modes. All gold is lit from one light that follows the cursor slowly, so it turns together and never flickers. With the Gustflow logo.
 * @tags must-have, theme, color, gold, light, logo, brand, cursor, design-system
 * @height 720
 * @deps lucide-react
 * @source src/lib/gold-light.ts
 * @source src/components/ui/gustflow-mark.tsx
 * @note Give a part `gold-fill`, `gold-mark` (a fill with a lit edge), `gold-rim` or `gold-text`, and pass `ref={goldRef}`. Small controls use flat `bg-gold-solid` with `text-on-gold`. Gold marks where you are and what is on; main buttons and statuses are never gold. Words use a darker range in light mode, so every step of the light stays readable. Nothing runs once the light is at rest; touch screens and reduced motion keep a still light from the top left. The tokens live in globals.css.
 */
import { useState } from "react";
import { ArrowUp, Home, Inbox, ListChecks, Settings } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { GoldText } from "@/components/ui/gold-light";
import { GustflowMark } from "@/components/ui/gustflow-mark";
import { Switch } from "@/components/ui/switch";
import { goldRef } from "@/lib/gold-light";
import { cn } from "@/lib/utils";

const PAGES = [
  { id: "home", label: "Home", icon: Home },
  { id: "inbox", label: "Inbox", icon: Inbox, count: 10 },
  { id: "tasks", label: "Tasks", icon: ListChecks },
  { id: "settings", label: "Settings", icon: Settings },
];

const METAL = ["--gold-1", "--gold-2", "--gold-3", "--gold-4"];
const WORDS = ["--gold-text-1", "--gold-text-2", "--gold-text-3", "--gold-text-4"];

function Steps({ label, steps }: { label: string; steps: string[] }) {
  return (
    <div>
      <p className="mb-2 text-xs text-muted-foreground">{label}</p>
      <div className="flex overflow-hidden rounded-lg">
        {steps.map((s) => (
          <span
            key={s}
            title={s}
            className="h-9 flex-1 transition-[flex-grow] duration-300 hover:grow-[1.6]"
            style={{ background: `var(${s})` }}
          />
        ))}
      </div>
    </div>
  );
}

export default function BlackAndGold({ name = "Siti" }: { name?: string }) {
  const [page, setPage] = useState("home");
  const [alerts, setAlerts] = useState(true);
  const [done, setDone] = useState(true);

  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-background text-foreground md:grid-cols-[14rem_1fr] md:grid-rows-1">
      <nav aria-label="Pages" className="border-b border-border bg-sidebar p-3 md:border-b-0 md:border-r">
        <div className="mb-4 flex items-center gap-2 px-2 pt-1 font-semibold">
          <span
            ref={goldRef}
            aria-hidden
            className="gold-mark grid size-8 place-items-center rounded-md text-sm"
          >
            N
          </span>
          <GoldText>Northwind</GoldText>
        </div>
        <div className="flex gap-1 overflow-x-auto md:flex-col">
          {PAGES.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              type="button"
              aria-current={page === id ? "page" : undefined}
              onClick={() => setPage(id)}
              className={cn(
                "group flex shrink-0 items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                page === id ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60",
              )}
            >
              <Icon
                aria-hidden
                className={cn(
                  "size-4 transition-transform duration-200 group-hover:scale-110",
                  page === id && "text-gold",
                )}
              />
              {label}
              {count ? (
                <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-gold-solid px-1.5 text-[11px] font-semibold tabular-nums text-on-gold">
                  {count}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </nav>

      <div className="mx-auto w-full max-w-2xl space-y-8 self-center p-6">
        <h2 className="text-center text-3xl font-normal tracking-tight md:text-[2.5rem] md:leading-tight">
          <span className="whitespace-nowrap">
            <GustflowMark size="1em" className="mr-[0.28em] align-[-0.14em]" />
            Back
          </span>{" "}
          at it, {name}
        </h2>

        <div className="relative overflow-hidden rounded-2xl p-[2px]">
          <span ref={goldRef} aria-hidden className="gold-rim absolute inset-0" />
          <div className="relative flex min-h-28 items-end justify-between gap-3 rounded-xl bg-card p-4">
            <textarea
              aria-label="Ask anything"
              placeholder="Ask anything"
              rows={3}
              className="w-full resize-none self-stretch bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <button
              type="button"
              aria-label="Send"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-transform hover:-translate-y-0.5 active:scale-95"
            >
              <ArrowUp className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-8 gap-y-4 text-sm">
          <label className="flex items-center gap-2">
            <Switch checked={alerts} onCheckedChange={setAlerts} /> Alerts
          </label>
          <label className="flex items-center gap-2">
            <Checkbox checked={done} onCheckedChange={(v) => setDone(v === true)} /> Quote sent
          </label>
          <span className="ml-auto flex items-center gap-3">
            <GustflowMark size={48} />
            <GustflowMark size={28} />
            <GustflowMark size={16} />
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Steps label="Metal, from the lit side to the far side" steps={METAL} />
          <Steps label="Words, readable in both modes" steps={WORDS} />
        </div>
      </div>
    </div>
  );
}
