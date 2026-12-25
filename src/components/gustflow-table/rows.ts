import { format } from "date-fns";
import {
  cellDate,
  COLUMN_TYPE_REGISTRY,
  compareValues,
  makeMatcher,
  toLocalDate,
  toString,
} from "./columnTypes";
import { tagLabel } from "@/components/ui/tag";
import {
  VALUELESS_OPERATORS,
  type ColumnAggregate,
  type ColumnDef,
  type FilterConjunction,
  type FilterRule,
  type SortDir,
} from "./types";

/**
 * What a view does to the rows: search, filter, sort, group and total. Plain functions with no
 * React in them, so each one runs only when its own input changed, and each cell is read once
 * per pass instead of once per comparison.
 */

export type Row = Record<string, unknown>;
export type RowTest = (row: Row) => boolean;

// --- Search ---

/** Each row's words in one lower-case string. Kept per row, so only the first search builds it. */
const WORDS = new WeakMap<Row, { columns: ColumnDef[]; text: string }>();

function wordsOf(row: Row, columns: ColumnDef[]): string {
  const known = WORDS.get(row);
  if (known?.columns === columns) return known.text;
  const text = columns
    .map((c) => COLUMN_TYPE_REGISTRY[c.type].searchText(row[c.key]))
    .join("\n")
    .toLowerCase();
  WORDS.set(row, { columns, text });
  return text;
}

export function searchRows(rows: Row[], columns: ColumnDef[], search: string): Row[] {
  const q = search.toLowerCase();
  return q ? rows.filter((row) => wordsOf(row, columns).includes(q)) : rows;
}

// --- Filter ---

/** One test for the whole filter, or null when nothing is filtered yet. */
export function filterTest(
  columns: ColumnDef[],
  rules: FilterRule[],
  conjunction: FilterConjunction,
): RowTest | null {
  const byKey = new Map(columns.map((c) => [c.key, c]));
  const join = (tests: RowTest[], op: FilterConjunction): RowTest =>
    op === "and" ? (row) => tests.every((t) => t(row)) : (row) => tests.some((t) => t(row));
  const units: RowTest[] = [];
  const groups = new Map<string, RowTest[]>();
  for (const rule of rules) {
    const col = byKey.get(rule.key);
    // A rule still being filled in is left out: under "or" it would match everything.
    if (!col || (!VALUELESS_OPERATORS.includes(rule.op) && !rule.value.length)) continue;
    const matches = makeMatcher(rule.op, rule.value, col.type, col.moment);
    const test: RowTest = (row) => matches(row[rule.key]);
    if (!rule.group) {
      units.push(test);
      continue;
    }
    const known = groups.get(rule.group.id);
    if (known) known.push(test);
    else {
      const tests = [test];
      groups.set(rule.group.id, tests);
      units.push(join(tests, rule.group.op));
    }
  }
  return units.length ? join(units, conjunction) : null;
}

// --- Sort ---

const LISTED = new Set(["select", "status", "badge", "priority", "role"]);

/** A column with declared options sorts in their order, as its groups do; the rest by value. */
function sortValueOf(col: ColumnDef): (value: unknown) => string | number {
  if (!col.options?.length || !LISTED.has(col.type))
    return COLUMN_TYPE_REGISTRY[col.type].sortValue;
  const place = new Map(col.options.map((o, i) => [o.value, i]));
  return (v) => place.get(toString(v)) ?? place.size;
}

/** Sorts by each entry in turn. Values are worked out once per row, before anything is compared. */
export function sortRows(
  rows: Row[],
  columns: ColumnDef[],
  sort: { key: string; dir: SortDir }[],
): Row[] {
  const chain = sort.flatMap(({ key, dir }) => {
    const col = columns.find((c) => c.key === key);
    if (!col) return [];
    const value = sortValueOf(col);
    return [{ values: rows.map((row) => value(row[key])), sign: dir === "asc" ? 1 : -1 }];
  });
  if (!chain.length) return rows;
  return rows
    .map((_, i) => i)
    .sort((a, b) => {
      for (const { values, sign } of chain) {
        const found = compareValues(values[a]!, values[b]!);
        if (found) return found * sign;
      }
      return a - b;
    })
    .map((i) => rows[i]!);
}

// --- Group ---

export type RowGroup = {
  value: string;
  label: string;
  rows: Row[];
  /** What a closed group is remembered by. A group inside another names both. */
  key: string;
  /** The groups inside this one. */
  groups?: RowGroup[];
};
export const NO_VALUE = "";

export const DATED = new Set(["date", "created_time", "last_edited_time"]);

/** The groups one cell belongs to: a row with three goods stands under each of them. */
export function groupValues(col: ColumnDef, value: unknown): string[] {
  if (DATED.has(col.type)) {
    const day = cellDate(value, col);
    return [day ? format(day, "yyyy-MM-dd") : NO_VALUE];
  }
  if (col.type === "checkbox" || col.type === "boolean") return [value ? "Yes" : "No"];
  if (!Array.isArray(value)) return [toString(value)];
  const all = [...new Set(value.map(toString).filter(Boolean))];
  return all.length ? all : [NO_VALUE];
}

/**
 * Splits rows into groups. Declared options keep their declared order, because that order is the
 * meaning (High, Medium, Low); other values follow in reading order, and "no value" comes last.
 */
export function groupRows(rows: Row[], col: ColumnDef, withEmpty = false): RowGroup[] {
  const options = col.options ?? [];
  const groups = new Map<string, Row[]>(withEmpty ? options.map((o) => [o.value, []]) : []);
  for (const row of rows) {
    for (const value of groupValues(col, row[col.key])) {
      const known = groups.get(value);
      if (known) known.push(row);
      else groups.set(value, [row]);
    }
  }
  const place = new Map(options.flatMap((o, i) => [[o.label, i] as const, [o.value, i] as const]));
  const names = new Map(options.map((o) => [o.value, o.label]));
  // Spelled as the cells' own tags spell it.
  const tagged = LISTED.has(col.type) || col.type === "multi_select";
  const rank = (v: string) => (v === NO_VALUE ? Infinity : (place.get(v) ?? options.length));
  return [...groups]
    .sort(([a], [b]) => compareValues(rank(a), rank(b)) || compareValues(a, b))
    .map(([value, list]) => ({
      value,
      key: value,
      label:
        value === NO_VALUE
          ? "No value"
          : DATED.has(col.type)
            ? format(toLocalDate(value)!, "d MMM yyyy")
            : tagged
              ? tagLabel(names.get(value) ?? value)
              : value,
      rows: list,
    }));
}

/** Groups, with the groups of a second column inside each. */
export function nestGroups(groups: RowGroup[], col: ColumnDef): RowGroup[] {
  return groups.map((g) => ({
    ...g,
    groups: groupRows(g.rows, col).map((s) => ({
      ...s,
      key: JSON.stringify([g.value, s.value]),
    })),
  }));
}

export type RowItem =
  { key: string; row: Row; group?: undefined } | { key: string; group: RowGroup; level: 0 | 1 };

/** Rows in one list with their group headings, so grouped rows scroll as cheaply as plain ones. */
export function itemsOf(
  rows: Row[],
  groups: RowGroup[] | null,
  collapsed: ReadonlySet<string>,
  rowId: (row: Row) => string,
): RowItem[] {
  if (!groups) return rows.map((row, i) => ({ key: rowId(row) || `#${i}`, row }));
  const items: RowItem[] = [];
  const add = (group: RowGroup, level: 0 | 1) => {
    items.push({ key: `group:${group.key}`, group, level });
    if (collapsed.has(group.key)) return;
    if (group.groups) return group.groups.forEach((g) => add(g, 1));
    // A row can stand in more than one group, so its key names the group too.
    group.rows.forEach((row, i) =>
      items.push({ key: `${group.key}:${rowId(row) || `#${i}`}`, row }),
    );
  };
  groups.forEach((g) => add(g, 0));
  return items;
}

// --- Totals ---

let number: Intl.NumberFormat | undefined;
/** Made at the first number, because making one holds up a phone while the page opens. */
export const writeNumber = (n: number) =>
  (number ??= new Intl.NumberFormat("en", { maximumFractionDigits: 2 })).format(n);

/** A total, or null when no row has a number. Only the count includes blank and unreadable cells. */
export function numberOf(rows: Row[], key: string | null, how: ColumnAggregate): number | null {
  if (how === "count") return rows.length;
  if (key === null) return null;
  let n = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const row of rows) {
    const v = row[key];
    if (v == null || v === "") continue;
    const x = Number(v);
    if (!Number.isFinite(x)) continue;
    n += 1;
    sum += x;
    if (x < min) min = x;
    if (x > max) max = x;
  }
  return n ? { sum, avg: sum / n, min, max }[how] : null;
}

/** The text under a column. */
export function totalOf(rows: Row[], key: string, how: ColumnAggregate): string {
  const total = numberOf(rows, key, how);
  return total === null ? "—" : writeNumber(total);
}
