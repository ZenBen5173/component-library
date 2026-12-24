"use client";

/**
 * The rows as a chart (ADR 0073): bars, bars on their side, a line or a donut. Drawn by hand, as the
 * four shapes need no library. The numbers are also there as a table, where a keyboard can open the
 * rows behind each one.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { ChartTip } from "@/components/ui/chart-tip";
import { cn } from "@/lib/utils";
import { axisOf, chartOf, measureName, OTHER, rulesFor, type ChartData, type Mark } from "../chart";
import { NUMBER, type Row } from "../rows";
import type { ChartView as Asked, ColumnDef, FilterRule } from "../types";
import { ListView, type CardDef } from "./Views";

const HEIGHT = 320;
const TOP = 22;
const BOTTOM = 30;
const SHORT = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const said = (n: number | null) => (n === null ? "No value" : NUMBER.format(n));
const plural = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "row" : "rows"}`;

/** Gold when nothing divides the chart; else one color each, always in the same order. */
const colorOf = (data: ChartData, value: string) => {
  if (value === OTHER) return "var(--muted-foreground)";
  if (data.series.length === 1 && !data.series[0]!.label) return "var(--gold-solid)";
  return `var(--series-${data.series.findIndex((s) => s.value === value) + 1})`;
};

/** The width there is, so words keep their size on every screen. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setWidth(Math.max(240, el.clientWidth)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A bar with round corners only at its far end. */
function barPath(x: number, y0: number, y1: number, w: number) {
  const r = Math.min(4, w / 2, Math.abs(y1 - y0));
  const d = y1 < y0 ? r : -r;
  return `M${x},${y0}V${y1 + d}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + d}V${y0}Z`;
}

type Drawn = {
  data: ChartData;
  whole: boolean;
  over: number | null;
  onOver: (i: number | null) => void;
  onPick?: (m: Mark) => void;
  title: string;
};

/** Bars and lines share one frame: the axis, its lines and the names below. */
function Upright({ data, whole, over, onOver, onPick, title, line }: Drawn & { line: boolean }) {
  const [ref, width] = useWidth();
  const { marks, series } = data;
  const pile = !line && data.stacked && series.length > 1;
  const values = marks.flatMap((m) =>
    pile
      ? [m.parts.reduce((sum, p) => sum + (p.amount ?? 0), 0)]
      : m.parts.flatMap((p) => p.amount ?? []),
  );
  const ticks = axisOf(Math.min(0, ...values), Math.max(0, ...values), whole);
  const [low, high] = [ticks[0]!, ticks.at(-1)!];
  const left = 12 + Math.max(...ticks.map((t) => SHORT.format(t).length)) * 7;
  const y = (v: number) => TOP + ((high - v) / (high - low)) * (HEIGHT - TOP - BOTTOM);
  const band = (width - left - 4) / Math.max(1, marks.length);
  const middle = (i: number) => left + band * (i + 0.5);
  // Names that would touch are left out; the rest stay readable.
  const letters = Math.max(...marks.map((m) => m.label.length));
  const everyNth = Math.ceil(Math.min(letters * 6.5 + 10, 74) / band);
  const fits = Math.floor((band * everyNth - 8) / 6.5);
  const size = Math.min(line ? 0 : 24 * (pile ? 1 : series.length), band * 0.7);
  const written = !line && marks.length <= 12 && (pile || series.length === 1);
  /** The top of a mark, with the number or the dot that stands on it. */
  const topOf = (i: number) => {
    const { parts } = marks[i]!;
    const tallest = pile ? values[i]! : Math.max(...parts.flatMap((p) => p.amount ?? []));
    if (!Number.isFinite(tallest)) return y(0);
    return line ? y(tallest) - 5 : y(Math.max(0, tallest)) - (written ? 17 : 0);
  };

  return (
    <div ref={ref} className="relative" onPointerLeave={() => onOver(null)}>
      <svg role="img" aria-label={title} width={width} height={HEIGHT} className="block max-w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={left}
              x2={width}
              y1={y(t)}
              y2={y(t)}
              stroke={t === 0 ? "var(--input)" : "var(--border)"}
            />
            <text
              x={left - 8}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-muted-foreground text-[11px] tabular-nums"
            >
              {SHORT.format(t)}
            </text>
          </g>
        ))}
        {over !== null && marks[over] && (
          <rect
            x={left + band * over}
            y={TOP - 6}
            width={band}
            height={HEIGHT - TOP - BOTTOM + 6}
            className="fill-accent/60"
          />
        )}
        {line
          ? series.map((s, at) => {
              const color = colorOf(data, s.value);
              // A step without a value leaves a gap; a line through it would invent one.
              const runs: { i: number; v: number }[][] = [[]];
              marks.forEach((m, i) => {
                const v = m.parts[at]!.amount;
                if (v === null) runs.push([]);
                else runs.at(-1)!.push({ i, v });
              });
              return (
                <g key={s.value}>
                  {runs.map((run, n) =>
                    run.length > 1 ? (
                      <path
                        key={n}
                        d={run
                          .map(({ i, v }, k) => `${k ? "L" : "M"}${middle(i)},${y(v)}`)
                          .join("")}
                        fill="none"
                        stroke={color}
                        strokeWidth={2}
                        strokeLinejoin="round"
                      />
                    ) : null,
                  )}
                  {runs.flat().map(({ i, v }) =>
                    i === over || marks.length <= 16 || runs.some((r) => r.length === 1 && r[0]!.i === i) ? ( // prettier-ignore
                      <circle
                        key={i}
                        cx={middle(i)}
                        cy={y(v)}
                        r={4}
                        fill={color}
                        stroke="var(--card)"
                        strokeWidth={2}
                      />
                    ) : null,
                  )}
                </g>
              );
            })
          : marks.map((m, i) => {
              let sum = 0;
              const w = pile ? size : size / series.length;
              const top = m.parts.findLastIndex((p) => p.amount);
              return m.parts.map((p, at) => {
                if (!p.amount) return null;
                const from = pile ? sum : 0;
                sum += p.amount;
                const x = middle(i) - size / 2 + (pile ? 0 : at * w);
                // Two pixels of the card between touching parts.
                const [y0, y1] = [y(from) - (pile && from ? 2 : 0), y(pile ? sum : p.amount)];
                const wide = Math.max(1, w - (pile || series.length === 1 ? 0 : 2));
                if (pile && y0 - y1 < 0.5) return null;
                return (
                  <path
                    key={`${i} ${at}`}
                    d={
                      !pile || at === top
                        ? barPath(x, y0, y1, wide)
                        : `M${x},${y0}V${y1}H${x + wide}V${y0}Z`
                    }
                    fill={colorOf(data, p.value)}
                  />
                );
              });
            })}
        {written &&
          marks.map((m, i) =>
            m.amount === null ? null : (
              <text
                key={i}
                x={middle(i)}
                y={y(Math.max(0, values[i] ?? m.amount)) - 6}
                textAnchor="middle"
                className="fill-foreground text-[11px] tabular-nums"
              >
                {NUMBER.format(m.amount).length * 7 < band - 8
                  ? NUMBER.format(m.amount)
                  : SHORT.format(m.amount)}
              </text>
            ),
          )}
        {marks.map((m, i) =>
          i % everyNth === 0 ? (
            <text
              key={i}
              x={Math.min(middle(i), width - Math.min(m.label.length, fits) * 3.3)}
              y={HEIGHT - 10}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {m.label.length > fits ? `${m.label.slice(0, Math.max(1, fits - 1))}…` : m.label}
            </text>
          ) : null,
        )}
        {marks.map((_, i) => (
          <rect
            key={i}
            data-mark={i}
            x={left + band * i}
            y={0}
            width={band}
            height={HEIGHT}
            fill="transparent"
            className={cn(onPick && "cursor-pointer")}
            onPointerEnter={() => onOver(i)}
            onClick={() => onPick?.(marks[i]!)}
          />
        ))}
      </svg>
      {over !== null && marks[over] && (
        <Tip data={data} mark={marks[over]} x={middle(over)} y={topOf(over)} />
      )}
    </div>
  );
}

/** What a mark stands for, value first. */
function Tip({
  data,
  mark,
  ...place
}: {
  data: ChartData;
  mark: Mark;
  x: number | `${number}%`;
  y: number;
  above?: number;
}) {
  const divided = data.series.length > 1;
  return (
    <ChartTip
      {...place}
      className="max-w-56 rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md"
    >
      <p className="text-muted-foreground">{mark.label}</p>
      <p className="text-sm font-semibold tabular-nums">{said(mark.amount)}</p>
      {divided &&
        mark.parts.map((p) =>
          p.amount === null ? null : (
            <p key={p.value} className="mt-0.5 flex items-center gap-1.5">
              <Dot color={colorOf(data, p.value)} />
              <span className="truncate text-muted-foreground">{p.label}</span>
              <span className="ml-auto pl-3 tabular-nums">{said(p.amount)}</span>
            </p>
          ),
        )}
    </ChartTip>
  );
}

const Dot = ({ color }: { color: string }) => (
  <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
);

/** Bars on their side: room for long names, and every value is written. */
function Sideways({ data, over, onOver, onPick }: Drawn) {
  const pile = data.stacked && data.series.length > 1;
  const ends = data.marks.flatMap((m) =>
    pile ? [m.parts.reduce((s, p) => s + (p.amount ?? 0), 0)] : m.parts.map((p) => p.amount ?? 0),
  );
  const low = Math.min(0, ...ends);
  const span = Math.max(0, ...ends) - low || 1;
  const zero = (-low / span) * 100;
  const share = (v: number) => (Math.abs(v) / span) * 100;
  const divided = data.series.length > 1;
  /** The middle of a mark's bars: of the pile, or of the longest one. */
  const middle = (m: Mark, i: number) => {
    if (pile) return share(ends[i]!) / 2;
    const longest = m.parts.reduce(
      (most, p) => (Math.abs(p.amount ?? 0) > Math.abs(most) ? p.amount! : most),
      0,
    );
    return zero + ((longest / span) * 100) / 2;
  };
  return (
    <div onPointerLeave={() => onOver(null)}>
      {data.marks.map((m, i) => (
        <div
          key={m.value}
          data-mark={i}
          onPointerEnter={() => onOver(i)}
          onClick={() => onPick?.(m)}
          className={cn(
            "grid grid-cols-[minmax(5rem,28%)_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-1.5 text-xs",
            onPick && "cursor-pointer",
            over === i && "bg-accent/60",
          )}
        >
          <span className="truncate text-right text-muted-foreground" title={m.label}>
            {m.label}
          </span>
          <div className="relative">
            {pile ? (
              <span className="flex h-4 gap-0.5" style={{ width: "100%" }}>
                {m.parts.map((p) =>
                  p.amount ? (
                    <span
                      key={p.value}
                      className="h-full last:rounded-r"
                      style={{ width: `${share(p.amount)}%`, background: colorOf(data, p.value) }}
                    />
                  ) : null,
                )}
              </span>
            ) : (
              <span className="block space-y-0.5">
                {m.parts.map((p) => (
                  <span key={p.value} className="relative block h-4">
                    {p.amount ? (
                      <span
                        className={cn(
                          "absolute inset-y-0",
                          p.amount > 0 ? "rounded-r" : "rounded-l",
                        )}
                        style={{
                          left: `${p.amount > 0 ? zero : zero - share(p.amount)}%`,
                          width: `max(${share(p.amount)}%, 2px)`,
                          background: colorOf(data, p.value),
                        }}
                      />
                    ) : null}
                  </span>
                ))}
              </span>
            )}
            {/* Without parts the number is already written beside the bar. */}
            {divided && over === i && (
              <Tip data={data} mark={m} x={`${middle(m, i)}%`} y={0} above={1000} />
            )}
          </div>
          <span className="min-w-12 text-right tabular-nums">{said(m.amount)}</span>
        </div>
      ))}
    </div>
  );
}

/** Parts of one whole, with their names and shares beside it. */
function Donut({ data, over, onOver, onPick, title }: Drawn) {
  const total = data.marks.reduce((s, m) => s + (m.amount ?? 0), 0);
  const R = 84;
  const round = 2 * Math.PI * R;
  const color = (m: Mark, i: number) =>
    m.value === OTHER ? "var(--muted-foreground)" : `var(--series-${i + 1})`;
  let before = 0;
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 py-2"
      onPointerLeave={() => onOver(null)}
    >
      <svg role="img" aria-label={title} viewBox="-110 -110 220 220" className="size-56 shrink-0">
        {total === 0 && <circle r={R} fill="none" stroke="var(--border)" strokeWidth={28} />}
        {data.marks.map((m, i) => {
          const part = ((m.amount ?? 0) / (total || 1)) * round;
          const start = before;
          before += part;
          // Two pixels of the card between slices, unless there is only one.
          const gap = part >= round ? 0 : Math.min(2, part / 2);
          return part ? (
            <circle
              key={m.value}
              data-mark={i}
              r={R}
              fill="none"
              stroke={color(m, i)}
              strokeWidth={over === i ? 34 : 28}
              strokeDasharray={`${part - gap} ${round - part + gap}`}
              strokeDashoffset={-start}
              transform="rotate(-90)"
              className={cn("transition-[stroke-width]", onPick && "cursor-pointer")}
              onPointerEnter={() => onOver(i)}
              onClick={() => onPick?.(m)}
            />
          ) : null;
        })}
        <text textAnchor="middle" y={4} className="fill-foreground text-2xl font-semibold">
          {SHORT.format(over === null ? total : (data.marks[over]?.amount ?? 0))}
        </text>
        <text textAnchor="middle" y={22} className="fill-muted-foreground text-[11px]">
          {over === null ? "in all" : data.marks[over]?.label.slice(0, 20)}
        </text>
      </svg>
      <ul className="min-w-48 max-w-full space-y-0.5 text-sm">
        {data.marks.map((m, i) => (
          <li
            key={m.value}
            onPointerEnter={() => onOver(i)}
            onClick={() => onPick?.(m)}
            className={cn(
              "flex items-center gap-2 rounded-md px-2 py-1",
              onPick && "cursor-pointer",
              over === i && "bg-accent/60",
            )}
          >
            <Dot color={color(m, i)} />
            <span className="max-w-40 truncate">{m.label}</span>
            <span className="ml-auto pl-4 tabular-nums">{said(m.amount)}</span>
            <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
              {total ? Math.round(((m.amount ?? 0) / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The same numbers as text. */
function Numbers({
  data,
  x,
  measure,
  onPick,
}: {
  data: ChartData;
  x: ColumnDef;
  measure: string;
  onPick: (m: Mark) => void;
}) {
  const divided = data.series.length > 1;
  const cell = "px-3 py-1.5 text-right tabular-nums";
  return (
    <details className="mt-3 text-sm">
      <summary className="w-fit cursor-pointer px-1 text-xs text-muted-foreground hover:text-foreground">
        Show the numbers
      </summary>
      <div
        tabIndex={0}
        role="region"
        aria-label="The numbers of the chart"
        className="mt-2 max-h-80 overflow-auto rounded-md border border-border"
      >
        <table className="w-full">
          <thead className="bg-muted text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-1.5 text-left font-medium">
                {x.label}
              </th>
              {divided &&
                data.series.map((s) => (
                  <th key={s.value} scope="col" className={cn(cell, "font-medium")}>
                    {s.label}
                  </th>
                ))}
              <th scope="col" className={cn(cell, "font-medium")}>
                {measure}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.marks.map((m) => (
              <tr key={m.value} className="border-t border-border">
                <th scope="row" className="px-3 py-1.5 text-left font-normal">
                  <button
                    type="button"
                    onClick={() => onPick(m)}
                    className="underline-offset-2 hover:underline"
                  >
                    {m.label}
                  </button>
                </th>
                {divided &&
                  m.parts.map((p) => (
                    <td key={p.value} className={cell}>
                      {p.amount === null ? "" : said(p.amount)}
                    </td>
                  ))}
                <td className={cell}>{said(m.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

type Behind = { mark: Mark; rows: Row[] | null; more?: boolean; problem?: string };

export function ChartView({
  rows,
  columns,
  titleCol,
  shown,
  def,
  rowId,
  onOpen,
  view,
  x,
  y,
  split,
  waiting,
  read,
  notes,
}: {
  rows: Row[];
  columns: ColumnDef[];
  titleCol?: ColumnDef;
  shown: Set<string>;
  def?: CardDef;
  rowId: (r: Row) => string;
  onOpen?: (r: Row) => void;
  view: Asked;
  x: ColumnDef;
  y?: ColumnDef;
  split?: ColumnDef;
  /** Rows are still on their way: half a chart would be read as the whole. */
  waiting?: string;
  /** Set on a long list, whose rows here hold only what the chart needs. */
  read?: (rules: FilterRule[]) => Promise<{ rows: Row[]; more: boolean } | string>;
  notes: string[];
}) {
  const data = useMemo(() => chartOf(rows, view, x, split), [rows, view, x, split]);
  const [over, setOver] = useState<number | null>(null);
  const [behind, setBehind] = useState<Behind | null>(null);
  const latest = useRef(0);
  // Other rows or another chart: what was opened belonged to the one before.
  const [from, setFrom] = useState(data);
  if (from !== data) {
    setFrom(data);
    setBehind(null);
    setOver(null);
  }
  const pick = async (mark: Mark) => {
    const turn = (latest.current += 1);
    if (!read) return setBehind({ mark, rows: mark.rows });
    const rules = rulesFor(x, mark.value, data.step);
    if (!rules)
      return setBehind({ mark, rows: null, problem: "Filter the list to see these rows." });
    setBehind({ mark, rows: null });
    const answer = await read(rules);
    if (turn !== latest.current) return;
    setBehind(
      typeof answer === "string" ? { mark, rows: null, problem: answer } : { mark, ...answer },
    );
  };
  const measure = measureName(view.how, y);
  const title = `${measure} by ${x.label}${split && split !== x ? `, divided by ${split.label}` : ""}`;
  const kind = view.kind === "donut" && !data.slices ? "bars" : view.kind;
  const drawn: Drawn = {
    data,
    whole: view.how === "count",
    over,
    onOver: setOver,
    onPick: (m) => void pick(m),
    title,
  };
  const words: ReactNode[] = [
    ...notes,
    data.longer && `The dates are far apart, so each step is a ${data.step}.`,
    view.kind === "donut" &&
      !data.slices &&
      "These values are not parts of a whole, so they are shown as bars.",
  ].filter(Boolean);
  if (waiting)
    return (
      <div className="grid h-80 place-items-center rounded-lg border border-border bg-card">
        <p role="status" className="text-sm text-muted-foreground tabular-nums">
          {waiting}
        </p>
      </div>
    );
  return (
    <div>
      <div className="rounded-lg border border-border bg-card p-3 sm:p-4">
        <h3 className="mb-3 text-sm font-medium">{title}</h3>
        {data.series.length > 1 && (
          <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {data.series.map((s) => (
              <li key={s.value} className="flex items-center gap-1.5">
                <Dot color={colorOf(data, s.value)} />
                {s.label}
              </li>
            ))}
          </ul>
        )}
        {kind === "donut" ? (
          <Donut {...drawn} />
        ) : kind === "rows" ? (
          <Sideways {...drawn} />
        ) : (
          <Upright {...drawn} line={kind === "line"} />
        )}
        <Numbers data={data} x={x} measure={measure} onPick={(m) => void pick(m)} />
      </div>
      {words.map((w, i) => (
        <p key={i} className="mt-2 px-1 text-xs text-muted-foreground">
          {w}
        </p>
      ))}
      {behind && (
        <section aria-label={`Rows of ${behind.mark.label}`} className="mt-4 space-y-2">
          <div className="flex items-center gap-2 px-1">
            <h4 className="text-sm font-medium">{behind.mark.label}</h4>
            {behind.rows && (
              <span className="text-sm text-muted-foreground">
                {behind.more ? "The first " : ""}
                {plural(behind.rows.length)}
              </span>
            )}
            <button
              type="button"
              aria-label="Close these rows"
              onClick={() => {
                latest.current += 1;
                setBehind(null);
              }}
              className="ml-auto grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>
          {behind.rows ? (
            <ListView
              key={behind.mark.value}
              rows={behind.rows}
              {...{ columns, titleCol, shown, def, rowId, onOpen }}
            />
          ) : (
            <p role="status" className="px-1 text-sm text-muted-foreground">
              {behind.problem ?? "Loading rows"}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
