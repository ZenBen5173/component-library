import type { ColumnDef, FilterRule, Layout, TableView } from "./types";

/** Two parts of a view say the same thing. Views are plain data, so their text can be compared. */
export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** The order the person chose, without columns that are gone and with new ones at the end. */
export function fullOrder(order: string[], columns: ColumnDef[]): string[] {
  const keys = columns.map((c) => c.key);
  const chosen = order.filter((k) => keys.includes(k));
  return [...chosen, ...keys.filter((k) => !chosen.includes(k))];
}

/** How a table looks before anyone saved a view: as the screen's own columns say. */
export function ownView(
  columns: ColumnDef[],
  own: { rules?: FilterRule[]; layout?: Layout | null } = {},
): TableView {
  return {
    layout: own.layout ?? null,
    sort: [],
    rules: own.rules ?? [],
    conjunction: "and",
    hidden: columns.filter((c) => c.hidden).map((c) => c.key),
    order: columns.map((c) => c.key),
    groupBy: null,
    board: null,
    hideEmpty: false,
    card: null,
    widths: {},
    wrap: [],
    totals: Object.fromEntries(
      columns.flatMap((c) => (c.aggregate ? [[c.key, c.aggregate] as const] : [])),
    ),
  };
}

/** One person's unsaved changes to a view: only the parts that differ from it. */
export type Draft = Partial<TableView>;

/** Adds a change to a draft. Going back to what the view says is no longer a change. */
export function change(base: TableView, draft: Draft, part: Draft): Draft {
  const next = { ...draft, ...part };
  for (const key of Object.keys(next) as (keyof TableView)[])
    if (same(next[key], base[key])) delete next[key];
  return next;
}
