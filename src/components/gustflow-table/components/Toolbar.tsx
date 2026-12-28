"use client";

import { useRef, useEffect } from "react";
import { Filter as Funnel } from "lucide-react";
import {
  Search,
  X,
  Trash2,
  ArrowDownUp,
  Table2,
  FileText,
  FileDown,
  CopyPlus,
  Hash,
} from "lucide-react";
import { ViewSettings, type ViewSettingsProps } from "./ViewSettings";
import type { ColumnDef } from "../types";
import { Present } from "@/lib/presence";
import { cn } from "@/lib/utils";

export type ToolbarViewType = "table" | "kanban" | "calendar";

interface ToolbarProps {
  hideSearch?: boolean;
  /** view tabs, on the left of the same row. */
  leading?: React.ReactNode;
  beforeTools?: React.ReactNode;
  search: string;
  setSearch: (s: string) => void;
  searchOpen: boolean;
  toggleSearchOpen: () => void;
  /** Column visibility — lives beside the other table-wide controls rather
      than in the header row, where it read as one more column. */
  allColumns?: ColumnDef[];
  hiddenColumns?: Set<string>;
  toggleColumn?: (key: string) => void;
  /** The canonical column order, so the properties menu can rearrange it. */
  columnOrder?: string[];
  setColumnOrder?: (order: string[]) => void;
  /** Sprint 5.5 — when set, shows "Grouped by <label> ✕" pill in the toolbar. */
  groupByLabel?: string | null;
  clearGroupBy?: () => void;
  /** Section J3 — when set, renders an "Export CSV" button in the toolbar
   *  that triggers the consumer's CSV-download handler with the current
   *  filtered/sorted/visible row set. */
  onExportCsv?: () => void;
  /** View settings → Export, in the format picked */
  onExport?: (format: "xlsx" | "csv" | "pdf" | "copy" | "json") => void | Promise<void>;
  /** View settings → Import (under Export): a file or pasted rows; resolves to how many rows were added */
  onImport?: (src: File | string) => Promise<number>;
  /** Start (and open) a sort or a filter from nothing. */
  onOpenSort?: () => void;
  onOpenFilter?: () => void;
  hasSort?: boolean;
  hasFilters?: boolean;
  /** the page's own parts of the view settings menu (layout, its group-by, card fields). */
  view?: Pick<ViewSettingsProps, "layout" | "group" | "card" | "pickers">;
  /** false: this layout draws no columns, so there are none to show or hide. */
  hasColumns?: boolean;
  groupBy?: string | null;
  setGroupBy?: (key: string | null) => void;
  /** Section J7 — bulk-action selection summary + delete button. */
  selectedCount?: number;
  onClearSelection?: () => void;
  onBulkDelete?: () => void;
}

export function Toolbar({
  leading,
  beforeTools,
  hideSearch,
  search,
  setSearch,
  searchOpen,
  toggleSearchOpen,
  allColumns,
  hiddenColumns,
  toggleColumn,
  columnOrder,
  setColumnOrder,
  onExportCsv,
  onExport,
  onImport,
  onOpenSort,
  onOpenFilter,
  hasSort,
  hasFilters,
  selectedCount = 0,
  onClearSelection,
  onBulkDelete,
  view,
  hasColumns = true,
  groupBy,
  setGroupBy,
}: ToolbarProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  return (
    <div
      className={cn(
        "flex items-center gap-3 mb-3",
        leading && "flex-wrap gap-y-1 border-b border-[var(--border)] pb-2",
      )}
    >
      {leading}
      {/* Section J7 — bulk action bar (replaces filter/group/search controls when active). */}
      {selectedCount > 0 && (
        <div className="flex items-center gap-2 px-3 py-1 rounded-md bg-primary/10 border border-primary">
          <span className="text-xs font-medium text-primary">{selectedCount} selected</span>
          {onBulkDelete && (
            <button
              type="button"
              onClick={onBulkDelete}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full text-[var(--destructive)] border border-[var(--destructive)] hover:bg-[color-mix(in_oklch,var(--destructive)_8%,transparent)]"
            >
              <Trash2 className="h-3 w-3" />
              Delete
            </button>
          )}
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full text-primary hover:underline"
            >
              Export CSV
            </button>
          )}
          {onClearSelection && (
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>
      )}

      {/* Without room for both, the icons go together under the buttons of the screen. */}
      <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
        {beforeTools}
        <div className="flex min-w-0 max-w-full items-center gap-1.5">
          {/* Search */}
          {/* the search icon grows into the box. The box widens out of the icon, the icon rides to its
              left edge and stays there, and the text box fades in once there is room to type. */}
          <div
            data-search
            className={cn(
              "relative flex h-8 items-center overflow-hidden rounded-md border transition-[width,color,background-color,border-color] duration-[370ms] ease-snappy motion-reduce:transition-colors",
              searchOpen ? "w-[min(240px,62vw)] min-w-0" : "w-8 shrink-0",
              searchOpen
                ? "border-[var(--border)] bg-[var(--background)] focus-within:ring-2 focus-within:ring-accent"
                : "border-transparent",
              !searchOpen && search && "bg-primary/10",
              hideSearch && "hidden",
            )}
          >
            <button
              type="button"
              onClick={toggleSearchOpen}
              aria-label="Search"
              aria-expanded={searchOpen}
              title="Search"
              className={cn(
                "absolute inset-y-0 left-0 grid w-[30px] place-items-center rounded-md leading-none transition-colors [&>*]:block",
                searchOpen
                  ? "text-[var(--muted-foreground)]"
                  : search
                    ? "text-primary"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]",
              )}
            >
              <Search className="h-4 w-4" />
            </button>
            <Present
              as="span"
              show={searchOpen}
              enter="animate-in fade-in-0 fill-mode-backwards delay-80 duration-180 motion-safe:slide-in-from-left-1.5"
              leave="animate-out fade-out-0 fill-mode-forwards duration-80"
              className="h-full w-full min-w-0"
            >
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") toggleSearchOpen();
                }}
                // leaving an empty search box (a click anywhere else) folds it back to the icon;
                // a click on the icon itself is left to the icon, or it would open again at once
                onBlur={(e) => {
                  if (
                    !search.trim() &&
                    !e.currentTarget
                      .closest("[data-search]")
                      ?.contains(e.relatedTarget as Node | null)
                  )
                    toggleSearchOpen();
                }}
                placeholder="Search..."
                className="h-full w-full min-w-0 bg-transparent pl-8 pr-2.5 text-base sm:text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none"
              />
            </Present>
          </div>

          {/* Sort and filter. The bar under the toolbar shows what is applied;
              these are how you apply the first one, since a bar with nothing in
              it is not shown at all. */}
          {onOpenSort && (
            <button
              type="button"
              onClick={onOpenSort}
              title="Sort"
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-md leading-none transition-colors [&>*]:block",
                hasSort
                  ? "bg-primary/10 text-primary"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]",
              )}
            >
              <ArrowDownUp className="h-4 w-4" />
            </button>
          )}
          {onOpenFilter && (
            <button
              type="button"
              onClick={onOpenFilter}
              title="Filter"
              aria-label="Filter"
              className={cn(
                "group/filter grid size-8 shrink-0 place-items-center rounded-md leading-none transition-colors [&>*]:block",
                hasFilters
                  ? "bg-primary/10 text-primary"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--card)] hover:text-[var(--foreground)]",
              )}
            >
              {/* the component library's funnel; tips a little on hover */}
              <Funnel className="h-4 w-4 transition-transform duration-200 group-hover/filter:-rotate-12" />
            </button>
          )}

          {/* one view settings icon (Notion's database menu): layout, properties, group, card fields,
              and export. Filter, sort and search keep their own icons above. */}
          <ViewSettings
            layout={view?.layout}
            properties={
              allColumns && hiddenColumns && toggleColumn && hasColumns && !view?.card
                ? {
                    items: orderCols(allColumns, columnOrder)
                      .filter((c) => c.type !== "actions")
                      .map((c) => ({ key: c.key, label: c.label, on: !hiddenColumns.has(c.key) })),
                    onToggle: toggleColumn,
                  }
                : undefined
            }
            group={
              view?.group ??
              (!view?.card && hasColumns && setGroupBy && allColumns
                ? {
                    value: groupBy ?? null,
                    options: allColumns
                      .filter(
                        (c) =>
                          c.groupable ??
                          ["text", "select", "multi_select", "status", "person"].includes(c.type),
                      )
                      .map((c) => ({ value: c.key, label: c.label })),
                    onChange: setGroupBy,
                  }
                : undefined)
            }
            card={view?.card}
            pickers={view?.pickers}
            exports={
              onExport
                ? [
                    {
                      key: "xlsx",
                      label: "Excel",
                      hint: ".xlsx",
                      icon: Table2,
                      run: () => onExport("xlsx"),
                    },
                    {
                      key: "csv",
                      label: "CSV",
                      hint: ".csv",
                      icon: FileText,
                      run: () => onExport("csv"),
                    },
                    {
                      key: "pdf",
                      label: "PDF / print",
                      hint: ".pdf",
                      icon: FileDown,
                      run: () => onExport("pdf"),
                    },
                    {
                      key: "copy",
                      label: "Copy rows",
                      hint: "paste anywhere",
                      icon: CopyPlus,
                      run: () => onExport("copy"),
                    },
                    {
                      key: "json",
                      label: "JSON",
                      hint: ".json",
                      icon: Hash,
                      run: () => onExport("json"),
                    },
                  ]
                : undefined
            }
            imports={onImport ? { run: onImport } : undefined}
          />
        </div>
      </div>
    </div>
  );
}

/** columns in the order the person arranged them (any not in the saved order go last) */
function orderCols(cols: ColumnDef[], order?: string[]) {
  if (!order?.length) return cols;
  const at = (k: string) => {
    const i = order.indexOf(k);
    return i === -1 ? order.length : i;
  };
  return [...cols].sort((a, b) => at(a.key) - at(b.key));
}
