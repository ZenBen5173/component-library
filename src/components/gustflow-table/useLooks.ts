"use client";

import { useMemo, useState } from "react";
import type { ColumnDef, ColumnLook, ColumnLookChange, ColumnType, LookResult } from "./types";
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
  sendType?: (column: string, type: ColumnType | null) => Promise<LookResult>,
) {
  const [from, setFrom] = useState(given);
  const [looks, setLooks] = useState(given);
  const [problem, setProblem] = useState<string | null>(null);
  if (from !== given) {
    setFrom(given);
    if (!same(from, given)) setLooks(given);
  }
  const shown = useMemo(() => applyLooks(columns, looks, titleKey), [columns, looks, titleKey]);
  /** Shows the new look at once, and the old one again when the server refuses it. */
  const put = async (key: string, next: ColumnLook, sent: () => Promise<LookResult>) => {
    const before = looks?.[key];
    const show = (look: ColumnLook | undefined) =>
      setLooks((now) => {
        const { [key]: _, ...others } = now ?? {};
        return look && Object.keys(look).length ? { ...others, [key]: look } : others;
      });
    setProblem(null);
    show(next);
    const result = await sent().catch(() => ({ ok: false as const, message: FAILED }));
    if (result.ok) return;
    show(before);
    setProblem(result.message);
  };
  const change = useSteadyCallback((key: string, what: ColumnLookChange) =>
    put(key, changed(looks?.[key], what), () => send!(key, what)),
  );
  const changeType = useSteadyCallback((key: string, type: ColumnType | null) => {
    const { type: _, ...others } = looks?.[key] ?? {};
    return put(key, type ? { ...others, type } : others, () => sendType!(key, type));
  });
  return {
    columns: shown,
    looks: looks ?? {},
    change: send ? change : undefined,
    changeType: sendType ? changeType : undefined,
    problem,
  };
}
