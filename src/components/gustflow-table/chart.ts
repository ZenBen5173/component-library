import { type DateColumn, daysBetween, dayOf, nextStep, stepEnd, stepName, stepOf } from "./dates";
import { DATED, groupRows, NO_VALUE, numberOf, type Row } from "./rows";
import {
  STEPS,
  type ChartView,
  type ColumnAggregate,
  type ColumnDef,
  type FilterRule,
  type Step,
} from "./types";

/** From rows to what a chart draws (ADR 0073). Plain functions, so the numbers can be tested. */

/** The value of the one part that holds everything not named. A real value never has this NUL. */
export const OTHER = "\0other";
/** More bars than this say nothing. The rest go together. */
const MOST_MARKS = 24;
const MOST_SLICES = 8;
/** As many colors as can be told apart. */
export const MOST_SERIES = 8;
const MOST_STEPS = 120;

export type Part = { value: string; label: string; amount: number | null };
export type Mark = Part & { rows: Row[]; parts: Part[] };
export type ChartData = {
  marks: Mark[];
  /** One when nothing divides the bars. */
  series: { value: string; label: string }[];
  /** The step used, which is longer than the chosen one when there would be too many. */
  step: Step;
  longer: boolean;
  /** Whether the parts of a bar stand on top of each other, or side by side. */
  stacked: boolean;
  /** The average and so on of a whole cannot be cut into slices. */
  slices: boolean;
};

const isDated = (c: ColumnDef) => DATED.has(c.type);

/** A date column's rows by step, with the empty steps between them. */
function stepped(rows: Row[], x: DateColumn, chosen: Step) {
  const days = new Map<string, Row[]>();
  const none: Row[] = [];
  for (const row of rows) {
    const day = dayOf(row, x);
    if (!day) none.push(row);
    else (days.get(day) ?? days.set(day, []).get(day)!).push(row);
  }
  const sorted = [...days.keys()].sort();
  const [first, last] = [sorted[0], sorted.at(-1)];
  let step = chosen;
  if (first && last) {
    const length = { day: 1, week: 7, month: 30, quarter: 91, year: 365 };
    const span = daysBetween(first, last);
    while (step !== "year" && span / length[step] > MOST_STEPS)
      step = STEPS[STEPS.indexOf(step) + 1]!;
  }
  const found = new Map<string, Row[]>();
  if (first && last)
    // A wrong year in one row must not draw thousands of empty steps.
    for (let at = stepOf(first, step), n = 0; at <= last && n < MOST_STEPS * 2; n += 1) {
      found.set(at, []);
      at = nextStep(at, step);
    }
  for (const day of sorted) {
    const at = stepOf(day, step);
    const list = found.get(at) ?? found.set(at, []).get(at)!;
    for (const row of days.get(day)!) list.push(row);
  }
  const groups = [...found].map(([value, list]) => ({
    value,
    label: stepName(value, step),
    rows: list,
  }));
  if (none.length) groups.push({ value: NO_VALUE, label: "No date", rows: none });
  return { groups, step };
}

/** The largest ones by `size`, in the order they had, and the others together. */
function fold<T extends { value: string; label: string; rows: Row[] }>(
  all: T[],
  most: number,
  size: (g: T) => number,
) {
  if (all.length <= most) return all;
  const kept = new Set([...all].sort((a, b) => size(b) - size(a)).slice(0, most - 1));
  const rest = all.filter((g) => !kept.has(g));
  // A row with two goods may stand in two of them.
  const rows = [...new Set(rest.flatMap((g) => g.rows))];
  return [
    ...all.filter((g) => kept.has(g)),
    { value: OTHER, label: `Other (${rest.length})`, rows },
  ];
}

export function chartOf(
  rows: Row[],
  view: ChartView,
  x: ColumnDef,
  split: ColumnDef | undefined,
): ChartData {
  const amount = (list: Row[]) => numberOf(list, view.y, view.how);
  const size = (g: { rows: Row[] }) => Math.abs(amount(g.rows) ?? 0);
  const adds = view.how === "count" || view.how === "sum";
  const dated = isDated(x);
  const steps = dated ? stepped(rows, x, view.step) : null;
  let groups: { value: string; label: string; rows: Row[] }[] = steps?.groups ?? groupRows(rows, x);
  // Choices keep the order they are listed in. Other values stand from most to least.
  if (!dated && !x.options?.length && x.type !== "checkbox" && x.type !== "boolean")
    groups = groups
      .map((g) => ({
        g,
        at: g.value === NO_VALUE ? -Infinity : (amount(g.rows) ?? -Infinity),
      }))
      .sort((a, b) => b.at - a.at)
      .map(({ g }) => g);
  const slices = adds && groups.every((g) => (amount(g.rows) ?? 0) >= 0);
  const donut = view.kind === "donut" && slices;
  if (donut) groups = fold(groups, MOST_SLICES, size);
  else if (!dated) groups = fold(groups, MOST_MARKS, size);

  // One order for the whole chart, so a color means the same in every bar.
  const divided = split && split.key !== x.key && !donut ? groupRows(rows, split) : [];
  const series = fold(divided, MOST_SERIES, (g) => g.rows.length).map(({ value, label }) => ({
    value,
    label,
  }));
  const known = new Set(series.map((s) => s.value));
  const marks = groups.map((g): Mark => {
    if (!series.length) {
      const whole = { value: g.value, label: g.label, amount: amount(g.rows) };
      return { ...whole, rows: g.rows, parts: [whole] };
    }
    const by = new Map<string, Row[]>();
    for (const part of groupRows(g.rows, split!)) {
      const value = known.has(part.value) ? part.value : OTHER;
      by.set(value, [...(by.get(value) ?? []), ...part.rows]);
    }
    return {
      value: g.value,
      label: g.label,
      amount: amount(g.rows),
      rows: g.rows,
      parts: series.map((s) => ({
        ...s,
        amount: by.has(s.value) ? amount(by.get(s.value)!) : null,
      })),
    };
  });
  return {
    marks,
    series: series.length ? series : [{ value: "", label: "" }],
    step: steps?.step ?? view.step,
    longer: !!steps && steps.step !== view.step,
    // Averages on top of each other add up to nothing, and a part below zero has no place in a pile.
    stacked: adds && marks.every((m) => m.parts.every((p) => (p.amount ?? 0) >= 0)),
    slices,
  };
}

/** The lines that find a mark's rows on the server. null when no question can say it. */
export function rulesFor(x: ColumnDef, value: string, step: Step): FilterRule[] | null {
  const line = (op: FilterRule["op"], v = ""): FilterRule => ({
    id: `mark-${op}`,
    key: x.key,
    op,
    value: v,
  });
  if (value === OTHER) return null;
  if (value === NO_VALUE) return [line("is_empty")];
  if (isDated(x)) return [line("on_or_after", value), line("on_or_before", stepEnd(value, step))];
  if (x.type === "checkbox" || x.type === "boolean")
    return [line(value === "Yes" ? "is_checked" : "is_unchecked")];
  return [line(x.type === "multi_select" ? "contains" : "is", value)];
}

const HOW: Record<Exclude<ColumnAggregate, "count">, string> = {
  sum: "Sum",
  avg: "Average",
  min: "Lowest",
  max: "Highest",
};
/** What a chart measures, in words. */
export const measureName = (how: ColumnAggregate, y: ColumnDef | undefined) =>
  how === "count" || !y ? "Number of rows" : `${HOW[how]} of ${y.label}`;

/** Round steps for an axis from the lowest to the highest value, zero included. `whole`: for a count. */
export function axisOf(low: number, high: number, whole = false, about = 4): number[] {
  const [min, max] = [Math.min(0, low), Math.max(0, high)];
  if (min === max) return [0, 1];
  const rough = (max - min) / about;
  const power = 10 ** Math.floor(Math.log10(rough));
  const sizes = whole ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = Math.max(
    whole ? 1 : 0,
    sizes.map((n) => n * power).find((n) => n >= rough)!,
  );
  const from = Math.floor(min / step);
  const to = Math.ceil(max / step);
  // Counted in whole steps, so 0.1 + 0.2 never shows.
  return Array.from({ length: to - from + 1 }, (_, i) =>
    Number(((from + i) * step).toPrecision(12)),
  );
}

/** What a chart asks of a long list: only its own columns. Nothing when it cannot be drawn. */
export function chartAsks(
  how: ChartView["how"],
  ...[x, y, split]: (ColumnDef | undefined)[]
): { only?: string[]; sort?: [] } {
  if (!x || (how !== "count" && !y)) return {};
  const only = [x, y, split].flatMap((c) => c?.key ?? []);
  return { only: [...new Set(only)].sort(), sort: [] };
}
