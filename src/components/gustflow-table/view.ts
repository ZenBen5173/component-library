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
    subGroup: null,
    board: null,
    hideEmpty: false,
    card: null,
    widths: {},
    wrap: [],
    totals: Object.fromEntries(
      columns.flatMap((c) => (c.aggregate ? [[c.key, c.aggregate] as const] : [])),
    ),
    dateBy: null,
    dateEnd: null,
    scale: null,
    chart: null,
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

/**
 * The least width at which a column's whole heading shows: type icon, name and sort arrow. Worked out
 * from the letters and not measured, so the server and the browser draw the same width.
 */
export function headingWidth({ label, type, sortable }: ColumnDef): number {
  const letters = [...label.toUpperCase()].reduce(
    (sum, c) => sum + (/[MW]/.test(c) ? 11.5 : /[IJ1 .,:()'|-]/.test(c) ? 5.5 : 8.5),
    0,
  );
  // 24 of padding and a line of 1, the icon with its gap (18), and the arrow with its gap (16).
  const extras = type === "actions" ? 25 : sortable === false ? 43 : 59;
  return Math.ceil(letters + extras);
}

/**
 * Column widths for a box this wide. `least` holds, for a column that grows, how narrow it may get, and
 * null for the others. Growing columns share the room left over. When the columns are only a little
 * too wide they give way instead, but never when the table would have to scroll all the same.
 */
export function fitWidths(fixed: number[], least: (number | null)[], box: number, other = 0) {
  const sum = fixed.reduce((a, b) => a + b, other);
  const spare = box - sum;
  const growing = least.filter((w) => w != null).length;
  const slack = fixed.reduce(
    (a, w, i) => a + (least[i] == null ? 0 : Math.max(0, w - least[i]!)),
    0,
  );
  if (!box || !growing || !spare || -spare > slack) return { widths: fixed, total: sum };
  const widths = fixed.map((w, i) => {
    if (least[i] == null) return w;
    return spare > 0
      ? w + Math.floor(spare / growing)
      : w - (Math.max(0, w - least[i]!) * -spare) / slack;
  });
  return { widths, total: Math.min(box, Math.ceil(widths.reduce((a, b) => a + b, other))) };
}
