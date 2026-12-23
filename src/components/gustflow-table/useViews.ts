"use client";

import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import {
  FIRST_VIEW,
  isBuiltIn,
  type BuiltInView,
  type SavedView,
  type ViewChange,
  type ViewChangeResult,
} from "./types";
import { same } from "./view";

/** The view last opened per table, until the page is left. */
const lastOpened = new Map<string, string>();
const PARAM = "view";
const FAILED = "Could not save the view. Please try again.";

/** Reads `?view=<table>~<view>`, so a link opens the view it was copied from. */
function fromAddress(table: string): string | null {
  const asked = new URLSearchParams(window.location.search).get(PARAM);
  return asked?.startsWith(`${table}~`) ? asked.slice(table.length + 1) : null;
}

export function viewLink(table: string, key: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set(PARAM, `${table}~${key}`);
  return url.href;
}

/**
 * The named views of a table: which one is open, and changes to them for everyone. A change shows
 * as soon as the server has accepted it, without loading the page again. Built-in views go right
 * after the first view and are never sent to the server.
 */
export function useViews(
  table: string,
  given: SavedView[] | undefined,
  send?: (change: ViewChange) => Promise<ViewChangeResult>,
  builtIn: BuiltInView[] = [],
) {
  const [from, setFrom] = useState(given);
  const [saved, setViews] = useState(given ?? []);
  if (from !== given) {
    setFrom(given);
    if (!same(from, given)) setViews(given ?? []);
  }
  // Compared by what they say, so new rows alone do not make new tabs.
  const builtInText = JSON.stringify(builtIn.map((v) => [v.key, v.name, v.config ?? null]));
  const views = useMemo(() => {
    if (!builtIn.length) return saved;
    const fixed: SavedView[] = builtIn.map((v) => ({
      key: v.key,
      name: v.name,
      version: 0,
      config: v.config ?? null,
    }));
    const first = saved.findIndex((v) => v.key === FIRST_VIEW) + 1;
    return [...saved.slice(0, first), ...fixed, ...saved.slice(first)];
  }, [saved, builtInText]); // eslint-disable-line react-hooks/exhaustive-deps -- compared by what they say
  const [open, setOpen] = useState(FIRST_VIEW);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const active = views.find((v) => v.key === open) ?? views[0];

  // After the first draw: the server does not know the address bar or what was open before.
  useEffect(() => {
    const wanted = fromAddress(table) ?? lastOpened.get(table);
    if (wanted) setOpen(wanted);
  }, [table]);

  const show = (key: string) => {
    setOpen(key);
    setProblem(null);
    lastOpened.set(table, key);
    window.history.replaceState(null, "", viewLink(table, key));
  };

  const change = async (given: ViewChange): Promise<boolean> => {
    if (!send || busy) return false;
    if ((given.do === "save" || given.do === "delete") && isBuiltIn(given.key)) return false;
    // Built-in views keep their place, so only the saved ones' order goes to the server.
    const what: ViewChange =
      given.do === "order" ? { do: "order", keys: given.keys.filter((k) => !isBuiltIn(k)) } : given;
    const before = saved;
    setBusy(true);
    setProblem(null);
    // Tabs move under the pointer, so the new order shows at once and goes back if it is refused.
    if (what.do === "order")
      setViews(what.keys.flatMap((k) => saved.find((v) => v.key === k) ?? []));
    const result = await send(what).catch(() => ({ ok: false as const, message: FAILED }));
    // Drawn before the caller clears the person's own changes, or the old view would flash by.
    flushSync(() => {
      setBusy(false);
      if (!result.ok) {
        setProblem(result.message);
        setViews(before);
        return;
      }
      if (what.do === "add")
        setViews([
          ...before,
          { key: result.key!, name: what.name, version: result.version!, config: what.config },
        ]);
      if (what.do === "save")
        setViews(
          before.map((v) =>
            v.key === what.key
              ? { ...v, name: what.name, config: what.config, version: result.version! }
              : v,
          ),
        );
      if (what.do === "delete") setViews(before.filter((v) => v.key !== what.key));
    });
    if (result.ok && what.do === "add") show(result.key!);
    if (result.ok && what.do === "delete" && active?.key === what.key) show(FIRST_VIEW);
    return result.ok;
  };

  return { views, active, show, change, busy, problem };
}
