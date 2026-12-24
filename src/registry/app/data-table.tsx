"use client";

/**
 * @name Data Table
 * @description Notion's database as a component: named views as tabs, Table, Board, Gallery, List, Calendar, Timeline and Chart layouts, groups inside groups, every property type, a property menu behind each heading, a sort and filter builder, group-by, per-column calculations, export to Excel / CSV / PDF / JSON, import from a file or a paste, and virtualised rows.
 * @tags table, views, board, kanban, gallery, calendar, timeline, chart, data, sorting, filtering, grouping, export, virtualised, app
 * @height 900
 * @deps @tanstack/react-virtual, @dnd-kit/core, @dnd-kit/sortable, date-fns
 * @note Calendar and Timeline are offered when there is a date column and Chart when there is something to group by; a page that names its `layouts` adds `...TIME_AND_CHART`. Calendar shows a month or a week, and clicking a day lists its rows. Timeline draws bars from a start date to an end date over a week, month, quarter or year: bars that do not overlap share a line, they stand in bands by status and carry the words in `cards.bar`, `cards.time` names their dates, today's column is shaded, and everything slides when the time changes. Chart counts rows or takes the sum, average, lowest or highest of a number column as bars, bars on their side, a line or a donut, can be divided by a second column, and clicking a mark lists its rows; its colors are `--series-1` to `--series-8`. Group then Sub-group puts groups inside groups, and on a board gives it rows across. With a `source`, a calendar or timeline asks only for the days on screen, and a chart of more than 3,000 rows waits for a click because it has to read them all. `onTypeChange` lets a person with the right give a column another type from its menu, as in Notion. The values stay as they are and are converted when they are read, so sorting, filters, groups, totals and downloads use the new type and Use the original puts it back. A dialog first says how many values fit; one that does not shows "Does not fit" with the old value on hover. Leave it out and the type has a lock; `restricted` names columns whose type nobody changes. `looks` and `onLookChange` let a person change how a column is shown without touching its data: another name, any icon, and a number as plain, money, percent or a bar (they say what a full bar means), or a text as a link, email or phone. The change shows at once and goes back if `onLookChange` refuses it; leave `onLookChange` out and people only see the result. Sorting, filters, totals and downloaded headings keep to the column's own definition, `displays` limits what may be picked, and `shownAs` names a column's own drawing in the menu. For a list too long to load, pass its first rows as `data` with a `source`: search, filter, sort and group are then asked of your server, and the next rows load while scrolling. Pass `views` and the table gets named views as tabs: add, rename, duplicate, reorder, delete and copy a link. `builtInViews` adds views from code right after the first one, each with its own rows (such as "For you" on a task list): they open and link like any view, but cannot be renamed, saved, moved or deleted, and Move left and Move right go among the saved views only. `onViewChange` is where a change for everyone goes (here: component state). What a person changes stays their own, kept in the browser tab, until Save for everyone; that button and Reset show only when something changed. `allow` says who may change views or export; without `editView` a person can only switch views, search and open rows. Like a Notion database it comes in layouts: pass `layouts={["table", "board", "gallery"]}` and View settings (the gear) offers them. Board groups by any text, select, status or person column (View settings → Group, select options set the lane order, Hide empty groups), Gallery draws picture cards with a glow that follows the pointer, and both show the properties picked under Card shows; `cards` adds a page's own card body, lane colours and a red alert edge. The toolbar keeps only Search (the icon grows into the box), Sort, Filter and the gear; the gear holds Layout, Properties (show / hide columns), Group and Export (Excel .xlsx, CSV, PDF / print, Copy rows, JSON), with Import under it when `onImport` is passed (Excel .xlsx, CSV, JSON or rows pasted from Excel; the header row is matched to column labels or keys, so an exported file comes back as is). Sort and Filter open empty in the page under the toolbar, one at a time, pushing the table down; nothing is sorted or filtered until a rule is added, Delete is red, and the bar under the toolbar then shows only what is applied. Files preview on hover, the card following the cursor. Sort and filter are built in the bar under the toolbar rather than only per column: a chip says what is applied, and the popover behind it edits the rules — column, condition, value, joined by one And/Or across the set, the way Notion's simple mode works. Conditions are offered per type, so a number gets > and ≥ and a checkbox gets is-checked rather than a list of text comparisons that mean nothing to it. Each column can carry any icon from lucide — around eighteen hundred — chosen from the button at the top of its property menu, and every one of them draws itself on rather than sitting still. That is derived rather than hand-authored: each shape is given a normalised path length so one dash sweep fits every glyph, which is the only way it works for the whole set. Every Notion property type except Formula and Relation, which were excluded, and Rollup, which cannot exist without them — a rollup summarises values reached through a relation, so with no relations there is nothing to reach. The column heading opens Notion's property menu: rename in place, change type, filter, sort, group, wrap and hide. Text filters carry the full condition set (is, is not, contains, does not contain, starts with, ends with, is empty, is not empty) rather than only "contains". Person columns take a name, a person object, a comma-joined string or a list of any of those — faces overlap, each carries a hover card with the name and email, and the rest collapse into a +N. Date columns edit through the calendar rather than the browser\'s native date field, and filter by dragging a range across a month; both read the calendar date the value names rather than converting through a moment, which moves every date back a day west of UTC. Ported from GustFlow — table view only, Kanban and Calendar dropped, domain badges collapsed into one tone-mapped Badge. Rows identify themselves through `rowId`, which defaults to `row.id`; pass your own if your data is keyed on something else, or selection silently does nothing. There are no pages: only the rows on screen are drawn, also when grouped or as a list, and only the columns on screen past ten, so ten thousand rows scroll. The filter pane opens in the page under the chips, pushing the table down rather than covering it, and rules can be gathered into groups with their own And/Or; a rule with no value yet is ignored, so a half-built Or rule does not match everything. `defaultRules` sets the filter it starts with. Columns marked `grow` share the spare width on a wide screen until someone resizes them. `rowClassName` styles a row from its data, and every row carries `data-row-id`. The header checkbox ticks every row in the filtered view, not just the rows on screen; Export CSV exports the ticked rows when there are any, and cells starting like a formula are quoted so a spreadsheet does not run them. For a page that owns its search and filters: `hideSearch`, `filterButton`, `leading` (left of the toolbar, e.g. view tabs) and `below` (under it). `knownTotal` shows the full count when only part is loaded, `noTotals` drops the calculations row, `canChangeType={false}` keeps rename but hides Change type.
 * @source src/components/gustflow-table/DataTable.tsx
 * @source src/components/gustflow-table/useDataTable.ts
 * @source src/components/gustflow-table/components/ViewBar.tsx
 * @source src/components/gustflow-table/components/Toolbar.tsx
 * @source src/components/gustflow-table/components/ViewSettings.tsx
 * @source src/components/gustflow-table/components/Views.tsx
 * @source src/components/gustflow-table/components/CalendarView.tsx
 * @source src/components/gustflow-table/components/TimelineView.tsx
 * @source src/components/gustflow-table/components/ChartView.tsx
 * @source src/components/gustflow-table/components/periods.tsx
 * @source src/components/gustflow-table/timeline.ts
 * @source src/components/gustflow-table/useGlide.ts
 * @source src/components/ui/donut.tsx
 * @source src/components/gustflow-table/chart.ts
 * @source src/components/gustflow-table/dates.ts
 * @source src/components/gustflow-table/exportCsv.ts
 * @source src/components/gustflow-table/importRows.ts
 * @source src/components/gustflow-table/looks.tsx
 * @source src/components/gustflow-table/convert.ts
 * @source src/components/gustflow-table/useConversions.ts
 * @source src/components/gustflow-table/useLooks.ts
 * @source src/components/gustflow-table/useSource.ts
 * @source src/components/gustflow-table/useViews.ts
 * @source src/components/gustflow-table/draftStore.ts
 * @source src/components/gustflow-table/rows.ts
 * @source src/components/gustflow-table/view.ts
 * @source src/components/gustflow-table/components/TableBody.tsx
 * @source src/components/gustflow-table/components/ViewTabs.tsx
 * @source src/components/ui/cursor-card.tsx
 */
import { useEffect, useRef, useState } from "react";
import { addDays, differenceInCalendarDays, startOfMonth } from "date-fns";
import { DataTable } from "@/components/gustflow-table/DataTable";
import { ownView } from "@/components/gustflow-table/view";
import { TIME_AND_CHART, type BuiltInView, ColumnDef, ColumnLook, SavedView, ViewChange, ViewChangeResult } from "@/components/gustflow-table/types";

const COLUMNS: ColumnDef[] = [
  { key: "project", label: "Project", type: "title", sortable: true, filterable: true, width: 220, grow: true },
  { key: "env", label: "Environment", type: "select", sortable: true, filterable: true, width: 150,
    options: [
      { value: "production", label: "Production" },
      { value: "preview", label: "Preview" },
      { value: "development", label: "Development" },
    ] },
  { key: "status", label: "Status", type: "status", sortable: true, filterable: true, width: 140,
    options: [
      { value: "completed", label: "Completed" },
      { value: "pending", label: "Pending" },
      { value: "failed", label: "Failed" },
    ] },
  { key: "owner", label: "Owner", type: "person", sortable: true, filterable: true, width: 170 },
  // A multi-select: the picker stays open, and closing it commits.
  { key: "labels", label: "Labels", type: "multi_select", sortable: true, filterable: true, width: 210,
    options: [
      { value: "small_task", label: "Small task" },
      { value: "medium_tasks", label: "Medium tasks" },
      { value: "large_project", label: "Large project" },
      { value: "needs_review", label: "Needs review" },
    ] },
  { key: "priority", label: "Priority", type: "select", sortable: true, filterable: true, width: 130 },
  { key: "duration", label: "Duration (s)", type: "number", icon: "timer", sortable: true, aggregate: "sum", width: 140 },
  { key: "builds", label: "Builds", type: "number", icon: "package", sortable: true, aggregate: "avg", width: 120 },
  { key: "updated", label: "Updated", type: "date", sortable: true, filterable: true, width: 160 },
  { key: "ok", label: "Verified", type: "checkbox", sortable: true, width: 110 },
  { key: "repo", label: "Repository", type: "url", icon: "git-branch", sortable: true, filterable: true, width: 200 },
  { key: "contact", label: "Contact", type: "email", sortable: true, filterable: true, width: 190 },
  { key: "budget", label: "Budget", type: "text", sortable: true, filterable: true, width: 140 },
  { key: "phone", label: "On call", type: "phone", sortable: true, width: 150 },
  { key: "region", label: "Region", type: "place", sortable: true, filterable: true, width: 160 },
  { key: "assets", label: "Assets", type: "files", width: 170 },
  { key: "createdAt", label: "Created time", type: "created_time", sortable: true, width: 180 },
  { key: "createdBy", label: "Created by", type: "created_by", sortable: true, width: 160 },
  { key: "editedAt", label: "Last edited time", type: "last_edited_time", sortable: true, width: 190 },
  { key: "ref", label: "ID", type: "id", idPrefix: "DEP-", sortable: true, width: 110 },
];

const PROJECTS = ["acme-dashboard", "acme-marketing", "acme-docs", "acme-api", "acme-admin", "acme-status", "acme-billing", "acme-search"];
const ENVS = ["production", "preview", "development"];
const STATUSES = ["completed", "pending", "failed"];
/**
 * People as objects, not names. The person column reads `name`, `avatar_url`
 * and an `email`/`role`/`title` for the hover card — a bare string still works
 * and falls back to initials, it just has nothing extra to say.
 */
const OWNERS = [
  { name: "Ada Okafor", avatar_url: "https://i.pravatar.cc/64?img=47", email: "ada@acme.com" },
  { name: "Ravi Menon", avatar_url: "https://i.pravatar.cc/64?img=12", email: "ravi@acme.com" },
  { name: "Lena Fischer", avatar_url: "https://i.pravatar.cc/64?img=32", email: "lena@acme.com" },
  { name: "Tomas Silva", avatar_url: "https://i.pravatar.cc/64?img=15", email: "tomas@acme.com" },
  { name: "Mei Tanaka", avatar_url: "https://i.pravatar.cc/64?img=45", email: "mei@acme.com" },
];
const PRIORITIES = ["low", "medium", "high"];
const REGIONS = ["London, UK", "Frankfurt, DE", "Ashburn, US", "Singapore, SG"];

/**
 * A thousand deterministic rows — enough that paging, the virtualiser and the
 * per-group cap all have something to do.
 *
 * Dates are built in UTC on purpose. `new Date(y, m, d)` reads the machine's
 * timezone, so the server would produce one ISO string and the browser another
 * and the date column would arrive mismatched.
 */
const DATA = Array.from({ length: 1000 }, (_, i) => ({
  id: `row-${i + 1}`,
  project: `${PROJECTS[i % PROJECTS.length]}-${Math.floor(i / PROJECTS.length) + 1}`,
  env: ENVS[i % ENVS.length],
  status: STATUSES[(i * 2) % STATUSES.length],
  // Every fourth deploy has a pair on it, so the stack and its +N have
  // something to show alongside the single-owner rows.
  owner:
    i % 4 === 0
      ? [0, 1, 2, 3].map((n) => OWNERS[(i + n) % OWNERS.length])
      : i % 4 === 2
        ? [OWNERS[i % OWNERS.length], OWNERS[(i + 3) % OWNERS.length]]
        : OWNERS[i % OWNERS.length],
  priority: PRIORITIES[(i * 3) % PRIORITIES.length],
  // Stored joined, which is what a flat export gives you; the picker writes
  // it back in the same shape.
  labels: [
    ["small_task"],
    ["medium_tasks", "needs_review"],
    ["large_project"],
    ["small_task", "medium_tasks", "large_project"],
  ][i % 4]!.join(", "),
  duration: 6 + ((i * 7) % 54),
  builds: 12 + ((i * 11) % 180),
  updated: new Date(Date.UTC(2026, 7, 1 + (i % 26))).toISOString(),
  ok: i % 3 === 0,
  repo: `https://github.com/acme/${PROJECTS[i % PROJECTS.length]}`,
  contact: OWNERS[i % OWNERS.length]!.email,
  // Typed by hand, so changing it to a number shows what does not fit.
  budget: i % 9 === 4 ? "about 50k" : i % 7 === 6 ? "" : `${(1200 + ((i * 337) % 48000)).toLocaleString("en")}`,
  phone: `+44 20 7${String(1000 + (i % 9000)).padStart(4, "0")} ${String(100 + (i % 900))}`,
  region: REGIONS[i % REGIONS.length],
  assets:
    i % 5 === 0
      ? [
          { url: `https://picsum.photos/seed/${i}/80/80`, name: "preview.png" },
          { url: "https://example.com/build-log.txt", name: "build-log.txt" },
        ]
      : [],
  createdAt: new Date(Date.UTC(2026, 6, 1 + (i % 28), 9, (i * 7) % 60)).toISOString(),
  createdBy: OWNERS[(i + 1) % OWNERS.length],
  editedAt: new Date(Date.UTC(2026, 7, 1 + (i % 26), 14, (i * 11) % 60)).toISOString(),
  // Bare: the "DEP-" in front of it belongs to the column, so renaming
  // the prefix does not mean rewriting every row.
  ref: String(i + 1).padStart(4, "0"),
}));

/** Shown as a bar over what the column says; "Use the original" in its menu puts it back. */
const LOOKS: Record<string, ColumnLook> = { duration: { display: "bar", full: 60 } };

const VIEWS: SavedView[] = [
  { key: "default", name: "All", version: 0, config: null },
  { key: "by-status", name: "By status", version: 1, config: { ...ownView(COLUMNS), groupBy: "status", subGroup: "owner" } },
  { key: "by-region", name: "Chart", version: 1,
    config: { ...ownView(COLUMNS), layout: "chart", chart: { kind: "bars", x: "updated", step: "week", how: "count", y: null, split: "status" } } },
  { key: "calendar", name: "Calendar", version: 1, config: { ...ownView(COLUMNS), layout: "calendar", dateBy: "updated" } },
  { key: "timeline", name: "Timeline", version: 1,
    config: { ...ownView(COLUMNS), layout: "timeline", dateBy: "createdAt", dateEnd: "updated", scale: "quarter" } },
  { key: "failed", name: "Failed", version: 1,
    config: { ...ownView(COLUMNS, { rules: [{ id: "failed", key: "status", op: "is", value: "failed" }] }), sort: [{ key: "updated", dir: "desc" }] } },
];

// A view from code, after All: its rows are worked out elsewhere (here: Ada's deploys). It opens and
// links like any view, but is never renamed, saved, moved or deleted.
const BUILT_IN: BuiltInView[] = [
  { key: "code-mine", name: "Mine", data: DATA.filter((d) => JSON.stringify(d.owner).includes("Ada Okafor")) },
];

/** Stands in for a server: applies a change to the views and answers the way one would. */
function useDemoViews() {
  const [views, setViews] = useState(VIEWS);
  const next = useRef(1);
  const onViewChange = async (c: ViewChange): Promise<ViewChangeResult> => {
    if (c.do === "add") {
      const key = `view-${next.current++}`;
      setViews((v) => [...v, { key, name: c.name, version: 1, config: c.config }]);
      return { ok: true, key, version: 1 };
    }
    if (c.do === "save") {
      const version = c.version + 1;
      setViews((v) => v.map((x) => (x.key === c.key ? { ...x, name: c.name, config: c.config, version } : x)));
      return { ok: true, key: c.key, version };
    }
    if (c.do === "delete") setViews((v) => v.filter((x) => x.key !== c.key));
    else setViews((v) => c.keys.flatMap((k) => v.find((x) => x.key === k) ?? []));
    return { ok: true };
  };
  return { views, onViewChange };
}

export default function DataTableDemo() {
  const [rows, setRows] = useState(DATA);
  // Held in state so the property menu can set the ID column's prefix.
  const [columns, setColumns] = useState(COLUMNS);
  const { views, onViewChange } = useDemoViews();
  // The dates move to this month after mount, so Calendar and Timeline open on rows and not on an
  // empty month. Not while rendering, where the server and the browser could disagree about today.
  useEffect(() => {
    const by = differenceInCalendarDays(startOfMonth(new Date()), new Date(2026, 7, 1));
    const later = (iso: string) => addDays(new Date(iso), by).toISOString();
    setRows((prev) =>
      prev.map((r) => ({ ...r, updated: later(r.updated), createdAt: later(r.createdAt), editedAt: later(r.editedAt) })),
    );
  }, []);

  return (
    <div className="min-h-[900px] bg-background p-6">
      <DataTable
        columns={columns}
        onColumnsChange={setColumns}
        data={rows}
        // Without this nothing is editable, and the date column never opens
        // its calendar.
        onEdit={(id, key, value) =>
          setRows((prev) =>
            prev.map((row) => (row.id === id ? { ...row, [key]: value } : row)),
          )
        }
        // How a column is shown, over its own definition: name, icon, and a number as money, percent or a bar.
        looks={LOOKS}
        onLookChange={async () => ({ ok: true })}
        // Another type for a column, over values that stay as they are. The menu says how many fit first.
        onTypeChange={async () => ({ ok: true })}
        canChangeType={false}
        currency="GBP"
        views={views}
        onViewChange={onViewChange}
        builtInViews={BUILT_IN}
        // A person's own changes are kept under this id, in this browser tab.
        viewId="registry-deploys"
        // Table, Board and Gallery under View settings → Layout: the same rows after search, filter and sort
        layouts={["table", "board", "gallery", "list", ...TIME_AND_CHART]}
        // Failed deploys sit back a little; the row also carries data-row-id for scrolling to it.
        rowClassName={(row) => (row.status === "failed" ? "opacity-70" : undefined)}
        searchable
        exportable="deploys"
        // View settings → Import (under Export): an Excel / CSV / JSON file or rows pasted from a spreadsheet, header row
        // matched to the column names. Each new row needs its own id.
        onImport={(added) =>
          setRows((prev) => [...prev, ...added.map((r, i) => ({ ...r, id: `import-${Date.now()}-${i}` }) as (typeof prev)[number])])
        }
        bulkActions={{
          onDelete: (ids) => {
            const gone = new Set(ids);
            setRows((prev) => prev.filter((r) => !gone.has(r.id)));
          },
        }}
      />
    </div>
  );
}
