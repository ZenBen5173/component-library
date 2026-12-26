"use client";

import { useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import type {
  ColumnAggregate,
  ColumnDef,
  ListForm,
  SortDir,
  TableQuestion,
  TableSource,
  TableView,
} from "./types";
import { holdsMoments } from "./columnTypes";
import { useSource } from "./useSource";
import { useOwn } from "./draftStore";
import { change, fullOrder, same, type Draft } from "./view";
import { formOf, ruleFits } from "./convert";
import { filterTest, groupRows, nestGroups, searchRows, sortRows, totalOf, type Row } from "./rows";

const NO_GROUPS: ReturnType<typeof groupRows> = [];

/** Keeps the old object while the new one says the same thing, so nothing below is worked out again. */
export function useSteady<T>(next: T, equal: (a: T, b: T) => boolean): T {
  const [kept, setKept] = useState(next);
  if (kept === next || equal(kept, next)) return kept;
  setKept(next);
  return next;
}

/** Columns written inside a component are new objects on each render; most of the time nothing in them is. */
export function sameColumns(a: ColumnDef[], b: ColumnDef[]): boolean {
  return (
    a.length === b.length &&
    a.every((col, i) => {
      const other = b[i]!;
      const keys = Object.keys(col) as (keyof ColumnDef)[];
      return (
        keys.length === Object.keys(other).length &&
        keys.every((k) => col[k] === other[k] || (k === "options" && same(col[k], other[k])))
      );
    })
  );
}

/** A function that never changes identity but always runs the latest version, for memoised rows. */
export function useSteadyCallback<A extends unknown[], R>(fn: (...args: A) => R) {
  const latest = useRef(fn);
  // eslint-disable-next-line react-hooks/refs -- only read from event handlers, never while rendering
  latest.current = fn;
  return useCallback((...args: A): R => latest.current(...args), []);
}

/** This browser's time zone. Asked once, because making a formatter is slow on a phone. */
let zone = "";
const here = () => (zone ||= Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");

/**
 * A table's state: the view it shows, this person's own changes on top of it, search, ticks, and
 * the rows that come out. The shown view is `base` plus the draft, so "Reset" is an empty draft
 * and "something changed" is a draft that says something else than the view.
 */
export function useDataTable({
  columns,
  data,
  base,
  draftId,
  scope,
  rowId,
  pageGroup,
  source,
  asks,
  groupOf,
}: {
  columns: ColumnDef[];
  data: Row[];
  /** The view as saved for everyone. */
  base: TableView;
  /** Where this person's changes are kept, or null to keep them only while the table is open. */
  draftId: string | null;
  /** Changes when another view is opened. */
  scope: string;
  rowId: (row: Row) => string;
  /** Set when the page decides the grouping itself. */
  pageGroup?: string | null;
  /** Set when there are more rows on the server, which then searches, filters and sorts. */
  source?: TableSource;
  /** What the layout needs from the server besides the view's own question. */
  asks?: (view: TableView) => Pick<TableQuestion, "also" | "only"> & Partial<TableQuestion>;
  /** The column a layout groups by while the view names none. */
  groupOf?: (view: TableView) => string | null;
}) {
  const [own, setOwn] = useOwn(draftId, scope);
  const view = useMemo<TableView>(() => {
    const shown = { ...base, ...own.draft };
    return { ...shown, order: fullOrder(shown.order, columns) };
  }, [base, own.draft, columns]);
  const groupBy = pageGroup !== undefined ? pageGroup : (view.groupBy ?? groupOf?.(view) ?? null);
  const subGroup = groupBy && view.subGroup !== groupBy ? view.subGroup : null;
  // Someone else may have saved the same change meanwhile, so the draft is compared again here.
  const changed = Object.keys(change(base, own.draft, {})).length > 0;

  const set = useSteadyCallback((part: Draft) =>
    setOwn((now) => ({ ...now, draft: change(base, now.draft, part) })),
  );
  const reset = useSteadyCallback(() => setOwn((now) => ({ ...now, draft: {} })));

  const without = (list: string[], key: string) =>
    list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
  const toggleColumn = useSteadyCallback((key: string) =>
    set({ hidden: without(view.hidden, key) }),
  );
  const toggleWrap = useSteadyCallback((key: string) => set({ wrap: without(view.wrap, key) }));
  const setColumnWidth = useSteadyCallback((key: string, width: number) =>
    set({ widths: { ...view.widths, [key]: Math.round(width) } }),
  );
  const setTotal = useSteadyCallback((key: string, how: ColumnAggregate | undefined) =>
    set({ totals: { ...view.totals, [key]: how ?? null } }),
  );
  const setGroupBy = useSteadyCallback((key: string | null) => {
    set({
      groupBy: key,
      subGroup: key && key !== view.subGroup ? view.subGroup : null,
    });
    setOwn((now) => ({ ...now, collapsed: [] }));
  });
  const setSubGroup = useSteadyCallback((key: string | null) => {
    set({ subGroup: key });
    setOwn((now) => ({ ...now, collapsed: [] }));
  });
  const toggleGroup = useSteadyCallback((value: string) =>
    setOwn((now) => ({ ...now, collapsed: without(now.collapsed, value) })),
  );

  /** A plain click adds or removes a sort; with shift, or with the other direction, it turns it round. */
  const toggleSort = useSteadyCallback(
    (key: string, opts?: { shiftKey?: boolean; dir?: SortDir }) => {
      const now = view.sort.find((s) => s.key === key);
      if (!now) return set({ sort: [...view.sort, { key, dir: opts?.dir ?? "asc" }] });
      if (!opts?.shiftKey) return set({ sort: view.sort.filter((s) => s.key !== key) });
      set({
        sort: view.sort.map((s) =>
          s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : s,
        ),
      });
    },
  );

  // --- Search. Typing always comes first: the rows follow when the browser has time. ---
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searched = useDeferredValue(search);
  const toggleSearchOpen = () => {
    if (searchOpen) setSearch("");
    setSearchOpen(!searchOpen);
  };

  // A line that asks something a given type has no answer to is kept in the view, but not asked.
  const rules = useMemo(() => {
    const byKey = new Map(columns.flatMap((c) => (c.from ? [[c.key, c] as const] : [])));
    if (!byKey.size) return view.rules;
    return view.rules.filter((r) => !byKey.has(r.key) || ruleFits(r, byKey.get(r.key)!));
  }, [columns, view.rules]);
  // Only the given types this question touches, so a plain question still has its plain answer.
  const asked = source && asks?.(view);
  const used = new Set([
    ...view.sort.map((s) => s.key),
    ...rules.map((r) => r.key),
    ...(asked?.also ?? []).map((r) => r.key),
    ...(asked?.only ?? []),
    groupBy,
    subGroup,
  ]);
  const forms = columns.flatMap((c): [string, ListForm][] => {
    const form = search || used.has(c.key) ? formOf(c) : null;
    return form ? [[c.key, form]] : [];
  });
  // The server cannot know where this person is, nor which dates are shown as moments.
  const clock = {
    zone: here(),
    keys: columns.filter(holdsMoments).map((c) => c.key),
  };
  const question = {
    search,
    ...view,
    rules,
    groupBy,
    subGroup,
    ...asked,
    clock,
    ...(forms.length && { as: Object.fromEntries(forms) }),
  };
  const remote = useSource(source, data, question, rowId);

  // --- Rows. Each step runs again only when its own input changed. ---
  const test = useMemo(
    () => (source ? null : filterTest(columns, rules, view.conjunction)),
    [source, columns, rules, view.conjunction],
  );
  const filtered = useMemo(() => (test ? data.filter(test) : data), [data, test]);
  // Sorted before the search, so a keystroke never sorts again.
  const sorted = useMemo(
    () => (source ? filtered : sortRows(filtered, columns, view.sort)),
    [source, filtered, columns, view.sort],
  );
  const found = useMemo(
    () => (source ? sorted : searchRows(sorted, columns, searched)),
    [source, sorted, columns, searched],
  );
  const rows = source ? remote.rows : found;

  const groupColumn = groupBy ? columns.find((c) => c.key === groupBy) : undefined;
  const subColumn = subGroup ? columns.find((c) => c.key === subGroup) : undefined;
  const groups = useMemo(() => {
    if (!groupColumn) return NO_GROUPS;
    const outer = groupRows(rows, groupColumn);
    return subColumn ? nestGroups(outer, subColumn) : outer;
  }, [rows, groupColumn, subColumn]);
  const collapsed = useMemo(() => new Set(own.collapsed), [own.collapsed]);

  const shownColumns = useMemo(() => {
    const byKey = new Map(columns.map((c) => [c.key, c]));
    return view.order.filter((k) => !view.hidden.includes(k)).map((k) => byKey.get(k)!);
  }, [columns, view.order, view.hidden]);

  const counted = source ? remote.total : null;
  const uncounted = !!source && remote.more && counted === null;
  const totals = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(view.totals).flatMap(([key, how]) =>
          // The server counted every row; the others are worked out from the rows that are here.
          how
            ? [
                [
                  key,
                  how === "count" && counted !== null
                    ? counted.toLocaleString("en")
                    : `${totalOf(rows, key, how)}${how === "count" && uncounted ? "+" : ""}`,
                ],
              ]
            : [],
        ),
      ),
    [rows, view.totals, counted, uncounted],
  );

  // --- Ticks ---
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const toggleTicked = useSteadyCallback((id: string) => {
    const next = new Set(ticked);
    if (!next.delete(id)) next.add(id);
    setTicked(next);
  });
  // A tick hidden by a later search does not count: nobody deletes a row they cannot see.
  const tickedRows = useMemo(
    () => (ticked.size ? rows.filter((r) => ticked.has(rowId(r))) : []),
    [rows, ticked, rowId],
  );

  return {
    view,
    /** Lines of this view that a column's given type cannot answer. */
    unasked: view.rules.filter((r) => !rules.includes(r)),
    set,
    changed,
    reset,
    groupBy,
    setGroupBy,
    groupColumn,
    setSubGroup,
    subColumn,
    groups,
    collapsed,
    toggleGroup,
    toggleColumn,
    toggleWrap,
    setColumnWidth,
    setTotal,
    toggleSort,
    search,
    setSearch,
    searchOpen,
    toggleSearchOpen,
    rows,
    remote: source ? remote : null,
    shownColumns,
    totals,
    ticked,
    tickedRows,
    toggleTicked,
    tickAll: () => setTicked(new Set(rows.map(rowId).filter(Boolean))),
    clearTicks: () => setTicked(new Set()),
  };
}
