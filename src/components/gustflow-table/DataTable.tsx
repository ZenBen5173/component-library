"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ClipboardList } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { EmptyState } from "./shims";
import {
  FIRST_VIEW,
  operatorsFor,
  type ColumnDef,
  type ColumnType,
  type DataTableProps,
  type Layout,
  type SavedView,
} from "./types";
import { sameColumns, useDataTable, useSteady, useSteadyCallback } from "./useDataTable";
import { useViews, viewLink } from "./useViews";
import { useLooks } from "./useLooks";
import { asType, Currency } from "./looks";
import { ruleFits, targetsOf, whyFixed } from "./convert";
import { previewType, useConversions, withGivenRows } from "./useConversions";
import { fitWidths, fullOrder, headingWidth, ownView } from "./view";
import type { Row } from "./rows";
import { BoardView, GalleryView, ListView } from "./components/Views";
import { CatalogueGrid } from "./components/CatalogueGrid";
import { Toolbar } from "./components/Toolbar";
import { ScrollRail } from "./components/ScrollRail";
import { ViewBar } from "./components/ViewBar";
import { LAYOUT_CHOICES, VIEW_NAME_MAX, ViewTabs } from "./components/ViewTabs";
import { ColumnHeaderRow } from "./components/ColumnHeader";
import { TypeDialog } from "./components/TypeDialog";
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

const DEFAULT_WIDTH = 150;
const ACTIONS_WIDTH = 80;
const MIN_WIDTH = 80;
const NO_TICKS: ReadonlySet<string> = new Set();

const canGroup = (c: ColumnDef) =>
  c.groupable ?? ["text", "select", "multi_select", "status", "person"].includes(c.type);

const widthOf = (col: ColumnDef, chosen: Record<string, number>) =>
  Math.max(
    MIN_WIDTH,
    chosen[col.key] ??
      Math.max(
        col.width ?? (col.type === "actions" ? ACTIONS_WIDTH : DEFAULT_WIDTH),
        headingWidth(col),
      ),
  );

/** Says, read only, what the shared view does, so a hidden filter is never a secret . */
function lockedSummary(
  columns: ColumnDef[],
  sort: { key: string; dir: "asc" | "desc" }[],
  rules: { key: string }[],
  groupBy: string | null,
): string {
  // A column this person does not have is left out: its name may be restricted, and it does nothing here.
  const labels = (keys: string[]) =>
    [...new Set(keys)].flatMap((k) => columns.find((c) => c.key === k)?.label ?? []).join(", ");
  const [sorted, filtered, grouped] = [
    labels(sort.map((s) => s.key)),
    labels(rules.map((r) => r.key)),
    labels(groupBy ? [groupBy] : []),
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
  loading = false,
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
  const layouts: Layout[] | undefined =
    givenLayouts ??
    (catalogue
      ? catalogue.defaultView === "table"
        ? ["table", "gallery"]
        : ["gallery", "table"]
      : savedViews
        ? (["table", "board", "gallery", "list"] as const).filter(
            (l) => l !== "board" || firstGroup,
          )
        : undefined);

  const rulesText = JSON.stringify(defaultRules);
  const own = useMemo(
    () => ownView(columns, { rules: defaultRules }),
    [columns, rulesText], // eslint-disable-line react-hooks/exhaustive-deps -- compared by what the rules say
  );
  const base = useMemo(
    () => (config ? { ...config, order: fullOrder(config.order, columns) } : own),
    [config, own, columns],
  );
  const state = useDataTable({
    columns,
    data,
    base,
    draftId: locked || !viewId ? null : `${viewId}~${viewKey}`,
    scope: viewKey,
    rowId,
    pageGroup,
    source,
  });
  const { view, rows, remote } = state;
  const layoutFrom = (l: Layout | null): Layout =>
    l && layouts?.includes(l) ? l : (layouts?.[0] ?? "table");
  const layout = layoutFrom(view.layout);
  const isTable = layout === "table";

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
            : undefined,
        card: !isTable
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
    : pageView;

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
          (c.type !== "number" && v?.totals[c.key] && v.totals[c.key] !== "count"),
      )
      .map((v) => v.name);

  // --- Widths ---
  const gridRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const shownColumns = state.shownColumns;
  const ticking = bulkActions ? TICK_WIDTH : 0;
  // Columns that grow take the room left over, or give up a little when that saves a scrollbar. The
  // last cell of a row takes what still remains (`last:grow`), so a row always reaches the edge.
  const [boxWidth, setBoxWidth] = useState(0);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, [isTable]);
  const { widths, total } = useMemo(() => {
    const fixed = shownColumns.map((c) => widthOf(c, view.widths));
    return fitWidths(
      fixed,
      shownColumns.map((c, i) =>
        c.grow && view.widths[c.key] == null ? Math.max(headingWidth(c), fixed[i]! * 0.75) : null,
      ),
      boxWidth,
      ticking,
    );
  }, [shownColumns, view.widths, boxWidth, ticking]);
  const widthVars = useMemo(
    () =>
      ({
        ...Object.fromEntries(widths.map((w, i) => [widthVar(i), `${w}px`])),
        "--wt": `${total}px`,
      }) as CSSProperties,
    [widths, total],
  );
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
      list = all;
      if (remote.total !== null && all.length < remote.total)
        setExportNote(
          `Only the first ${all.length.toLocaleString("en")} of ${remote.total.toLocaleString("en")} rows were taken. Filter the list to get the rest.`,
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
  const summed =
    hasFooter && shownColumns.some((c) => view.totals[c.key] && view.totals[c.key] !== "count");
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
            onOpenSort={locked ? undefined : (sortButton?.onClick ?? (() => askFor("sort", true)))}
            onOpenFilter={
              locked ? undefined : (filterButton?.onClick ?? (() => askFor("filter", true)))
            }
            onExportCsv={exportable && canExport ? () => exportRows("csv") : undefined}
            onExport={canExport ? exportRows : undefined}
            onImport={
              onImport
                ? async (src) => {
                    const { rows } = await readImport(src, columns);
                    await onImport(rows);
                    return rows.length;
                  }
                : undefined
            }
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
            {lockedSummary(columns, view.sort, view.rules, state.groupBy)}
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
            groupByColumn={isTable ? state.groupColumn : null}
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
          (rows.length === 0 ? (
            nothing
          ) : layout === "board" && boardColumn ? (
            <BoardView {...cardProps} groupCol={boardColumn} hideEmpty={view.hideEmpty} />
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
          <div ref={gridRef} style={widthVars}>
            <div
              ref={scrollRef}
              onScroll={() => {
                // The totals sit below the rows, so their sideways place follows the rows'.
                if (footerRef.current) footerRef.current.scrollLeft = scrollRef.current!.scrollLeft;
              }}
              className={cn(
                "no-native-scrollbar w-full min-w-0 overflow-auto overscroll-x-contain border border-[var(--border)] text-sm",
                hasFooter ? "rounded-t-lg border-b-0" : "rounded-lg",
              )}
              style={{ maxHeight: BOX_HEIGHT }}
            >
              <div
                role="table"
                aria-label={named.active?.name ?? "Rows"}
                aria-rowcount={(remote ? inAll : rows.length) + 1}
                aria-colcount={shownColumns.length}
                style={{ minWidth: "var(--wt)" }}
              >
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
                  <TableBody
                    // A view opens at its top, not where the last one was scrolled to.
                    key={viewKey}
                    scroller={scrollRef}
                    rows={rows}
                    groups={state.groupColumn ? state.groups : null}
                    groupLabel={state.groupColumn?.label ?? ""}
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
                ) : null}
              </div>
              {!loading && rows.length === 0 && <div className="sticky left-0">{nothing}</div>}
            </div>

            {/* Totals, below the scroller: inside it, rows would slide underneath and be cut in half. */}
            {hasFooter && (
              <div
                ref={footerRef}
                className="no-native-scrollbar w-full overflow-x-hidden rounded-b-lg border border-[var(--border)] text-sm"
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
            <ScrollRail targetRef={scrollRef} className="mt-1" />
          </div>
        )}

        {!loading && rows.length > 0 && (
          <p className="px-1 py-2 text-xs tabular-nums text-[var(--muted-foreground)]">
            {rows.length < inAll && `${rows.length.toLocaleString("en")} of `}
            {inAll.toLocaleString("en")} {inAll === 1 ? "row" : "rows"}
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
              ". Search or filter to find the rest."}
            {remote && summed && rows.length < inAll && " Totals cover the rows loaded so far."}
          </p>
        )}
        {remote && (
          <p role="status" className="sr-only">
            {remote.waiting
              ? "Loading rows"
              : exporting
                ? "Loading every row for the file"
                : `${inAll.toLocaleString("en")} rows found`}
          </p>
        )}
      </div>
    </Currency>
  );
}
