import type { ViewSettingsProps } from "./components/ViewSettings";
import type { ReactNode, ComponentType } from "react";

// --- Sort & Filter primitives ---

export type SortDir = "asc" | "desc";

/**
 * How a text filter compares. Notion's set, and the reason a filter box on its
 * own is not enough: "contains" cannot express "is exactly", and neither can
 * express "is empty", which is usually the one you actually want.
 */
export const FILTER_OPERATORS = [
  { value: "is", label: "Is" },
  { value: "is_not", label: "Is not" },
  { value: "contains", label: "Contains" },
  { value: "not_contains", label: "Does not contain" },
  { value: "starts_with", label: "Starts with" },
  { value: "ends_with", label: "Ends with" },
  { value: "is_empty", label: "Is empty" },
  { value: "is_not_empty", label: "Is not empty" },
] as const;

export type FilterOperator =
  | (typeof FILTER_OPERATORS)[number]["value"]
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "before"
  | "after"
  | "on_or_before"
  | "on_or_after"
  | "is_checked"
  | "is_unchecked";

/**
 * The conditions each kind of column can be asked about.
 *
 * A number does not "contain" anything and a checkbox is never "greater
 * than" — offering every operator everywhere means most of the menu is
 * nonsense for the column you are actually filtering.
 */
export const OPERATORS_BY_TYPE: Record<string, { value: FilterOperator; label: string }[]> = {
  text: [...FILTER_OPERATORS],
  number: [
    { value: "is", label: "=" },
    { value: "is_not", label: "≠" },
    { value: "gt", label: ">" },
    { value: "gte", label: "≥" },
    { value: "lt", label: "<" },
    { value: "lte", label: "≤" },
    { value: "is_empty", label: "Is empty" },
    { value: "is_not_empty", label: "Is not empty" },
  ],
  select: [
    { value: "is", label: "Is" },
    { value: "is_not", label: "Is not" },
    { value: "is_empty", label: "Is empty" },
    { value: "is_not_empty", label: "Is not empty" },
  ],
  multi_select: [
    { value: "contains", label: "Contains" },
    { value: "not_contains", label: "Does not contain" },
    { value: "is_empty", label: "Is empty" },
    { value: "is_not_empty", label: "Is not empty" },
  ],
  date: [
    { value: "is", label: "Is" },
    { value: "before", label: "Is before" },
    { value: "after", label: "Is after" },
    { value: "on_or_before", label: "Is on or before" },
    { value: "on_or_after", label: "Is on or after" },
    { value: "is_empty", label: "Is empty" },
    { value: "is_not_empty", label: "Is not empty" },
  ],
  checkbox: [
    { value: "is_checked", label: "Is checked" },
    { value: "is_unchecked", label: "Is unchecked" },
  ],
};

/** Which set a column type draws from. */
export function operatorsFor(type: string): { value: FilterOperator; label: string }[] {
  if (type === "number") return OPERATORS_BY_TYPE.number!;
  if (type === "checkbox" || type === "boolean") return OPERATORS_BY_TYPE.checkbox!;
  if (type === "date" || type === "created_time" || type === "last_edited_time")
    return OPERATORS_BY_TYPE.date!;
  if (type === "multi_select" || type === "department") return OPERATORS_BY_TYPE.multi_select!;
  if (["select", "status", "badge", "priority", "role"].includes(type))
    return OPERATORS_BY_TYPE.select!;
  return OPERATORS_BY_TYPE.text!;
}

/**
 * One line of the filter builder.
 *
 * Carries its own id because two rules can name the same column — "created
 * after March and before June" is one column, two rules — and keying on the
 * column would collapse them into one.
 */
export type FilterRule = {
  id: string;
  key: string;
  op: FilterOperator;
  value: string | string[];
  /** the filter group this rule sits in. `op` is the group's own And / Or, the same on all its rules. */
  group?: { id: string; op: FilterConjunction };
};

/** How the rules combine. Notion's simple mode: one word for the whole set. */
export type FilterConjunction = "and" | "or";

/** The ones that ask about presence or state rather than content. */
export const VALUELESS_OPERATORS: FilterOperator[] = [
  "is_empty",
  "is_not_empty",
  "is_checked",
  "is_unchecked",
];

/**
 * How a text filter compares. Notion's set, and the reason a filter box on its
 * own is not enough: "contains" cannot express "is exactly", and neither can
 * express "is empty", which is usually the one you actually want.
 */
// --- Column types ---

export const COLUMN_TYPES = [
  // Notion's property types, less the two that cannot stand alone.
  "text",
  "number",
  "select",
  "multi_select",
  "status",
  "date",
  "person",
  "files",
  "checkbox",
  "url",
  "email",
  "phone",
  "created_time",
  "created_by",
  "last_edited_time",
  "last_edited_by",
  "button",
  "place",
  "id",
  // Earlier names, kept so existing tables keep working. Each behaves as the
  // Notion type it corresponds to.
  "title",
  "boolean",
  "badge",
  "department",
  "record",
  "priority",
  "role",
  "actions",
] as const;

/**
 * The types offered in the header's "Change type" menu, in Notion's order.
 *
 * Formula and Relation are absent by request. Rollup is absent because it
 * cannot be built: a rollup summarises values reached through a relation, and
 * with no relations there is nothing for it to reach.
 */
export const CHANGEABLE_COLUMN_TYPES = [
  "text",
  "number",
  "select",
  "multi_select",
  "status",
  "date",
  "person",
  "files",
  "checkbox",
  "url",
  "email",
  "phone",
  "created_time",
  "created_by",
  "last_edited_time",
  "last_edited_by",
  "button",
  "place",
  "id",
] as const;

// "title" is kept in the union for backward compat but treated as "text" with clickable styling.
// Use DataTable's titleKey prop instead of type: "title" for new code.

export type ColumnType = (typeof COLUMN_TYPES)[number];

export type SelectOption = { value: string; label: string };

export interface ActionDef {
  label: string;
  icon?: ComponentType<{ className?: string }>;
  onClick: (row: Record<string, unknown>) => void;
  variant?: "default" | "destructive";
  show?: (row: Record<string, unknown>) => boolean;
}

// --- Column definition ---

export type ColumnAggregate = "sum" | "avg" | "count" | "min" | "max";

/** Ways to draw a value that somebody can pick for a column . */
export const DISPLAYS = ["plain", "money", "percent", "bar", "link", "email", "phone"] as const;
export type Display = (typeof DISPLAYS)[number];

/** What was changed about how one column is shown, for everyone. A missing part is as in the code. */
export type ColumnLook = {
  label?: string;
  icon?: string;
  display?: Display;
  /** With `bar`: the value of a full bar. */
  full?: number;
  /** The type it was given instead of the one in the code (ADR 0071). */
  type?: ColumnType;
};
/** Only the parts named change. null puts a part back as in the code. */
export type ColumnLookChange = {
  label?: string | null;
  icon?: string | null;
  display?: Display | null;
  full?: number;
};
export type LookResult = { ok: true } | { ok: false; message: string };

/** The forms in which a long list can be asked about a column; `one` is the only choice of a list. */
export const LIST_FORMS = ["text", "number", "date", "boolean", "list", "one"] as const;
export type ListForm = (typeof LIST_FORMS)[number];

/** What happens to a column's values under another type (ADR 0071), over the rows this person may read. */
export type TypePreview =
  | {
      ok: true;
      /** Rows with a value. */
      filled: number;
      /** Values that do not fit. */
      unfit: number;
      /** A few of those, as they are now. */
      examples: string[];
    }
  | { ok: false; message: string };

export interface ColumnDef {
  key: string;
  label: string;
  type: ColumnType;
  /** A `date` that holds moments, drawn by a renderCell: it then counts on the day it was for this person. */
  moment?: boolean;
  editable?: boolean;
  options?: SelectOption[];
  sortable?: boolean;
  filterable?: boolean;
  hidden?: boolean;
  width?: number;
  /** offered under View settings → Group. Default: text, select, status and person columns. */
  groupable?: boolean;
  /** takes a share of the room left over on a wide screen (until someone sets its width). */
  grow?: boolean;
  actions?: ActionDef[];
  renderCell?: (value: unknown, row: Record<string, unknown>) => ReactNode;
  /** What renderCell draws, in words, for the column's menu: "a bar" reads "Number, shown as a bar". */
  shownAs?: string;
  /**
   * The displays people may pick for this column . Leave out for every one that fits its
   * type. A number that is not in the company's currency, or is kept in sen or as a fraction, names
   * only those that read right, or none.
   */
  displays?: Display[];
  /** Set by the table from a ColumnLook, not by a page. */
  display?: Display;
  barFull?: number;
  /** The column as the code has it, once it was given another type. Set by the table. */
  from?: ColumnDef;
  /** The original value of a cell that does not fit the given type. Set by the table. */
  unfit?: (row: Record<string, unknown>) => string | undefined;
  /** The code's name for the column, once it is shown under another one. */
  ownLabel?: string;
  /**
   * Section J2 — aggregation footer. When set, the table renders a sticky
   * footer row showing this aggregate over the post-filter rows. `count`
   * works for any column type; `sum`/`avg`/`min`/`max` only meaningful
   * on numeric columns.
   */
  aggregate?: ColumnAggregate;
  /**
   * A lucide icon name, e.g. "rocket". Overrides the icon the type would
   * otherwise pick, so two Select columns need not look identical.
   */
  icon?: string;
  /**
   * `id` columns only. Prepended to the stored value, so the underlying data
   * stays a bare number or key and the label above it can change without a
   * migration — which is the whole reason Notion keeps the prefix on the
   * property rather than in the value.
   */
  idPrefix?: string;
  /** `button` columns only: what the cell's button says and does. */
  button?: {
    label: string;
    onClick: (row: Record<string, unknown>) => void;
  };
}

// --- DataTable props ---

/** A small coloured label on a catalogue card, e.g. stock per unit. */
export type CatalogueChip = {
  label: string;
  tone?: "ok" | "warn" | "bad" | "neutral";
  title?: string;
};

/** How a row becomes a picture card in the Catalogue view. */
export interface CatalogueDef {
  /** The picture's URL; none draws a placeholder. */
  image: (row: Record<string, unknown>) => string | undefined;
  /** Column key for the card's name. Defaults to `titleKey`, then the first title column. */
  title?: string;
  subtitle?: (row: Record<string, unknown>) => ReactNode;
  /** Column keys shown as label and value, drawn the way the table draws them. Keep it to three or four. */
  fields?: string[];
  chips?: (row: Record<string, unknown>) => CatalogueChip[];
  /** A corner ribbon that opens to its word on hover, e.g. "Clearance". */
  ribbon?: (row: Record<string, unknown>) => { text: string; color?: string } | undefined;
  /** One button that rises in when the card is hovered. */
  action?: {
    label: string;
    doneLabel?: string;
    icon?: ReactNode;
    onClick: (row: Record<string, unknown>) => void;
  };
  /** Which view opens first. Default "catalogue". */
  defaultView?: "catalogue" | "table";
}

/** How the rows are drawn. */
export const LAYOUTS = [
  "table",
  "board",
  "gallery",
  "list",
  "calendar",
  "timeline",
  "chart",
] as const;
export type Layout = (typeof LAYOUTS)[number];
/** For a screen that names its layouts. Each is offered only when the table has a column for it. */
export const TIME_AND_CHART = ["calendar", "timeline", "chart"] as const satisfies Layout[];

/** How much time a calendar or timeline shows at once. A calendar shows a week or a month. */
export const SCALES = ["week", "month", "quarter", "year"] as const;
export type Scale = (typeof SCALES)[number];

export const CHART_KINDS = ["bars", "rows", "line", "donut"] as const;
export type ChartKind = (typeof CHART_KINDS)[number];
/** The steps in which a chart counts dates. */
export const STEPS = ["day", "week", "month", "quarter", "year"] as const;
export type Step = (typeof STEPS)[number];

/** What a chart shows (ADR 0073). */
export type ChartView = {
  kind: ChartKind;
  /** The column whose values stand along the chart; null: the table's own choice. */
  x: string | null;
  /** The step, when that column is a date. */
  step: Step;
  how: ColumnAggregate;
  /** The number column that is added up. Not used by a count. */
  y: string | null;
  /** A second column that divides each bar or line. */
  split: string | null;
};

/**
 * Everything one view of a table keeps . A view changes how the rows are shown, never
 * which rows or fields a person may see: the database decided that before the rows got here.
 */
export type TableView = {
  /** null: the layout the table itself opens with. */
  layout: Layout | null;
  sort: Array<{ key: string; dir: SortDir }>;
  rules: FilterRule[];
  conjunction: FilterConjunction;
  hidden: string[];
  order: string[];
  groupBy: string | null;
  /** Groups inside each group, and rows across a board; null: none. */
  subGroup: string | null;
  /** The column a board makes its lanes from; null: the table's own choice. */
  board: string | null;
  hideEmpty: boolean;
  /** Columns shown on cards and list lines; null: the table's own choice. */
  card: string[] | null;
  widths: Record<string, number>;
  wrap: string[];
  /** The sum, average and so on under a column; null: none, also where the column declares one. */
  totals: Record<string, ColumnAggregate | null>;
  /** The date that places a row on a calendar or starts its bar on a timeline; null: the table's own choice. */
  dateBy: string | null;
  /** The date that ends a row's bar on a timeline; null: one day, or the table's own choice when `dateBy` is null too. */
  dateEnd: string | null;
  /** null: a month; on a timeline, the one that shows most rows. */
  scale: Scale | null;
  chart: ChartView | null;
};

/** The view every table has. It can be renamed and changed, but not deleted. */
export const FIRST_VIEW = "default";

/** One named view, shared by everyone who can open the table. */
export type SavedView = {
  /** FIRST_VIEW or the id the database gave it. */
  key: string;
  name: string;
  /** Goes up on each save, so one person cannot overwrite another's change unseen. 0: never saved. */
  version: number;
  /** null: as the module's own screen sets the table up. */
  config: TableView | null;
};

/** The start of every built-in view's key, so it never clashes with an id the database gave. */
export const BUILT_IN = "code-";
export const isBuiltIn = (key: string) => key.startsWith(BUILT_IN);

/**
 * A view the screen's own code defines, such as "For you" on Tasks, for rows only the server can pick
 * out. It sits right after the first view and opens, links and remembers like any view, but it
 * cannot be renamed, moved, copied, deleted or saved for everyone.
 */
export type BuiltInView = {
  /** Starts with BUILT_IN. */
  key: `${typeof BUILT_IN}${string}`;
  name: string;
  /** Its rows, in place of the table's own data. */
  data: Record<string, unknown>[];
  /** How it opens; null or left out: as the table's own screen sets it up. */
  config?: TableView | null;
};

/** A change to a table's views, for everyone. The server checks the permission and shape of each. */
export type ViewChange =
  | { do: "add"; name: string; config: TableView }
  | { do: "save"; key: string; name: string; version: number; config: TableView | null }
  | { do: "delete"; key: string }
  | { do: "order"; keys: string[] };

export type ViewChangeResult =
  { ok: true; key?: string; version?: number } | { ok: false; message: string };

/** What this person may do with the table, worked out on the server from their permissions. */
export type TableAllow = {
  /** Download, print or copy the rows. */
  export: boolean;
  /** Change sort, filters, columns and grouping, and add, save or delete views for everyone. */
  editView: boolean;
};

/** What a table asks of a list that lives on the server. */
export type TableQuestion = Pick<TableView, "sort" | "rules" | "conjunction" | "groupBy"> & {
  search: string;
  /** Columns that were given another type, and how to read them (ADR 0071). */
  as?: Record<string, ListForm>;
  /** Only rows whose value in this column does not fit the type it is read as. */
  unfit?: string;
  /** Groups inside each group: rows of one come together too. */
  subGroup?: string | null;
  /** Lines that every row must meet, whatever the view's own filter says: a calendar's month. */
  also?: FilterRule[];
  /** Only these columns are needed, so more rows come at a time: a chart. */
  only?: string[];
  /** More rows at a time, for a calendar or timeline, which shows all of its time at once. */
  many?: boolean;
  /** Where this person is, and the columns that hold moments: a filter means that person's days there. */
  clock?: { zone: string; keys: string[] };
};
/** How many rows match in all. A long list is counted after its rows have come, and null when that failed. */
export type RowTotal = number | null | Promise<number | null>;
export type SourcePage =
  | { ok: true; rows: Record<string, unknown>[]; more: boolean; total: RowTotal }
  | { ok: false; message: string };
/**
 * Where the rest of a long list comes from. With it, search, filter and sort are done by
 * the server over the whole list, and rows arrive as the person scrolls. `data` holds the answer to
 * `asked`. A new object means the rows may have changed, so what is shown is read again.
 */
export type TableSource = {
  asked: TableQuestion;
  more: boolean;
  total: RowTotal;
  /** The columns the server can search, filter and sort. */
  keys: string[];
  read: (question: TableQuestion & { offset: number }) => Promise<SourcePage>;
};

export interface DataTableProps {
  /** Where the rest of a long list comes from. Without it `data` is all there is. */
  source?: TableSource;
  /**
   * Permissions for this table . Module screens must pass it. Without editView the
   * person can switch between the shared views, search, scroll and open rows, nothing else.
   */
  allow?: TableAllow;
  /** The views saved for everyone, in tab order, FIRST_VIEW among them. Without it there are no tabs. */
  views?: SavedView[];
  /** Only with editView: adds, saves, deletes or reorders views for everyone. */
  onViewChange?: (change: ViewChange) => Promise<ViewChangeResult>;
  /** Views the screen defines in code, shown right after the first view. Never sent to onViewChange. */
  builtInViews?: BuiltInView[];
  columns: ColumnDef[];
  data: Record<string, unknown>[];
  onRowClick?: ((row: Record<string, unknown>) => void) | null;
  /** How columns are shown for everyone, by key . */
  looks?: Record<string, ColumnLook>;
  /** Only with the permission: changes one column's name, icon or display for everyone. */
  onLookChange?: (column: string, change: ColumnLookChange) => Promise<LookResult>;
  /** Only with the permission: gives one column another type for everyone, or null for the original (ADR 0071). */
  onTypeChange?: (column: string, type: ColumnType | null) => Promise<LookResult>;
  /** With onTypeChange: columns that only some people may read. Nobody changes their type. */
  restricted?: string[];
  /** ISO code, such as MYR, for a column shown as money. */
  currency?: string;
  onEdit?: (rowId: string, key: string, value: unknown) => Promise<void> | void;
  /** Which column key is the primary clickable title. Gets bold text + click handler. Defaults to first column with type "title", or first column. */
  titleKey?: string;
  viewId?: string;
  /**
   * How a row identifies itself. Selection, React keys and edit callbacks all
   * go through this. Defaults to `row.id` — which the port assumed outright,
   * so a dataset keyed on `uuid` or `sku` silently lost its selection state.
   */
  rowId?: (row: Record<string, unknown>) => string;
  /** extra classes for a row (e.g. a pending row faded with a dashed edge). */
  rowClassName?: (row: Record<string, unknown>) => string | undefined;
  /**
   * Hand this in and the property menu can rename a column and change its
   * type; leave it out and those two rows are not offered, because there
   * would be nowhere to put the result.
   */
  onColumnsChange?: (next: ColumnDef[]) => void;
  /** false keeps rename + icon but hides "Change type" (for columns whose data is fixed by its source). */
  canChangeType?: boolean;
  /** a page with its own search and filters: no search icon, its own filter button and its pane. */
  hideSearch?: boolean;
  filterButton?: { active: boolean; onClick: () => void };
  /** the page's own sort (e.g. the order a server sends them in), behind the table's Sort icon. */
  sortButton?: { active: boolean; onClick: () => void };
  /** told about every change to the toolbar search, so a page can also search the server. */
  onSearchChange?: (q: string) => void;
  below?: ReactNode;
  /** how many there are in all, when only the first ones are loaded. */
  knownTotal?: number;
  /** no sum / average / count row under the table. */
  noTotals?: boolean;
  /** view tabs, drawn at the left of the toolbar. */
  leading?: ReactNode;
  /** the page's parts of the view settings menu (layout Table / Board, its own group-by, card fields). */
  view?: Pick<ViewSettingsProps, "layout" | "group" | "card" | "pickers">;
  /** the layouts this table offers under View settings → Layout (first one opens first). */
  layouts?: Layout[];
  /** Gallery as the library's Catalogue card: picture, chips, ribbon, one action, ticking. Without `layouts` it gives Gallery and Table. */
  catalogue?: CatalogueDef;
  /** how rows look as cards in Board / Gallery / List. */
  cards?: import("./components/Views").CardDef;
  /** group the rows by this column key, set by the page (its own Group by, shared with its board). */
  groupBy?: string | null;
  /** drawn at the right of the toolbar, just before its icons (e.g. the "1 rule" chip). */
  beforeTools?: ReactNode;
  /** the filter to start with, until the person changes it. */
  defaultRules?: FilterRule[];
  loading?: boolean;
  emptyState?: ReactNode;
  searchable?: boolean;
  /**
   * Sprint 4.3 — sticky-pin the first non-actions column to the left so
   * it stays visible when the table scrolls horizontally. Off by default.
   */
  frozenFirstColumn?: boolean;
  /**
   * Section J3 — when set (truthy), the toolbar exposes an "Export CSV"
   * button that downloads the current filtered/sorted/visible row set.
   * String value is used as the download filename prefix (e.g.
   * "supplier-list" → "supplier-list-2026-04-28.csv"). `true` falls back
   * to "export".
   */
  exportable?: boolean | string;
  /**
   * View settings → Import, under Export. Called with the rows read from an Excel / CSV / JSON file or a paste from
   * a spreadsheet, keyed on this table's column keys (the header row is matched to column labels or keys). Add them
   * to your data; when it is not set, Import does not show.
   */
  onImport?: (rows: Record<string, unknown>[]) => void | Promise<void>;
  /**
   * Section J7 — bulk actions. When set, an extra checkbox column is
   * added at the leftmost position. Selecting rows reveals a toolbar
   * action menu. v1 supports bulk-delete; bulk-edit can be added by
   * passing a future `onEdit` member.
   */
  bulkActions?: {
    onDelete?: (rowIds: string[]) => Promise<void> | void;
    /**
     * Asked before a bulk delete runs. Defaults to `window.confirm`, which
     * blocks the tab and looks nothing like the rest of an app — pass your own
     * dialog and return whether the user agreed.
     */
    confirmDelete?: (count: number) => Promise<boolean> | boolean;
  };
}
