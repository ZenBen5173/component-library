"use client";

import dynamic from "next/dynamic";
import { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  CalendarCheck2,
  CalendarDays,
  ChartBar,
  ChartColumn,
  ChartLine,
  ChartPie,
  ClipboardList,
  Columns3,
  Rows4,
  Sigma,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { DialogNotLoaded, NotLoaded, orElse } from "@/lib/later";
import { cn } from "@/lib/utils";
import { EmptyState } from "./shims";
import {
  CHART_KINDS,
  FIRST_VIEW,
  LAYOUTS,
  STEPS,
  operatorsFor,
  type ColumnDef,
  type ColumnType,
  type DataTableProps,
  type Layout,
  type ChartView as ChartSettings,
  type SavedView,
  type TableView,
} from "./types";
import { sameColumns, useDataTable, useSteady, useSteadyCallback } from "./useDataTable";
import { useViews, viewLink } from "./useViews";
import { useLooks } from "./useLooks";
import { asType, Currency } from "./looks";
import { ruleFits, targetsOf, whyFixed } from "./convert";
import { previewType, useConversions, withGivenRows } from "./useConversions";
import { fitWidths, fitWidthsInCss, fullOrder, headingWidth, ownView } from "./view";
import { holdsMoments, useInBrowser } from "./columnTypes";
import { DATED, type Row } from "./rows";
import { aroundDays, calendarOf, windowOf } from "./dates";
import { chartAsks, measureName } from "./chart";
import { useToday } from "./components/periods";
import { Toolbar } from "./components/Toolbar";
import type { Picker } from "./components/ViewSettings";
import { ScrollMore } from "@/components/scroll-more";
import { ViewBar } from "./components/ViewBar";
import { LAYOUT_CHOICES, VIEW_NAME_MAX, ViewTabs } from "./components/ViewTabs";
import { ColumnHeaderRow } from "./components/ColumnHeader";
import { FooterCell } from "./components/FooterCell";
import {
  BOX_HEIGHT,
  FROZEN,
  TableBody,
  TICK_WIDTH,
  useColumnWindow,
  widthStyle,
  widthVar,
  type RowActions,
} from "./components/TableBody";
import { readImport } from "./importRows";
import { copyRows, downloadCsv, downloadJson, downloadXlsx, printRows } from "./exportCsv";

// The browser gets a layout when a view uses it. Most lists only ever show the table.
const CalendarView = dynamic(() =>
  orElse(
    import("./components/CalendarView").then((m) => m.CalendarView),
    NotLoaded,
  ),
);
const ChartView = dynamic(() =>
  orElse(
    import("./components/ChartView").then((m) => m.ChartView),
    NotLoaded,
  ),
);
const TimelineView = dynamic(() =>
  orElse(
    import("./components/TimelineView").then((m) => m.TimelineView),
    NotLoaded,
  ),
);
const BoardView = dynamic(() =>
  orElse(
    import("./components/Views").then((m) => m.BoardView),
    NotLoaded,
  ),
);
const GalleryView = dynamic(() =>
  orElse(
    import("./components/Views").then((m) => m.GalleryView),
    NotLoaded,
  ),
);
const ListView = dynamic(() =>
  orElse(
    import("./components/Views").then((m) => m.ListView),
    NotLoaded,
  ),
);
const CatalogueGrid = dynamic(() =>
  orElse(
    import("./components/CatalogueGrid").then((m) => m.CatalogueGrid),
    NotLoaded,
  ),
);
const TypeDialog = dynamic(() =>
  orElse(
    import("./components/TypeDialog").then((m) => m.TypeDialog),
    DialogNotLoaded,
  ),
);

const DEFAULT_WIDTH = 150;
const ACTIONS_WIDTH = 80;
const MIN_WIDTH = 80;
const NO_TICKS: ReadonlySet<string> = new Set();

const canGroup = (c: ColumnDef) =>
  c.groupable ?? ["text", "select", "multi_select", "status", "person"].includes(c.type);

const DEFAULT_CHART: ChartSettings = {
  kind: "bars",
  x: null,
  step: "month",
  how: "count",
  y: null,
  split: null,
};
/** A calendar or timeline draws at most this many rows of a long list by itself; the rest come with a click. */
const MOST_IN_CALENDAR = 900;
/** A chart of a longer list waits for a click: each drawing counts against the person's read limit. */
const CHART_BY_ITSELF = 3000;
/** The most rows a list gives, as MOST_ROWS on the server. */
const MOST_ROWS = 10_000;
/** The layouts that start from today. */
const byDay = (l?: Layout | null) => l === "calendar" || l === "timeline";
const isChecked = (c: ColumnDef) => c.type === "checkbox" || c.type === "boolean";
/** What a chart can stand along, and be divided by. */
const canChart = (c: ColumnDef) => canGroup(c) || DATED.has(c.type) || isChecked(c);
const choices = (columns: ColumnDef[]) => columns.map((c) => ({ value: c.key, label: c.label }));

const widthOf = (col: ColumnDef, chosen: Record<string, number>) =>
  Math.max(
    MIN_WIDTH,
    chosen[col.key] ??
      Math.max(
        col.width ?? (col.type === "actions" ? ACTIONS_WIDTH : DEFAULT_WIDTH),
        headingWidth(col),
      ),
  );

const KIND_LOOK = {
  bars: { label: "Bars", icon: ChartColumn },
  rows: { label: "Bars on their side", icon: ChartBar },
  line: { label: "Line", icon: ChartLine },
  donut: { label: "Donut", icon: ChartPie },
} as const;
const STEP_NAMES = {
  day: "Day",
  week: "Week",
  month: "Month",
  quarter: "Quarter",
  year: "Year",
};

/** Says, read only, what the shared view does, so a hidden filter is never a secret. */
function lockedSummary(
  columns: ColumnDef[],
  sort: { key: string; dir: "asc" | "desc" }[],
  rules: { key: string }[],
  groupBy: (string | null)[],
): string {
  // A column this person does not have is left out: its name may be restricted, and it does nothing here.
  const labels = (keys: string[]) =>
    [...new Set(keys)].flatMap((k) => columns.find((c) => c.key === k)?.label ?? []).join(", ");
  const [sorted, filtered, grouped] = [
    labels(sort.map((s) => s.key)),
    labels(rules.map((r) => r.key)),
    labels(groupBy.flatMap((k) => k ?? [])),
  ];
  const parts = [
    sorted && `sorted by ${sorted}`,
    filtered && `filtered on ${filtered}`,
    grouped && `grouped by ${grouped}`,
  ].filter(Boolean);
  return parts.length ? `Your team's shared view: ${parts.join(", ")}.` : "";
}

export function DataTable({
  allow,
  views: savedViews,
  onViewChange,
  builtInViews,
  columns: givenColumns,
  data: givenData,
  onRowClick: givenRowClick,
  onEdit,
  titleKey,
  viewId,
  rowId: idOf = (row) => String(row.id ?? ""),
  rowClassName: givenRowClassName,
  onColumnsChange,
  canChangeType = true,
  leading,
  beforeTools,
  hideSearch,
  filterButton,
  sortButton,
  onSearchChange,
  below,
  knownTotal,
  noTotals,
  defaultRules,
  loading: given = false,
  emptyState,
  searchable = true,
  frozenFirstColumn = false,
  exportable,
  onImport,
  bulkActions,
  view: pageView,
  groupBy: pageGroup,
  layouts: givenLayouts,
  cards: givenCards,
  catalogue: givenCatalogue,
  source: givenSource,
  looks: givenLooks,
  onLookChange,
  onTypeChange,
  restricted,
  currency,
}: DataTableProps) {
  const steady = useSteady(givenColumns, sameColumns);
  const look = useLooks(steady, givenLooks, titleKey, onLookChange, onTypeChange);
  // --- Views --- (first, as a view from code brings its own rows)
  const tableId = viewId ?? "table";
  const named = useViews(tableId, savedViews, onViewChange, builtInViews);
  const viewKey = named.active?.key ?? FIRST_VIEW;
  const config = named.active?.config;
  const builtIn = builtInViews?.find((v) => v.key === viewKey);
  const {
    columns: seen,
    data,
    source,
  } = useConversions(look.columns, builtIn?.data ?? givenData, givenSource);
  const page = {
    rowId: idOf,
    rowClassName: givenRowClassName,
    onRowClick: givenRowClick,
    cards: givenCards,
    catalogue: givenCatalogue,
  };
  const {
    rowId: givenRowId = idOf,
    rowClassName,
    onRowClick,
    cards,
    catalogue,
  } = seen.some((c) => c.from) ? withGivenRows(page) : page;
  // On a long list only what the server can do is offered. A row under several groups cannot be.
  const columns = useMemo(
    () =>
      source
        ? seen.map((c) => {
            const can = source.keys.includes(c.key);
            const group = can && c.type !== "multi_select" && canGroup(c);
            return can && group === canGroup(c)
              ? c
              : {
                  ...c,
                  sortable: can ? c.sortable : false,
                  filterable: can ? c.filterable : false,
                  groupable: group,
                };
          })
        : seen,
    [seen, source],
  );
  const rowId = useSteadyCallback(givenRowId);
  // Without editView the person sees the shared views as they are, and nothing kept in
  // this browser applies. Without export there is no download, print or copy.
  const locked = allow ? !allow.editView : false;
  const canExport = allow ? allow.export : exportable !== false;

  const firstGroup = (
    columns.find((c) => canGroup(c) && (c.type === "select" || c.type === "status")) ??
    columns.find(canGroup)
  )?.key;
  // On a long list the server must be able to ask about the column.
  const known = columns.filter((c) => !source || source.keys.includes(c.key));
  const dateColumns = known.filter((c) => DATED.has(c.type));
  const chartColumns = known.filter(canChart);
  const numberColumns = known.filter((c) => c.type === "number");
  const fits = (l: Layout) =>
    l === "calendar" || l === "timeline"
      ? dateColumns.length > 0
      : l !== "chart" || chartColumns.length > 0;
  const layouts: Layout[] | undefined = (
    givenLayouts ??
    (catalogue
      ? catalogue.defaultView === "table"
        ? ["table", "gallery"]
        : ["gallery", "table"]
      : savedViews
        ? LAYOUTS.filter((l) => l !== "board" || firstGroup)
        : undefined)
  )?.filter(fits);
  const layoutFrom = (l: Layout | null): Layout =>
    l && layouts?.includes(l) ? l : (layouts?.[0] ?? "table");

  const rulesText = JSON.stringify(defaultRules);
  const own = useMemo(
    () => ownView(columns, { rules: defaultRules }),
    [columns, rulesText], // eslint-disable-line react-hooks/exhaustive-deps -- compared by what the rules say
  );
  const base = useMemo(
    () => (config ? { ...config, order: fullOrder(config.order, columns) } : own),
    [config, own, columns],
  );
  // --- Dates and charts ---
  const [timed, setTimed] = useState(false);
  const today = useToday(timed || named.views.some((v) => byDay(v.config?.layout)));
  /** The day whose week, month or year is shown. It is this person's place, never part of the view. */
  const [place, setPlace] = useState<string | null>(null);
  const day = place ?? today;
  /** The chosen column; the first that fits when nobody chose; none when it is not here (any more). */
  const pick = (from: ColumnDef[], key: string | null | undefined) =>
    key ? from.find((c) => c.key === key) : from[0];
  /** Where a timeline's bars start and end. Nobody chose: the page's own dates, or created to the first other. */
  const timeOf = (v: TableView): { start?: ColumnDef; end?: ColumnDef } => {
    const at = (key: string | null | undefined) => dateColumns.find((c) => c.key === key);
    if (v.dateBy || v.dateEnd) {
      const start = pick(dateColumns, v.dateBy);
      const end = at(v.dateEnd);
      return { start, end: end === start ? undefined : end };
    }
    if (cards?.time) {
      const [start, end] = [at(cards.time.start), at(cards.time.end)];
      if (start ?? end) return start ? { start, end } : { start: end };
    }
    const created = dateColumns.find((c) => c.type === "created_time");
    return created
      ? { start: created, end: dateColumns.find((c) => c.type === "date") }
      : { start: dateColumns[0] };
  };
  /** What a timeline is grouped and colored by until somebody chooses: a status, else a choice. */
  const stageColumn =
    columns.find((c) => canGroup(c) && c.type === "status") ??
    columns.find((c) => canGroup(c) && c.type === "select");
  const chartParts = (v: TableView) => {
    const chart = v.chart ?? DEFAULT_CHART;
    return {
      chart,
      x: chart.x ? pick(chartColumns, chart.x) : (chartColumns.find((c) => c.key === firstGroup) ?? chartColumns[0]), // prettier-ignore
      y: chart.how === "count" ? undefined : numberColumns.find((c) => c.key === chart.y),
      split: chartColumns.find((c) => c.key === chart.split),
    };
  };
  const asks = (v: TableView) => {
    const layout = layoutFrom(v.layout);
    if (layout === "chart") {
      const { chart, x, y, split } = chartParts(v);
      return chartAsks(chart.how, x, y, split);
    }
    if (layout === "timeline") {
      const { start, end } = timeOf(v);
      if (!day || !start) return {};
      const { from, to } = aroundDays(windowOf(day, v.scale ?? "month"));
      const after = { op: "on_or_after" as const, value: from };
      const before = { op: "on_or_before" as const, value: to };
      if (!end)
        return {
          many: true,
          also: [
            { id: "to", key: start.key, ...before },
            { id: "from", key: start.key, ...after },
          ],
        };
      // Either date is enough: a row can have one of them, or an end before its start. The start counts
      // where there is one, so a row that is not drawn is not read either.
      const starts = { group: { id: "before", op: "or" as const } };
      const ends = { group: { id: "after", op: "or" as const } };
      const known = { group: { id: "start", op: "or" as const } };
      return {
        many: true,
        also: [
          { id: "to", key: start.key, ...before, ...starts },
          { id: "end-to", key: end.key, ...before, ...starts },
          { id: "from", key: start.key, ...after, ...ends },
          { id: "end", key: end.key, ...after, ...ends },
          { id: "start-to", key: start.key, ...before, ...known },
          { id: "no-start", key: start.key, op: "is_empty" as const, value: "", ...known },
        ],
      };
    }
    const date = pick(dateColumns, v.dateBy);
    if (layout !== "calendar" || !day || !date) return {};
    const { from, to } = aroundDays(calendarOf(day, v.scale === "week" ? "week" : "month"));
    return {
      many: true,
      also: [
        { id: "from", key: date.key, op: "on_or_after" as const, value: from },
        { id: "to", key: date.key, op: "on_or_before" as const, value: to },
      ],
    };
  };
  const [inTime, setInTime] = useState(0);
  const state = useDataTable({
    columns,
    data,
    base,
    draftId: locked || !viewId ? null : `${viewId}~${viewKey}`,
    scope: viewKey,
    rowId,
    pageGroup,
    source,
    asks,
    groupOf: (v) => (layoutFrom(v.layout) === "timeline" ? (stageColumn?.key ?? null) : null),
  });
  const { view, rows, remote } = state;
  const layout = layoutFrom(view.layout);
  const isTable = layout === "table";
  if (!timed && byDay(layout)) setTimed(true);

  const canChangeViews = !locked && !!savedViews && !!onViewChange;
  const saveForEveryone = async () => {
    const { active } = named;
    if (!active) return;
    if (await named.change({ do: "save", ...active, config: view })) state.reset();
  };
  const tabs =
    named.active && (canChangeViews || named.views.length > 1) ? (
      <ViewTabs
        views={named.views}
        active={named.active}
        layoutOf={(v: SavedView) =>
          v.key === viewKey ? layout : layoutFrom(v.config?.layout ?? null)
        }
        layouts={layouts ?? ["table"]}
        onShow={named.show}
        linkTo={(key) => viewLink(tableId, key)}
        busy={named.busy}
        edit={
          canChangeViews
            ? {
                change: named.change,
                add: (name, l) =>
                  named.change({ do: "add", name, config: { ...ownView(columns), layout: l } }),
                duplicate: () =>
                  named.change({
                    do: "add",
                    name: `${named.active!.name.slice(0, VIEW_NAME_MAX - 5)} copy`,
                    config: view,
                  }),
              }
            : undefined
        }
      />
    ) : null;

  // --- Board, gallery and list ---
  const titleColumn =
    columns.find((c) => c.key === titleKey) ??
    columns.find((c) => c.type === "title") ??
    columns[0];
  const cardable = columns.filter((c) => c.type !== "actions" && c.key !== titleColumn?.key);
  const cardKeys =
    view.card ??
    cards?.fields ??
    cardable
      .filter((c) => !c.hidden)
      .slice(0, 3)
      .map((c) => c.key);
  const cardShown = new Set(cardKeys);
  const boardKey = columns.some((c) => c.key === view.board && canGroup(c))
    ? view.board
    : firstGroup;
  const boardColumn = columns.find((c) => c.key === boardKey);
  const time = timeOf(view);
  const dateColumn = layout === "timeline" ? time.start : pick(dateColumns, view.dateBy);
  const endColumn = time.end;
  const { chart, x: chartX, y: chartY, split: chartSplit } = chartParts(view);
  const setChart = (part: Partial<ChartSettings>) => state.set({ chart: { ...chart, ...part } });
  const groupable = columns.filter(canGroup);
  const subGroupPicker = (outer: string | null | undefined) =>
    outer
      ? [
          {
            key: "sub",
            name: "Sub-group",
            icon: Rows4,
            value: view.subGroup === outer ? null : view.subGroup,
            options: choices(groupable.filter((c) => c.key !== outer)),
            onChange: state.setSubGroup,
            none: "None",
          },
        ]
      : [];
  const pickers: Picker[] =
    layout === "calendar"
      ? [
          {
            key: "date",
            name: "Date",
            icon: CalendarDays,
            value: dateColumn?.key ?? null,
            options: choices(dateColumns),
            onChange: (dateBy) => state.set({ dateBy }),
          },
        ]
      : layout === "timeline"
        ? [
            {
              key: "date",
              name: "Start",
              icon: CalendarDays,
              value: dateColumn?.key ?? null,
              options: choices(dateColumns),
              onChange: (dateBy) =>
                state.set({ dateBy, dateEnd: endColumn?.key === dateBy ? null : (endColumn?.key ?? null) }), // prettier-ignore
            },
            {
              key: "end",
              name: "End",
              icon: CalendarCheck2,
              value: endColumn?.key ?? null,
              options: choices(dateColumns.filter((c) => c !== dateColumn)),
              // The start is kept with it, so "One day" stays what somebody chose.
              onChange: (dateEnd) => state.set({ dateBy: dateColumn?.key ?? null, dateEnd }),
              none: "One day",
            },
            ...(pageGroup === undefined ? subGroupPicker(state.groupBy) : []),
          ]
        : layout === "chart"
          ? [
              {
                key: "kind",
                name: "Chart",
                icon: KIND_LOOK[chart.kind].icon,
                value: chart.kind,
                options: CHART_KINDS.map((k) => ({
                  value: k,
                  ...KIND_LOOK[k],
                })),
                onChange: (kind) => setChart({ kind: kind as ChartSettings["kind"] }),
              },
              {
                key: "x",
                name: "Across",
                icon: Columns3,
                value: chartX?.key ?? null,
                options: choices(chartColumns),
                onChange: (x) =>
                  setChart({
                    x,
                    split: chart.split === x ? null : chart.split,
                  }),
              },
              ...(chartX && DATED.has(chartX.type)
                ? [
                    {
                      key: "step",
                      name: "Each step",
                      icon: CalendarDays,
                      value: chart.step,
                      options: STEPS.map((s) => ({
                        value: s,
                        label: STEP_NAMES[s],
                      })),
                      onChange: (step: string | null) =>
                        setChart({ step: step as ChartSettings["step"] }),
                    },
                  ]
                : []),
              {
                key: "y",
                name: "Shows",
                icon: Sigma,
                value: chartY ? `${chart.how} ${chartY.key}` : "count",
                options: [
                  { value: "count", label: measureName("count", undefined) },
                  ...numberColumns.flatMap((c) =>
                    (["sum", "avg", "min", "max"] as const).map((how) => ({
                      value: `${how} ${c.key}`,
                      label: measureName(how, c),
                    })),
                  ),
                ],
                onChange: (v) => {
                  // The way first, then the key, which may hold a space of its own.
                  const at = v!.indexOf(" ");
                  if (at < 0) return setChart({ how: "count", y: null });
                  setChart({
                    how: v!.slice(0, at) as ChartSettings["how"],
                    y: v!.slice(at + 1),
                  });
                },
              },
              ...(chart.kind === "donut"
                ? []
                : [
                    {
                      key: "split",
                      name: "Divided by",
                      icon: Rows4,
                      value: chartSplit && chartSplit !== chartX ? chartSplit.key : null,
                      // A row that is in two parts at once would make the bar too high.
                      options: choices(
                        chartColumns.filter(
                          (c) => c !== chartX && !DATED.has(c.type) && c.type !== "multi_select",
                        ),
                      ),
                      onChange: (split: string | null) => setChart({ split }),
                      none: "Nothing",
                    },
                  ]),
            ]
          : layout === "board"
            ? subGroupPicker(boardKey)
            : isTable && pageGroup === undefined
              ? subGroupPicker(state.groupBy)
              : [];
  const viewParts = layouts
    ? {
        layout:
          layouts.length > 1
            ? {
                value: layout,
                options: layouts.map((l) => ({ value: l, ...LAYOUT_CHOICES[l] })),
                onChange: (v: string) => state.set({ layout: v as Layout }),
              }
            : undefined,
        group:
          layout === "board"
            ? {
                value: boardKey ?? null,
                options: columns.filter(canGroup).map((c) => ({ value: c.key, label: c.label })),
                onChange: (v: string | null) => v && state.set({ board: v }),
                hideEmpty: view.hideEmpty,
                onHideEmpty: (hideEmpty: boolean) => state.set({ hideEmpty }),
                always: true,
              }
            : layout === "timeline" && pageGroup === undefined
              ? {
                  value: state.groupBy,
                  options: choices(groupable),
                  onChange: state.setGroupBy,
                  always: !!stageColumn,
                }
              : undefined,
        pickers,
        card: ["board", "gallery", "list", "calendar", "chart"].includes(layout)
          ? {
              items: cardable.map((c) => ({
                key: c.key,
                label: c.label,
                on: cardShown.has(c.key),
              })),
              onToggle: (k: string) =>
                state.set({
                  card: cardShown.has(k) ? cardKeys.filter((x) => x !== k) : [...cardKeys, k],
                }),
            }
          : undefined,
      }
    : { ...pageView, pickers };

  /** The view names a column that this person does not have, or that is no longer a date or number. */
  const missing =
    layout === "chart"
      ? !chartX || (chart.how !== "count" && !chartY)
      : (layout === "calendar" || layout === "timeline") && !dateColumn;

  /** The view whose chart this person asked to draw, however long the list is. */
  const [chartAsked, setChartAsked] = useState<string | null>(null);
  const chartHeld =
    layout === "chart" &&
    !!remote?.more &&
    !remote.waiting &&
    // A list that could not be counted may be a very long one.
    !remote.counting &&
    (remote.total ?? Infinity) > CHART_BY_ITSELF &&
    chartAsked !== viewKey;
  // A chart needs every row, and a calendar or timeline all of its time: they do not wait for someone to scroll.
  const wants =
    !!remote &&
    remote.more &&
    !remote.waiting &&
    !remote.problem &&
    !missing &&
    !chartHeld &&
    ((layout === "chart" && !remote.counting) ||
      ((layout === "calendar" || layout === "timeline") && rows.length < MOST_IN_CALENDAR));
  const loadMore = useSteadyCallback(() => remote?.loadMore());
  useEffect(() => {
    if (wants) loadMore();
  }, [wants, rows, loadMore]);

  /**
   * Which panel the toolbar just asked for. The panels hang on the chips in the bar below, which
   * may not exist yet, so the request waits one render and is then used up.
   */
  const [openPanel, setOpenPanel] = useState<{
    panel: "sort" | "filter";
    n: number;
    toggle?: boolean;
  } | null>(null);
  const askSeq = useRef(0);
  const askFor = (panel: "sort" | "filter", toggle = false) =>
    setOpenPanel({ panel, n: (askSeq.current += 1), toggle });
  useEffect(() => {
    if (openPanel) setOpenPanel(null);
  }, [openPanel]);

  /** Start a filter on one column, from its own menu. */
  const filterColumn = (key: string) => {
    const column = columns.find((c) => c.key === key);
    if (!column) return;
    const id = `r${Date.now().toString(36)}${view.rules.length}`;
    state.set({
      rules: [...view.rules, { id, key, op: operatorsFor(column.type)[0]!.value, value: "" }],
    });
    askFor("filter");
  };

  // --- Changes to the columns themselves, offered only when the page has somewhere to keep them ---
  const editColumn =
    onColumnsChange && !locked
      ? (key: string, part: (col: ColumnDef) => Partial<ColumnDef>) =>
          onColumnsChange(columns.map((c) => (c.key === key ? { ...c, ...part(c) } : c)))
      : undefined;

  // --- Another type for a column, for everyone (ADR 0071) ---
  const [newType, setNewType] = useState<ColumnDef | null>(null);
  const giveType = look.changeType;
  const givenType = giveType
    ? (c: ColumnDef) => ({
        to: targetsOf(c),
        fixed:
          whyFixed(c, c.key === titleColumn?.key, !!restricted?.includes(c.key)) ??
          (source && !source.keys.includes(c.key)
            ? "This list is long and this column is worked out on the screen, so its type is fixed."
            : null),
        onPick: (key: string, type: ColumnType | null) =>
          type ? setNewType(asType(c.from ?? c, type)) : void giveType(key, null),
      })
    : undefined;
  /** Views with a filter or total that the new type has no answer to. */
  const viewsHurt = (c: ColumnDef) =>
    named.views
      .filter(
        ({ config: v }) =>
          v?.rules.some((r) => r.key === c.key && !ruleFits(r, c)) ||
          (c.type !== "number" &&
            ((v?.totals[c.key] && v.totals[c.key] !== "count") || v?.chart?.y === c.key)) ||
          (c.type !== "date" && (v?.dateBy === c.key || v?.dateEnd === c.key)),
      )
      .map((v) => v.name);

  // --- Widths ---
  const gridRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const shownColumns = state.shownColumns;
  const ticking = bulkActions ? TICK_WIDTH : 0;
  // Columns that grow take the room left over, or give up a little when that saves scrolling. The
  // last cell of a row takes what still remains (`last:grow`), so a row always reaches the edge.
  const [boxWidth, setBoxWidth] = useState(0);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, [isTable]);
  const { widths, widthVars } = useMemo(() => {
    const fixed = shownColumns.map((c) => widthOf(c, view.widths));
    const least = shownColumns.map((c, i) =>
      c.grow && view.widths[c.key] == null ? Math.max(headingWidth(c), fixed[i]! * 0.75) : null,
    );
    const fit = fitWidths(fixed, least, boxWidth, ticking);
    const drawn = boxWidth
      ? { widths: fit.widths.map((w) => `${w}px`), total: `${fit.total}px` }
      : fitWidthsInCss(fixed, least, ticking);
    return {
      widths: fit.widths,
      widthVars: {
        ...Object.fromEntries(drawn.widths.map((w, i) => [widthVar(i), w])),
        "--wt": drawn.total,
        // What the first widths are worked out from.
        containerType: boxWidth ? undefined : "inline-size",
      } as CSSProperties,
    };
  }, [shownColumns, view.widths, boxWidth, ticking]);
  /**
   * While the edge is dragged only that column's own cells are touched, straight in the page: about
   * twenty of them. The view changes once, when it is let go.
   */
  const resize = useSteadyCallback((index: number, width: number, done: boolean) => {
    const grid = gridRef.current;
    if (!grid) return;
    const next = Math.max(MIN_WIDTH, width);
    const cells = grid.querySelectorAll<HTMLElement>(`[data-col="${index}"]`);
    for (const cell of cells) cell.style.width = done ? `var(${widthVar(index)})` : `${next}px`;
    if (done) state.setColumnWidth(shownColumns[index]!.key, next);
  });
  const wrapped = useMemo(() => new Set(view.wrap), [view.wrap]);
  const windowed = useColumnWindow(scrollRef, widths, wrapped.size > 0 || !isTable);
  const frozen = frozenFirstColumn && shownColumns[0]?.type !== "actions";

  // --- What a row can do: the same functions for the life of the table ---
  const open = useSteadyCallback((row: Row) => onRowClick?.(row));
  const edit = useSteadyCallback((id: string, key: string, value: unknown) => {
    void onEdit?.(id, key, value);
  });
  const canOpen = typeof onRowClick === "function";
  const canEdit = !!onEdit;
  const canTick = !!bulkActions;
  const actions = useMemo<RowActions>(
    () => ({
      open: canOpen ? open : undefined,
      edit: canEdit ? edit : undefined,
      tick: canTick ? state.toggleTicked : undefined,
    }),
    [canOpen, canEdit, canTick, open, edit, state.toggleTicked],
  );

  const { tickedRows } = state;
  const allTicked: boolean | "indeterminate" =
    tickedRows.length === 0 ? false : tickedRows.length === rows.length ? true : "indeterminate";

  // On a long list these hold only some columns or days: a file would miss the rest.
  const canDownload = canExport && !(remote && ["chart", "calendar", "timeline"].includes(layout));
  const exportName =
    typeof exportable === "string"
      ? exportable
      : (viewId ?? "export").replace(/^sh-/, "").split(":")[0]!;
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const exportRows = async (format: "xlsx" | "csv" | "pdf" | "copy" | "json") => {
    // A file keeps the names from the code, so a new heading never breaks what reads it.
    const cols = shownColumns
      .filter((c) => c.type !== "actions")
      .map((c) => (c.ownLabel ? { ...c, label: c.ownLabel } : c));
    let list = tickedRows.length ? tickedRows : rows;
    setExportNote(null);
    if (remote && !tickedRows.length) {
      // A download holds the whole list, not only what was scrolled to.
      setExporting(true);
      const all = await remote.loadAll();
      setExporting(false);
      if (typeof all === "string") return setExportNote(all);
      list = all.rows;
      const { sent, total } = all;
      // Without the total, a list that ends at the limit may have been cut there.
      if (total === null ? sent >= MOST_ROWS : sent < total)
        setExportNote(
          `Only the first ${sent.toLocaleString("en")} ${total === null ? "" : `of ${total.toLocaleString("en")} `}rows were taken. Filter the list to get the rest.`,
        );
    }
    const blank = cols.reduce((sum, c) => sum + (c.unfit ? list.filter(c.unfit).length : 0), 0);
    if (blank)
      setExportNote((note) =>
        [
          note,
          `${blank.toLocaleString("en")} ${blank === 1 ? "value does" : "values do"} not fit the type of the column, so ${blank === 1 ? "it is" : "they are"} blank in the file.`,
        ]
          .filter(Boolean)
          .join(" "),
      );
    if (format === "xlsx") return downloadXlsx(list, cols, exportName);
    if (format === "json") return downloadJson(list, cols, exportName);
    if (format === "pdf") return printRows(list, cols, exportName);
    if (format === "copy") return copyRows(list, cols);
    return downloadCsv(list, cols, exportName);
  };

  const deleteTicked = async () => {
    const ids = tickedRows.map(rowId);
    if (!ids.length) return;
    // window.confirm blocks the tab and looks like nothing else in the app; it is only the fallback.
    const ask =
      bulkActions!.confirmDelete ??
      ((count: number) =>
        window.confirm(
          `Delete ${count} selected row${count === 1 ? "" : "s"}? This can't be undone.`,
        ));
    if (!(await ask(ids.length))) return;
    await bulkActions!.onDelete!(ids);
    state.clearTicks();
  };

  const nothing = emptyState || (
    <EmptyState
      icon={<ClipboardList />}
      title="No data"
      description={
        state.search || view.rules.length
          ? "No items match your search or filters."
          : "There are no items to display."
      }
    />
  );
  // Only the browser knows on which day a moment was for this person, so what depends on it waits.
  const momentKeys = columns.filter(holdsMoments).map((c) => c.key);
  const needsDay =
    (!source && view.rules.some((r) => momentKeys.includes(r.key))) ||
    (layout === "chart" && !!chartX && momentKeys.includes(chartX.key)) ||
    (!!state.groupBy && momentKeys.includes(state.groupBy));
  const early = !useInBrowser(needsDay) && needsDay;
  const loading = given || early;
  const cardProps = {
    rows,
    columns,
    titleCol: titleColumn,
    shown: cardShown,
    def: cards,
    rowId,
    onOpen: actions.open,
  };
  // The row is there for any table with numbers, so there is somewhere to choose a total.
  const hasFooter =
    !noTotals && shownColumns.some((c) => c.type === "number" || state.totals[c.key] != null);
  const inAll = remote ? (remote.total ?? rows.length) : Math.max(data.length, knownTotal ?? 0);
  /** There are more rows than the ones here, and nobody knows yet how many. */
  const uncounted = !!remote?.more && remote.total === null;
  /** A chart of a very long list adds up only the rows it could read, and says so. */
  const chartLeavesOut =
    !remote || remote.more || remote.waiting
      ? null
      : rows.length < inAll
        ? `Only the first ${rows.length.toLocaleString("en")} of ${inAll.toLocaleString("en")} rows are counted here. Search or filter for the others.`
        : remote.total === null && rows.length >= MOST_ROWS
          ? `Only the first ${rows.length.toLocaleString("en")} rows are counted here. Search or filter for the others.`
          : null;
  const summed =
    hasFooter && shownColumns.some((c) => view.totals[c.key] && view.totals[c.key] !== "count");
  const groupLabels = [state.groupColumn, state.subColumn].flatMap((c) => c?.label ?? []);
  const chartWaits = layout === "chart" && !!remote && (remote.waiting || remote.more);
  // Another question's rows start at the top.
  const shownKey = remote?.shownKey;
  const lastShown = useRef(shownKey);
  useEffect(() => {
    if (lastShown.current === shownKey) return;
    lastShown.current = shownKey;
    if (shownKey !== undefined) scrollRef.current?.scrollTo({ top: 0 });
  }, [shownKey]);

  return (
    <Currency value={currency}>
      <div aria-busy={remote ? remote.waiting || exporting : undefined}>
        {searchable && (
          <Toolbar
            leading={
              tabs || leading ? (
                <>
                  {tabs}
                  {leading}
                </>
              ) : undefined
            }
            beforeTools={beforeTools}
            hideSearch={hideSearch}
            search={state.search}
            setSearch={(q) => {
              state.setSearch(q);
              onSearchChange?.(q);
            }}
            searchOpen={state.searchOpen}
            toggleSearchOpen={state.toggleSearchOpen}
            allColumns={locked ? undefined : columns}
            hiddenColumns={locked ? undefined : new Set(view.hidden)}
            toggleColumn={locked ? undefined : state.toggleColumn}
            columnOrder={view.order}
            hasSort={sortButton ? sortButton.active : view.sort.length > 0}
            hasFilters={filterButton ? filterButton.active : view.rules.length > 0}
            // the icons open (and close) an empty panel; nothing is sorted or filtered until the person adds it
            // A chart has an order of its own.
            onOpenSort={
              locked || layout === "chart"
                ? undefined
                : (sortButton?.onClick ?? (() => askFor("sort", true)))
            }
            onOpenFilter={
              locked ? undefined : (filterButton?.onClick ?? (() => askFor("filter", true)))
            }
            onExportCsv={exportable && canDownload ? () => exportRows("csv") : undefined}
            onExport={canDownload ? exportRows : undefined}
            onImport={
              onImport
                ? async (src) => {
                    const { rows } = await readImport(src, columns);
                    await onImport(rows);
                    return rows.length;
                  }
                : undefined
            }
            hasColumns={isTable || !layouts}
            view={locked ? undefined : viewParts}
            groupBy={state.groupBy}
            setGroupBy={locked || pageGroup !== undefined ? undefined : state.setGroupBy}
            selectedCount={tickedRows.length}
            onClearSelection={bulkActions ? state.clearTicks : undefined}
            onBulkDelete={bulkActions?.onDelete ? deleteTicked : undefined}
          />
        )}

        {below}

        {locked && (
          <p className="mb-2 text-xs text-muted-foreground empty:hidden">
            {lockedSummary(columns, view.sort, view.rules, [
              layout === "timeline" && pageGroup === undefined ? view.groupBy : state.groupBy,
              state.subColumn?.key ?? null,
            ])}
          </p>
        )}
        {!locked && (
          <ViewBar
            columns={columns}
            sort={view.sort}
            setSort={(sort) => state.set({ sort })}
            rules={view.rules}
            setRules={(rules) => state.set({ rules })}
            conjunction={view.conjunction}
            setConjunction={(conjunction) => state.set({ conjunction })}
            groupByColumn={
              isTable || (layout === "timeline" && view.groupBy) ? state.groupColumn : null
            }
            subGroupColumn={state.subColumn}
            clearGroupBy={pageGroup === undefined ? () => state.setGroupBy(null) : undefined}
            openPanel={openPanel}
            onReset={state.changed ? state.reset : undefined}
            onSave={state.changed && canChangeViews && !builtIn ? saveForEveryone : undefined}
            saving={named.busy}
          />
        )}
        {view.rules.some((r) => !columns.some((c) => c.key === r.key)) && (
          <p role="status" className="mb-2 text-xs text-muted-foreground">
            This view also filters on a column you do not have here, so it can show more rows than
            its name says.
          </p>
        )}
        {state.unasked.length > 0 && (
          <p role="status" className="mb-2 text-xs text-muted-foreground">
            This view also filters on{" "}
            {[
              ...new Set(state.unasked.map((r) => columns.find((c) => c.key === r.key)!.label)),
            ].join(", ")}{" "}
            in a way that its type does not allow, so that part is left out.
          </p>
        )}
        {newType && (
          <TypeDialog
            column={newType}
            views={viewsHurt(newType)}
            preview={() => previewType(newType, givenData, source)}
            onClose={() => setNewType(null)}
            onConfirm={() => {
              void giveType!(newType.key, newType.type);
              setNewType(null);
            }}
          />
        )}
        {(named.problem ?? look.problem) && (
          <p role="alert" className="mb-2 text-sm text-red-600 dark:text-red-400">
            {named.problem ?? look.problem}
          </p>
        )}

        {(remote?.problem || exportNote) && (
          <p role="alert" className="mb-2 text-sm text-red-600 dark:text-red-400">
            {remote?.problem ?? exportNote}
            {remote?.problem && (
              <button type="button" onClick={remote.retry} className="ml-2 underline">
                Try again
              </button>
            )}
          </p>
        )}

        {/* Board, gallery and list draw the same rows, after search, filter and sort. */}
        {!isTable &&
          (missing ? (
            <p role="status" className="rounded-lg border border-border bg-card p-6 text-sm">
              This view uses a column that you do not have here
              {locked ? "." : ". Choose another one in View settings."}
            </p>
          ) : early || (byDay(layout) && !(day && today)) ? (
            <Skeleton className="h-96 w-full rounded-lg" />
          ) : chartHeld ? (
            <div className="flex flex-col items-start gap-3 rounded-lg border border-border bg-card p-6 text-sm">
              <p>
                {`This list has ${uncounted ? "many" : inAll.toLocaleString("en")} rows, and a chart has to read ${uncounted ? `up to ${MOST_ROWS.toLocaleString("en")}` : inAll > MOST_ROWS ? `the first ${MOST_ROWS.toLocaleString("en")}` : "all"} of them.`}
              </p>
              <button
                type="button"
                onClick={() => setChartAsked(viewKey)}
                className="h-9 rounded-md border border-border px-3 font-medium hover:bg-accent"
              >
                Draw the chart
              </button>
            </div>
          ) : layout === "chart" && chartX && (rows.length > 0 || chartWaits) ? (
            <ChartView
              {...cardProps}
              view={chart}
              x={chartX}
              y={chartY}
              split={chart.kind === "donut" ? undefined : chartSplit}
              waiting={
                chartWaits
                  ? uncounted
                    ? "Reading the rows"
                    : `Reading ${rows.length.toLocaleString("en")} of ${inAll.toLocaleString("en")} rows`
                  : undefined
              }
              read={remote?.readAlso}
              notes={[
                ...(chartX.type === "multi_select"
                  ? [`A row with more than one choice in ${chartX.label} counts in each.`]
                  : []),
                ...(chartLeavesOut ? [chartLeavesOut] : []),
              ]}
            />
          ) : layout === "calendar" && dateColumn ? (
            <CalendarView
              {...cardProps}
              dateCol={dateColumn}
              day={day!}
              today={today!}
              scale={view.scale ?? "month"}
              onMove={setPlace}
              onScale={(scale) => state.set({ scale })}
              onShown={setInTime}
              note={remote ? "Rows without a date are not on the calendar." : undefined}
            />
          ) : layout === "timeline" && dateColumn && (rows.length > 0 || source) ? (
            <TimelineView
              key={viewKey}
              rows={rows}
              columns={state.shownColumns}
              titleCol={titleColumn}
              startCol={dateColumn}
              endCol={endColumn}
              groupCol={state.groupColumn}
              subCol={state.subColumn}
              colorCol={stageColumn}
              collapsed={state.collapsed}
              onToggleGroup={state.toggleGroup}
              def={cards}
              rowId={rowId}
              onOpen={actions.open}
              day={day!}
              today={today!}
              scale={view.scale ?? (source ? "month" : null)}
              onMove={setPlace}
              onScale={(scale) => state.set({ scale })}
              onShown={setInTime}
              more={remote?.more}
              onEnd={remote && !remote.waiting && !remote.problem ? remote.loadMore : undefined}
              waiting={remote?.waiting}
              failed={!!remote?.problem}
            />
          ) : rows.length === 0 ? (
            nothing
          ) : layout === "board" && boardColumn ? (
            <BoardView
              {...cardProps}
              groupCol={boardColumn}
              subCol={groupable.find((c) => c.key === view.subGroup && c !== boardColumn)}
              collapsed={state.collapsed}
              onToggleGroup={state.toggleGroup}
              hideEmpty={view.hideEmpty}
            />
          ) : layout === "list" ? (
            <ListView {...cardProps} />
          ) : catalogue ? (
            <CatalogueGrid
              // a new filter replays the entrance rather than leaving old cards in place
              key={rows.length}
              rows={rows}
              columns={columns}
              def={catalogue}
              titleKey={titleKey}
              rowId={rowId}
              rowClassName={rowClassName}
              onRowClick={actions.open}
              selectedIds={bulkActions ? state.ticked : undefined}
              onToggle={actions.tick}
            />
          ) : (
            <GalleryView {...cardProps} />
          ))}

        {isTable && (
          <div ref={gridRef} style={widthVars} className="group/more relative">
            <div
              ref={scrollRef}
              onScroll={() => {
                // The totals sit below the rows, so their sideways place follows the rows'.
                if (footerRef.current) footerRef.current.scrollLeft = scrollRef.current!.scrollLeft;
              }}
              className={cn(
                "w-full min-w-0 overflow-auto overscroll-x-contain border border-[var(--border)] text-sm",
                hasFooter ? "rounded-t-lg border-b-0" : "rounded-lg",
              )}
              style={{ maxHeight: BOX_HEIGHT }}
            >
              <div
                role="table"
                aria-label={named.active?.name ?? "Rows"}
                aria-rowcount={uncounted ? -1 : (remote ? inAll : rows.length) + 1}
                aria-colcount={shownColumns.length}
                style={{ minWidth: "var(--wt)" }}
              >
                {/* Each part starts by itself, so a phone can answer a tap in between. None of them waits. */}
                <Suspense>
                  <ColumnHeaderRow
                    selectionHeader={
                      bulkActions ? (
                        <div
                          role="columnheader"
                          className="flex shrink-0 items-center justify-center border-r border-[var(--border)] px-2"
                          style={{ width: TICK_WIDTH }}
                        >
                          <Checkbox
                            aria-label="Select all"
                            checked={allTicked}
                            onCheckedChange={allTicked === true ? state.clearTicks : state.tickAll}
                            animateIn={false}
                          />
                        </div>
                      ) : undefined
                    }
                    columns={shownColumns}
                    widths={widths}
                    sort={view.sort}
                    toggleSort={state.toggleSort}
                    rules={view.rules}
                    onFilterColumn={filterColumn}
                    toggleColumn={state.toggleColumn}
                    wrapped={wrapped}
                    toggleWrap={state.toggleWrap}
                    onResize={resize}
                    setColumnOrder={(order) => state.set({ order })}
                    columnOrder={view.order}
                    frozen={frozen}
                    locked={locked}
                    bodyRef={scrollRef}
                    groupBy={state.groupBy}
                    setGroupBy={state.setGroupBy}
                    looks={look.looks}
                    titleKey={titleKey}
                    onLook={look.change}
                    givenType={givenType}
                    onRename={editColumn && ((key, label) => editColumn(key, () => ({ label })))}
                    onChangeType={
                      editColumn && canChangeType
                        ? (key, type: ColumnType) =>
                            // A total over what is now text means nothing.
                            editColumn(key, (c) => ({
                              type,
                              aggregate: type === "number" ? c.aggregate : undefined,
                            }))
                        : undefined
                    }
                    onSetIcon={editColumn && ((key, icon) => editColumn(key, () => ({ icon })))}
                    onSetIdPrefix={
                      editColumn && ((key, idPrefix) => editColumn(key, () => ({ idPrefix })))
                    }
                  />
                </Suspense>
                {loading ? (
                  Array.from({ length: 5 }, (_, i) => (
                    <div key={i} role="row" className="flex border-t border-[var(--border)]">
                      {bulkActions && <div role="cell" style={{ width: TICK_WIDTH }} />}
                      {shownColumns.map((col, index) => (
                        <div
                          key={col.key}
                          role="cell"
                          className="shrink-0 border-r border-[var(--border)] px-3 py-3 last:grow last:border-r-0"
                          style={widthStyle(index)}
                        >
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                      ))}
                    </div>
                  ))
                ) : rows.length > 0 ? (
                  <Suspense>
                    <TableBody
                      // A view opens at its top, not where the last one was scrolled to.
                      key={viewKey}
                      scroller={scrollRef}
                      rows={rows}
                      groups={state.groupColumn ? state.groups : null}
                      groupLabels={groupLabels}
                      collapsed={state.collapsed}
                      onToggleGroup={state.toggleGroup}
                      rowId={rowId}
                      rowClassName={rowClassName}
                      columns={shownColumns}
                      shown={windowed}
                      ticked={canTick ? state.ticked : NO_TICKS}
                      wrapped={wrapped}
                      titleKey={titleKey}
                      frozen={frozen}
                      actions={actions}
                      more={remote?.more}
                      onEnd={
                        remote && !remote.waiting && !remote.problem ? remote.loadMore : undefined
                      }
                    />
                  </Suspense>
                ) : null}
              </div>
              {!loading && rows.length === 0 && <div className="sticky left-0">{nothing}</div>}
            </div>

            {/* Totals, below the scroller: inside it, rows would slide underneath and be cut in half. */}
            {hasFooter && (
              <div
                ref={footerRef}
                className="w-full overflow-x-hidden rounded-b-lg border border-[var(--border)] text-sm"
              >
                <div
                  className="group/footer flex bg-[var(--card)] text-xs font-medium"
                  style={{ minWidth: "var(--wt)" }}
                >
                  {bulkActions && <div className="shrink-0" style={{ width: TICK_WIDTH }} />}
                  {shownColumns.map((col, index) => (
                    <div
                      key={col.key}
                      data-col={index}
                      className="shrink-0 border-r border-[var(--border)] px-3 py-2 text-[var(--foreground)] last:grow last:border-r-0"
                      style={{
                        ...widthStyle(index),
                        ...(frozen && index === 0 ? { ...FROZEN, background: "var(--card)" } : {}),
                      }}
                    >
                      <FooterCell
                        column={col}
                        aggregate={view.totals[col.key] ?? undefined}
                        value={state.totals[col.key] ?? null}
                        onChange={(how) => state.setTotal(col.key, how)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
            <ScrollMore
              targetRef={scrollRef}
              className="rounded-lg from-background"
              start={frozen ? widthStyle(0).width : 0}
            />
          </div>
        )}

        {!loading && rows.length > 0 && !chartWaits && (
          <p className="px-1 py-2 text-xs tabular-nums text-[var(--muted-foreground)]">
            {rows.length < inAll && `${rows.length.toLocaleString("en")} of `}
            {inAll.toLocaleString("en")}
            {uncounted && "+"} {inAll === 1 ? "row" : "rows"}
            {/* A list read page by page is asked only for the time on screen. */}
            {!remote &&
              (layout === "timeline" || layout === "calendar") &&
              inTime < rows.length &&
              `, ${inTime.toLocaleString("en")} in this time`}
            {remote?.more && (
              <button
                type="button"
                onClick={remote.loadMore}
                className="ml-2 underline underline-offset-2 transition-colors hover:text-foreground"
              >
                Load more
              </button>
            )}
            {remote &&
              !remote.more &&
              rows.length < inAll &&
              !(layout === "chart" && chartLeavesOut) &&
              ". Search or filter to find the rest."}
            {remote &&
              summed &&
              (uncounted || rows.length < inAll) &&
              " Totals cover the rows loaded so far."}
          </p>
        )}
        {remote && (
          <p role="status" className="sr-only">
            {remote.waiting
              ? "Loading rows"
              : exporting
                ? "Loading every row for the file"
                : `${uncounted ? "More than " : ""}${inAll.toLocaleString("en")} rows found`}
          </p>
        )}
      </div>
    </Currency>
  );
}
