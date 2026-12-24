import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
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

export const dayKey = (d: Date) => format(d, "yyyy-MM-dd");
/** The day a value names, or null. */
export const dayIn = (value: unknown): string | null => {
  const d = toLocalDate(value);
  // Other years are typing mistakes, and the far ones have no weeks or months to draw.
  return d && d.getFullYear() >= 1000 && d.getFullYear() <= 9999 ? dayKey(d) : null;
};
const dateOf = (day: string) => toLocalDate(day)!;

/** The first and last day of the period that holds this day. */
export function periodOf(day: string, scale: Scale): { from: string; to: string } {
  const d = dateOf(day);
  const [from, to] = {
    week: () => [startOfWeek(d, MONDAY), endOfWeek(d, MONDAY)] as const,
    month: () => [startOfMonth(d), endOfMonth(d)] as const,
    quarter: () => [startOfQuarter(d), endOfQuarter(d)] as const,
    year: () => [startOfYear(d), endOfYear(d)] as const,
  }[scale]();
  return { from: dayKey(from), to: dayKey(to) };
}

/** What a calendar draws: whole weeks, so a month also shows the days around it. */
export function calendarOf(day: string, scale: Scale): { from: string; to: string } {
  const { from, to } = periodOf(day, scale);
  return { from: periodOf(from, "week").from, to: periodOf(to, "week").to };
}

export function daysBetween(from: string, to: string): number {
  return differenceInCalendarDays(dateOf(to), dateOf(from));
}

export function daysOf({ from, to }: { from: string; to: string }): string[] {
  const start = dateOf(from);
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => dayKey(addDays(start, i)));
}

/** The same place one period on, or back. */
export function move(day: string, scale: Scale, by: number): string {
  const d = dateOf(day);
  if (scale === "week") return dayKey(addWeeks(d, by));
  if (scale === "month") return dayKey(addMonths(d, by));
  return dayKey(scale === "quarter" ? addMonths(d, by * 3) : addYears(d, by));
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

export const nameDay = (day: string, how = "EEEE, d MMMM yyyy") => format(dateOf(day), how);

/** The marks above a timeline: each with its first day and its name. */
export function ticksOf(day: string, scale: Scale): { day: string; label: string }[] {
  const period = periodOf(day, scale);
  const days = daysOf(period);
  if (scale === "week") return days.map((d) => ({ day: d, label: nameDay(d, "EEE d") }));
  if (scale === "year")
    return days.filter((d) => d.endsWith("-01")).map((d) => ({ day: d, label: nameDay(d, "MMM") }));
  const mondays = days.filter((d) => dateOf(d).getDay() === 1);
  // The first days get a name too when there is room for it before the first Monday.
  if (daysBetween(period.from, mondays[0]!) > 3) mondays.unshift(period.from);
  return mondays.map((d) => ({ day: d, label: nameDay(d, "d MMM") }));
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
