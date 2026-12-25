"use client";

/**
 * @name Bar & Line Charts
 * @description Gustflow's own charts, drawn straight from rows: a line over time, bars divided into parts, and bars on their side for a ranking. Point at a mark for its value, click it to list the rows behind it.
 * @tags must-have, versatile, chart, bar, line, stacked, dashboard, analytics, app
 * @height 940
 * @source src/components/gustflow-table/components/ChartView.tsx
 * @source src/components/gustflow-table/chart.ts
 * @source src/components/gustflow-table/dates.ts
 * @source src/components/ui/chart-tip.tsx
 * @note The same charts as the Data Table's Chart layout, on a page of their own. Give it rows and columns, and `view` says how to draw them: `kind` is bars, rows, line or donut, `how` counts rows or takes the sum, average, lowest or highest of `y`, and `split` divides each mark by a second column. Dates go by day, week, month, quarter or year, with empty steps kept. One set is gold; divided ones use `--series-1` to `--series-8`. For parts of one whole, use Status Donut.
 */
import { ChartView } from "@/components/gustflow-table/components/ChartView";
import type { ChartView as Settings, ColumnDef } from "@/components/gustflow-table/types";

type Quote = { id: string; title: string; customer: string; goods: string; date: string; amount: number };

const CUSTOMER: ColumnDef = { key: "customer", label: "Customer", type: "text" };
const DATE: ColumnDef = { key: "date", label: "Quote date", type: "date" };
const AMOUNT: ColumnDef = { key: "amount", label: "Amount (RM)", type: "number" };
const TITLE: ColumnDef = { key: "title", label: "Quote", type: "title" };
const GOODS: ColumnDef = {
  key: "goods",
  label: "Goods",
  type: "select",
  options: [
    { value: "Tools", label: "Tools" },
    { value: "Fasteners", label: "Fasteners" },
    { value: "Safety gear", label: "Safety gear" },
  ],
};
const COLUMNS = [TITLE, CUSTOMER, GOODS, DATE, AMOUNT];
/** What the rows behind a mark say beside their title. */
const SHOWN = new Set(["goods", "date", "amount"]);

const CUSTOMERS = [
  "Bina Jaya", "Harbour Marine", "Kinta Valley", "Seri Murni", "Lim & Sons", "Northern Rail",
  "Teluk Timber", "Orchid Homes", "Bukit Steel", "Pelita Works", "Damai Interiors", "Straits Lifts",
];
/** Quotes per month, January to August. */
const PER_MONTH = [5, 7, 6, 9, 8, 11, 10, 13];

const QUOTES: Quote[] = PER_MONTH.flatMap((many, month) =>
  Array.from({ length: many }, (_, i) => {
    const n = month * 13 + i;
    return {
      id: `q${n}`,
      title: `Quote ${1001 + n}`,
      customer: CUSTOMERS[Math.floor(12 * ((n * 0.618) % 1) ** 1.5)]!,
      goods: ["Tools", "Fasteners", "Tools", "Safety gear", "Fasteners"][(n * 2) % 5]!,
      date: `2026-${String(month + 1).padStart(2, "0")}-${String(1 + ((n * 7) % 28)).padStart(2, "0")}`,
      amount: 900 + ((n * 1373) % 5200),
    };
  }),
);

const view = (settings: Partial<Settings>): Settings => ({
  kind: "bars",
  x: null,
  step: "month",
  how: "count",
  y: null,
  split: null,
  ...settings,
});
// Kept out of the component: a new object on each render would close the rows somebody opened.
const OVER_TIME = view({ kind: "line", x: "date", how: "sum", y: "amount" });
const DIVIDED = view({ kind: "bars", x: "date", split: "goods" });
const SIDEWAYS = view({ kind: "rows", x: "customer", how: "sum", y: "amount" });

export default function TableCharts({ rows = QUOTES }: { rows?: Quote[] }) {
  const shared = {
    rows,
    columns: COLUMNS,
    titleCol: TITLE,
    shown: SHOWN,
    rowId: (r: Record<string, unknown>) => String(r.id),
    notes: [],
  };
  return (
    <div className="min-h-screen bg-background p-4 text-foreground sm:p-8">
      <div className="mx-auto grid max-w-5xl items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 lg:col-span-2">
          <ChartView {...shared} view={OVER_TIME} x={DATE} y={AMOUNT} />
        </div>
        <div className="min-w-0">
          <ChartView {...shared} view={DIVIDED} x={DATE} split={GOODS} />
        </div>
        <div className="min-w-0">
          <ChartView {...shared} view={SIDEWAYS} x={CUSTOMER} y={AMOUNT} />
        </div>
      </div>
    </div>
  );
}
