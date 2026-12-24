import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfYear,
  format,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
} from "date-fns";
import { toLocalDate } from "./columnTypes";
import type { Scale, Step } from "./types";

/**
 * The days and periods of a calendar, a timeline and a chart. A day is written YYYY-MM-DD and belongs
 * to no time zone, as a date cell shows it. Weeks start on Monday.
 */

const MONDAY = { weekStartsOn: 1 } as const;

const pad = (n: number, wide = 2) => String(n).padStart(wide, "0");
/** By hand, as a formatter is slow and a list can have thousands. */
export const dayKey = (d: Date) =>
  `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const PLAIN = /^[1-9]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|1\d|2[0-8])$/;
/** The day a value names, or null. */
export const dayIn = (value: unknown): string | null => {
  // Nearly every value: a list can have thousands, and reading a date is slow.
  if (typeof value === "string") {
    const day = value.slice(0, 10);
    if ((value.length === 10 || value[10] === "T") && PLAIN.test(day)) return day;
  }
  const d = toLocalDate(value);
  // Other years are typing mistakes, and the far ones have no weeks or months to draw.
  return d && d.getFullYear() >= 1000 && d.getFullYear() <= 9999 ? dayKey(d) : null;
};
const MOMENT = /^.{10}T(?!00:00:00(\.0+)?(Z|[+-]00:?00)$).{5,20}(Z|[+-]\d\d:?\d\d)$/;
export type DateColumn = { key: string; type: string };
/**
 * The day of a row's date, as the table's own cell says it: a `date` is the day that is written, and
 * another kind is a moment, such as 2026-12-24T23:30:00Z, on the day it was where this person is.
 * Midnight in UTC is how some lists write a plain day.
 */
export const dayOf = (row: Record<string, unknown>, col: DateColumn): string | null => {
  const value = row[col.key];
  const moment = col.type !== "date" && typeof value === "string" && MOMENT.test(value);
  return dayIn(moment ? new Date(value) : value);
};
const dateOf = (day: string) => toLocalDate(day)!;
/** The day, or the nearest that four digits of a year can write, as days are compared as text. */
const near = (at: Date) =>
  at.getFullYear() < 1000 ? "1000-01-01" : at.getFullYear() > 9999 ? "9999-12-31" : dayKey(at);

/** The first and last day of the period that holds this day. */
export function periodOf(day: string, scale: Scale): { from: string; to: string } {
  const d = dateOf(day);
  const [from, to] = {
    week: () => [startOfWeek(d, MONDAY), endOfWeek(d, MONDAY)] as const,
    month: () => [startOfMonth(d), endOfMonth(d)] as const,
    quarter: () => [startOfQuarter(d), endOfQuarter(d)] as const,
    year: () => [startOfYear(d), endOfYear(d)] as const,
  }[scale]();
  return { from: near(from), to: near(to) };
}

/** What a calendar draws: whole weeks, so a month also shows the days around it. */
export function calendarOf(day: string, scale: Scale): { from: string; to: string } {
  const { from, to } = periodOf(day, scale);
  return { from: periodOf(from, "week").from, to: periodOf(to, "week").to };
}

/**
 * What a timeline draws around a day: whole weeks or months, with some time before it and more after,
 * so a bar that crosses the end of a month stays whole.
 */
export function windowOf(day: string, scale: Scale): { from: string; to: string } {
  if (scale === "week") return periodOf(day, "week");
  const d = dateOf(day);
  const monday = startOfWeek(d, MONDAY);
  const [from, to] = {
    month: () => [addWeeks(monday, -1), addDays(monday, 34)] as const,
    quarter: () => [addWeeks(monday, -5), addDays(monday, 55)] as const,
    year: () => [startOfMonth(addMonths(d, -6)), endOfMonth(addMonths(d, 5))] as const,
  }[scale]();
  return { from: near(from), to: near(to) };
}

const dayNumber = (day: string) =>
  Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86_400_000;
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

/** The same days and one on each side: what a server calls a day can be the next one for this person. */
export const aroundDays = ({ from, to }: { from: string; to: string }) => ({
  from: near(addDays(dateOf(from), -1)),
  to: near(addDays(dateOf(to), 1)),
});

export function daysOf({ from, to }: { from: string; to: string }): string[] {
  const start = dateOf(from);
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => dayKey(addDays(start, i)));
}

/** The same place one period on, or back. */
export function move(day: string, scale: Scale, by: number): string {
  const d = dateOf(day);
  if (scale === "week") return near(addWeeks(d, by));
  if (scale === "month") return near(addMonths(d, by));
  return near(scale === "quarter" ? addMonths(d, by * 3) : addYears(d, by));
}

export function periodName(day: string, scale: Scale): string {
  const d = dateOf(day);
  if (scale === "month") return format(d, "MMMM yyyy");
  if (scale === "quarter") return format(d, "'Quarter' Q, yyyy");
  if (scale === "year") return format(d, "yyyy");
  const { from, to } = periodOf(day, "week");
  const [a, b] = [dateOf(from), dateOf(to)];
  const start = from.slice(0, 7) === to.slice(0, 7) ? 'd' : from.slice(0, 4) === to.slice(0, 4) ? 'd MMM' : 'd MMM yyyy'; // prettier-ignore
  return `${format(a, start)} to ${format(b, "d MMM yyyy")}`;
}

/** "14 Dec 2026 to 24 Jan 2027", with the year once when it is the same. */
export function windowName({ from, to }: { from: string; to: string }, scale: Scale): string {
  const how = scale === "year" ? "MMM" : "d MMM";
  const start = from.slice(0, 4) === to.slice(0, 4) ? how : `${how} yyyy`;
  return `${nameDay(from, start)} to ${nameDay(to, `${how} yyyy`)}`;
}

export const nameDay = (day: string, how = "EEEE, d MMMM yyyy") => format(dateOf(day), how);

/** The first day of every column of a timeline: days in a week, months in a year, weeks in the rest. */
export function columnsOf(period: { from: string; to: string }, scale: Scale): string[] {
  const days = daysOf(period);
  if (scale === "week") return days;
  if (scale === "year") return days.filter((d) => d.endsWith("-01"));
  return days.filter((d) => dateOf(d).getDay() === 1);
}

export type Heading = {
  day: string;
  /** On one line: "21 – 27 Dec". */
  whole: string;
  /** The same on two lines, for a narrow column. */
  top: string;
  under: string;
};

/**
 * The names of the columns, each with all of its time: "21 – 27 Dec", "28 Dec – 3 Jan". The first says the
 * year, and so does the first that lies whole in another year. `shows` leaves out names there is no room for.
 */
export function headingsOf(
  columns: string[],
  last: string,
  scale: Scale,
  shows: (i: number) => boolean = () => true,
): Heading[] {
  let said = "";
  return columns.map((day, i) => {
    const next = columns[i + 1];
    const end =
      scale === "week" ? day : next ? format(addDays(dateOf(next), -1), "yyyy-MM-dd") : last;
    const [a, b] = [nameDay(day, "MMM"), nameDay(end, "MMM")];
    const [name = '', top = '', second = ''] =
      scale === 'week'
        ? [nameDay(day, 'EEE d MMM'), nameDay(day, 'EEE d'), a]
        : scale === 'year'
          ? [a, a, '']
          : a === b
            ? [`${nameDay(day, 'd')} – ${nameDay(end, 'd')} ${a}`, `${nameDay(day, 'd')} – ${nameDay(end, 'd')}`, a] // prettier-ignore
            : [`${nameDay(day, 'd MMM')} – ${nameDay(end, 'd MMM')}`, `${nameDay(day, 'd MMM')} –`, nameDay(end, 'd MMM')]; // prettier-ignore
    const year = day.slice(0, 4);
    if (!shows(i) || year !== end.slice(0, 4) || year === said)
      return { day, whole: name, top, under: second };
    said = year;
    return {
      day,
      whole: `${name} ${year}`,
      top,
      under: `${second} ${scale === "year" ? year : `’${year.slice(2)}`}`.trim(),
    };
  });
}

// --- Steps of a chart ---

/** The first day of the step that holds this day. */
export function stepOf(day: string, step: Step): string {
  return step === "day" ? dayKey(startOfDay(dateOf(day))) : periodOf(day, step).from;
}
export const nextStep = (day: string, step: Step) =>
  step === "day" ? dayKey(addDays(dateOf(day), 1)) : move(day, step, 1);
/** The last day of the step that starts here. */
export const stepEnd = (day: string, step: Step) => (step === "day" ? day : periodOf(day, step).to);

const STEP_NAME: Record<Step, string> = {
  day: "d MMM yyyy",
  week: "'Week of' d MMM yyyy",
  month: "MMM yyyy",
  quarter: "'Q'Q yyyy",
  year: "yyyy",
};
export const stepName = (day: string, step: Step) => nameDay(day, STEP_NAME[step]);
