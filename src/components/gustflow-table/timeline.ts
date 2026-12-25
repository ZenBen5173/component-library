import { type DateColumn, dayOf, daysBetween, windowOf } from "./dates";
import { writeNumber, type Row } from "./rows";
import type { Scale } from "./types";

/** Where the bars of a timeline go (ADR 0075). Plain functions, so the packing can be tested by itself. */

export type Span = { start: string; end: string };
export type Bar = Span & { row: Row };

/** The days a row runs over. One date alone is one day, whichever it is. null: it has none. */
export function spanOf(row: Row, startCol: DateColumn, endCol?: DateColumn): Span | null {
  const end = endCol ? dayOf(row, endCol) : null;
  const start = dayOf(row, startCol) ?? end;
  if (!start) return null;
  // An end before the start is a mistake in the row: only its start is sure.
  return { start, end: end && end > start ? end : start };
}

/** The time on screen: its first day, how many days, and how many pixels they have. */
export type Frame = { from: string; days: number; room: number };

/** Where a day starts, in pixels. A day that is not on screen has a place too, outside of it. */
export const xOfDay = (frame: Frame, day: string) =>
  (daysBetween(frame.from, day) * frame.room) / frame.days;

/** The column that a day is in, from its line to the next one. null: the day is not on screen. */
export function columnOf(day: string, starts: string[], last: string, frame: Frame) {
  if (day < frame.from || day > last) return null;
  const i = starts.findLastIndex((start) => start <= day);
  // The time on screen can start halfway through a month: what is before its first line is a column too.
  const start = starts[i] ?? frame.from;
  const next = starts[i + 1];
  const left = xOfDay(frame, start);
  return { day: start, left, width: (next ? xOfDay(frame, next) : frame.room) - left };
}

const touches = (s: Span, w: { from: string; to: string }) => s.end >= w.from && s.start <= w.to;

/** The shortest time around today that shows at least half of the rows; the longest when none does. */
export function scaleFor(spans: Span[], today: string): Scale {
  const most = (["month", "quarter"] as const).find((scale) => {
    const w = windowOf(today, scale);
    return spans.filter((s) => touches(s, w)).length * 2 >= spans.length;
  });
  return most ?? "year";
}

/** The bars that show in this time, whole or in part. */
export const within = (bars: Bar[], window: { from: string; to: string }) =>
  bars.filter((bar) => bar.end >= window.from && bar.start <= window.to);

const SHORTEST = 10;
/** One day is a dot this wide, however wide the day is. */
export const DOT = 14;
/** The least a finger or a mouse can hit. */
const TARGET = 24;
/** From here on a bar holds enough of a name to know it by. */
const INSIDE = 110;
const PADDING = 18;
const LONGEST = 220;
/** Between the bar and the words beside it. */
export const BESIDE = 4;

const BROAD = /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/g;
/** About how wide small words are. Worked out from the letters, as measuring each one is slow. */
export const wordsWidth = (words: string) => {
  const broad = words.match(BROAD)?.length ?? 0;
  return Math.min(LONGEST, Math.ceil((words.length - broad) * 6.7 + broad * 12.5));
};

export type Placed = Bar & {
  left: number;
  width: number;
  /** Where its words stand. none: there is no room for them. */
  words: "in" | "right" | "left" | "none";
  /** Only its name fits, not the rest of its words. */
  short: boolean;
  /** The room it takes with its words. */
  from: number;
  to: number;
};

/**
 * Where a bar and its words go on a line this wide, in pixels: all of its words, in it or beside it,
 * else its name alone. Never a scrap of a word.
 */
export function placeBar(
  bar: Bar,
  window: { from: string; to: string },
  width: number,
  words: number,
  name = words,
): Placed {
  const day = width / (daysBetween(window.from, window.to) + 1);
  const dot = bar.start === bar.end;
  const least = dot ? DOT : SHORTEST;
  const left = Math.max(
    0,
    Math.min(Math.max(0, daysBetween(window.from, bar.start) * day), width - least),
  );
  const right = Math.min(width, (daysBetween(window.from, bar.end) + 1) * day);
  const long = dot ? DOT : Math.max(SHORTEST, right - left);
  const at = { ...bar, left, width: long, from: left, to: left + long };
  for (const [wide, short] of [
    [words, false],
    [name, true],
  ] as const) {
    if (!dot && long >= wide + PADDING) return { ...at, words: "in", short };
    if (at.to + wide + BESIDE <= width)
      return { ...at, words: "right", short, to: at.to + wide + BESIDE };
    if (left - wide - BESIDE >= 0)
      return { ...at, words: "left", short, from: left - wide - BESIDE };
  }
  if (long >= INSIDE) return { ...at, words: "in", short: true };
  const spare = Math.max(0, TARGET - long) / 2;
  return {
    ...at,
    words: "none",
    short: true,
    from: Math.max(0, left - spare),
    to: Math.min(width, at.to + spare),
  };
}

/**
 * Puts bars that do not overlap on the same line, on as few lines as there can be: a bar takes a line
 * that is free again, and a new one only when none is.
 */
export function pack(bars: Placed[], gap = 6): Placed[][] {
  const order = [...bars].sort((a, b) => a.from - b.from || b.to - a.to);
  const byEnd = order.map((_, i) => i).sort((a, b) => order[a]!.to - order[b]!.to);
  const lineOf: number[] = [];
  const free: number[] = [];
  const lines: Placed[][] = [];
  let ended = 0;
  order.forEach((bar, i) => {
    // Every bar that ended before this one starts was placed earlier, as it also started earlier.
    while (ended < byEnd.length && order[byEnd[ended]!]!.to + gap <= bar.from)
      free.push(lineOf[byEnd[ended++]!]!);
    const line = free.pop() ?? lines.push([]) - 1;
    lineOf[i] = line;
    lines[line]!.push(bar);
  });
  return lines;
}

/** A value in words, for a bar. */
export function inWords(value: unknown, isNumber: boolean, asText: (v: unknown) => string): string {
  if (value == null || value === "") return "";
  const n = isNumber ? Number(value) : NaN;
  return Number.isFinite(n) ? writeNumber(n) : asText(value);
}
