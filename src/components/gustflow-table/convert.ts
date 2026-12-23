import { toLocalDate, toString, toValues } from "./columnTypes";
import {
  operatorsFor,
  VALUELESS_OPERATORS,
  type ColumnDef,
  type ColumnType,
  type FilterRule,
  type ListForm,
} from "./types";

/**
 * Showing a column as another type (ADR 0071). The value itself never changes: it is converted when
 * the table reads it. The database converts the same way for long lists (migration 0075), and both
 * are held to the same cases in tests/support/conversions.ts.
 */

/** What a column holds, whatever it is called. */
type Kind = "text" | "number" | "date" | "boolean" | "list";

const KINDS: Partial<Record<ColumnType, Kind>> = {
  text: "text",
  url: "text",
  email: "text",
  phone: "text",
  select: "text",
  badge: "text",
  priority: "text",
  number: "number",
  date: "date",
  checkbox: "boolean",
  boolean: "boolean",
  multi_select: "list",
};

/** The types a column may be shown as, by what it holds. */
const TARGETS: Record<Kind, ColumnType[]> = {
  text: ["text", "number", "select", "multi_select", "date", "checkbox", "url", "email", "phone"],
  number: ["text", "number", "select", "checkbox"],
  date: ["text", "select", "date"],
  boolean: ["text", "number", "select", "checkbox"],
  list: ["text", "select", "multi_select"],
};

/** Every type a column can be given, as the server and the database accept them. */
export const GIVEN_TYPES = [
  "text",
  "number",
  "select",
  "multi_select",
  "date",
  "checkbox",
  "url",
  "email",
  "phone",
] as const satisfies readonly ColumnType[];

const sameType = (a: ColumnType, b: ColumnType) =>
  a === b || (KINDS[a] === "boolean" && KINDS[b] === "boolean");

/** The types this column can change to. Empty when its type is fixed. */
export function targetsOf(column: ColumnDef): ColumnType[] {
  const from = column.from ?? column;
  const kind = KINDS[from.type];
  return kind ? TARGETS[kind].filter((t) => !sameType(t, from.type)) : [];
}

/** Why nobody can change the type of this column, or null when somebody can. */
export function whyFixed(column: ColumnDef, isTitle: boolean, restricted: boolean): string | null {
  const { type } = column.from ?? column;
  if (isTitle || type === "title") return "The title opens the record, so its type is fixed.";
  if (restricted) return "Only some people may read this column, so its type is fixed.";
  if (type === "status") return "A workflow uses this column, so its type is fixed.";
  if (type === "record") return "This column points to another record, so its type is fixed.";
  return KINDS[type] ? null : "This type is fixed.";
}

/** How a long list must convert the column when it is asked about it, or null when it need not. */
export function formOf(column: ColumnDef): ListForm | null {
  if (!column.from) return null;
  const from = KINDS[column.from.type];
  const to = KINDS[column.type]!;
  if (from === "list" && column.type === "select") return "one";
  return from === to ? null : to;
}

// --- Reading a value as something else ---

const NUMBER =
  /^[ \t]*-?[ \t]*([Rr][Mm][ \t]*)?([0-9]{1,15}|[0-9]{1,3}(,[0-9]{3}){1,4})(\.[0-9]{1,6})?[ \t]*$/;
const ISO = /^[ \t]*([12][0-9]{3})-([0-9]{1,2})-([0-9]{1,2})[ \t]*$/;
const DAY_FIRST = /^[ \t]*([0-9]{1,2})[/.-]([0-9]{1,2})[/.-]([12][0-9]{3})[ \t]*$/;
const NAMED =
  /^[ \t]*([0-9]{1,2}) (jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?) ([12][0-9]{3})[ \t]*$/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const YES = new Set(["yes", "y", "true", "1"]);
const NO = new Set(["no", "n", "false", "0"]);

/** No number, date or yes has more letters. It also keeps a very long text from being read slowly. */
const LONGEST = 64;

/** Without the spaces and tabs around it. One step a letter, however many blanks somebody typed. */
function trimmed(t: string): string {
  const blank = (at: number) => t[at] === " " || t[at] === "\t";
  let from = 0;
  let to = t.length;
  while (from < to && blank(from)) from += 1;
  while (to > from && blank(to - 1)) to -= 1;
  return t.slice(from, to);
}
const two = (n: number) => String(n).padStart(2, "0");

/** A real day as YYYY-MM-DD, or null: 31/02/2026 is not one. */
function dayOf(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day
    ? `${year}-${two(month)}-${two(day)}`
    : null;
}

function dateOf(text: string): string | null {
  const iso = ISO.exec(text);
  if (iso) return dayOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const dayFirst = DAY_FIRST.exec(text);
  if (dayFirst) return dayOf(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]));
  const named = NAMED.exec(text);
  return named
    ? dayOf(
        Number(named[3]),
        MONTHS.indexOf(named[2]!.slice(0, 3).toLowerCase()) + 1,
        Number(named[1]),
      )
    : null;
}

function textOf(value: unknown, from: Kind): string {
  if (from === "boolean") return value ? "Yes" : "No";
  if (from === "list") return toValues(value).join(", ");
  if (from !== "date") return toString(value);
  const day = toLocalDate(value);
  return day
    ? `${two(day.getDate())}/${two(day.getMonth() + 1)}/${day.getFullYear()}`
    : toString(value);
}

export const isBlank = (value: unknown) =>
  value == null || (Array.isArray(value) ? value.length === 0 : toString(value).trim() === "");

/** A value in the form a list asks for. null when it does not fit. */
export function convert(value: unknown, from: Kind, to: ListForm): unknown {
  if (isBlank(value)) return null;
  if (from === "text" && (to === "number" || to === "date" || to === "boolean")) {
    if (toString(value).length > LONGEST) return null;
  }
  switch (to) {
    case "text":
      return textOf(value, from);
    case "one":
      return toValues(value).length === 1 ? toValues(value)[0]! : null;
    case "number": {
      if (from === "boolean") return value ? 1 : 0;
      const text = toString(value);
      return NUMBER.test(text) ? Number(text.replace(/[^0-9.-]/g, "")) : null;
    }
    case "date":
      return dateOf(toString(value));
    case "boolean": {
      if (from === "number") return Number(value) !== 0;
      const word = trimmed(toString(value)).toLowerCase();
      return YES.has(word) ? true : NO.has(word) ? false : null;
    }
    case "list":
      return toString(value).split(",").map(trimmed).filter(Boolean);
  }
}

/** How a column is read when it was given another type; null when its values stay as they are. */
export function converterOf(column: ColumnDef): ((value: unknown) => unknown) | null {
  const to = formOf(column);
  if (!to) return null;
  const from = KINDS[column.from!.type]!;
  // A choice shows its name, so its name is what is read.
  const names = new Map((column.from!.options ?? []).map((o) => [o.value, o.label]));
  return (value) => convert(names.get(toString(value)) ?? value, from, to);
}

/** Whether what a filter line asks still means something for a column that was given another type. */
export function ruleFits(rule: Pick<FilterRule, "op" | "value">, column: ColumnDef): boolean {
  if (!column.from) return true;
  if (!operatorsFor(column.type).some((o) => o.value === rule.op)) return false;
  const value = toString([rule.value].flat()[0]).trim();
  if (!value || VALUELESS_OPERATORS.includes(rule.op)) return true;
  if (column.type === "number") return Number.isFinite(Number(value));
  return column.type !== "date" || toLocalDate(value) !== undefined;
}
