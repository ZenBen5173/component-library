"use client";

import { useMemo, useState } from "react";
import type { ColumnDef, ColumnLook, ColumnLookChange, LookResult } from "./types";
import { applyLooks } from "./looks";
import { useSteadyCallback } from "./useDataTable";
import { same } from "./view";

const FAILED = "Could not change the column. Please try again.";

/** A look with a change in it; a part set to null is as in the code again. */
export function changed(look: ColumnLook | undefined, change: ColumnLookChange): ColumnLook {
  const next: Record<string, unknown> = { ...look, ...change };
  if ("display" in change && change.display !== "bar") next.full = undefined;
  return Object.fromEntries(Object.entries(next).filter(([, v]) => v != null));
}

/** The table's columns as shown for everyone. A change shows at once, and goes back if refused. */
export function useLooks(
  columns: ColumnDef[],
  given: Record<string, ColumnLook> | undefined,
  titleKey?: string,
  send?: (column: string, change: ColumnLookChange) => Promise<LookResult>,
) {
  const [from, setFrom] = useState(given);
  const [looks, setLooks] = useState(given);
  const [problem, setProblem] = useState<string | null>(null);
  if (from !== given) {
    setFrom(given);
    if (!same(from, given)) setLooks(given);
  }
  const shown = useMemo(() => applyLooks(columns, looks, titleKey), [columns, looks, titleKey]);
  const change = useSteadyCallback(async (key: string, what: ColumnLookChange) => {
    if (!send) return;
    const before = looks?.[key];
    const put = (look: ColumnLook | undefined) =>
      setLooks((now) => {
        const { [key]: _, ...others } = now ?? {};
        return look && Object.keys(look).length ? { ...others, [key]: look } : others;
      });
    setProblem(null);
    put(changed(before, what));
    const result = await send(key, what).catch(() => ({ ok: false as const, message: FAILED }));
    if (result.ok) return;
    put(before);
    setProblem(result.message);
  });
  return { columns: shown, looks: looks ?? {}, change: send ? change : undefined, problem };
}
