import { useMemo } from "react";
import { toString } from "./columnTypes";
import { converterOf, formOf, isBlank } from "./convert";
import type { Row } from "./rows";
import type { ColumnDef, DataTableProps, TableSource, TypePreview } from "./types";

const EXAMPLES = 5;
/** More choices than this is not a list to pick from. */
const MOST_CHOICES = 100;

/** The row a page gave, for a row whose cells were converted. */
const GIVEN = new WeakMap<Row, Row>();
export const givenRow = (row: Row): Row => GIVEN.get(row) ?? row;

/** The choices of a column that became a select, from the rows that are here. */
function choicesOf(rows: Row[], key: string): ColumnDef["options"] {
  const found = new Set<string>();
  for (const row of rows) {
    for (const v of [row[key]].flat()) if (!isBlank(v)) found.add(toString(v));
    if (found.size > MOST_CHOICES) return undefined;
  }
  return [...found]
    .sort(new Intl.Collator("en", { numeric: true }).compare)
    .map((value) => ({ value, label: value }));
}

type PageParts = Pick<
  DataTableProps,
  "rowClassName" | "onRowClick" | "cards" | "catalogue" | "rowId"
>;

/**
 * Rows and columns with every given type worked in (ADR 0071), so sorting, filters, groups, totals and
 * downloads all see the new values. Whatever the page itself draws or opens still gets its own row.
 */
export function useConversions(
  columns: ColumnDef[],
  data: Row[],
  source: TableSource | undefined,
): {
  columns: ColumnDef[];
  data: Row[];
  source: TableSource | undefined;
} {
  const parts = useMemo(
    () =>
      columns.flatMap((c) => {
        const read = converterOf(c);
        return read ? [{ key: c.key, read }] : [];
      }),
    [columns],
  );
  const rows = useMemo(() => {
    if (!parts.length) return (given: Row[]) => given;
    return (given: Row[]) =>
      given.map((row) => {
        const next = { ...row };
        for (const { key, read } of parts) next[key] = read(row[key]);
        GIVEN.set(next, row);
        return next;
      });
  }, [parts]);
  const converted = useMemo(() => rows(data), [rows, data]);

  const seen = useMemo(() => {
    if (!columns.some((c) => c.from)) return columns;
    return columns.map((c): ColumnDef => {
      if (!c.from) {
        const { renderCell, button, actions } = c;
        return {
          ...c,
          ...(renderCell && { renderCell: (v, row) => renderCell(v, givenRow(row)) }),
          ...(button && {
            button: { ...button, onClick: (row: Row) => button.onClick(givenRow(row)) },
          }),
          ...(actions && {
            actions: actions.map((a) => ({
              ...a,
              onClick: (row: Row) => a.onClick(givenRow(row)),
              ...(a.show && { show: (row: Row) => a.show!(givenRow(row)) }),
            })),
          }),
        };
      }
      return {
        ...c,
        ...(!source &&
          (c.type === "select" || c.type === "multi_select") && {
            options: choicesOf(converted, c.key),
          }),
        ...(formOf(c) && {
          unfit: (row: Row) => {
            const old = givenRow(row)[c.key];
            return row[c.key] == null && !isBlank(old) ? toString(old) : undefined;
          },
        }),
      };
    });
  }, [columns, converted, source]);

  const asked = useMemo<TableSource | undefined>(
    () =>
      source && parts.length
        ? {
            ...source,
            read: async (question) => {
              const page = await source.read(question);
              return page.ok ? { ...page, rows: rows(page.rows) } : page;
            },
          }
        : source,
    [source, parts, rows],
  );
  return { columns: seen, data: converted, source: asked };
}

/** The page's own functions, handed the row it gave. */
export function withGivenRows({
  rowClassName,
  onRowClick,
  cards,
  catalogue,
  rowId,
}: PageParts): PageParts {
  const on = <A, R>(fn: ((row: A) => R) | undefined) =>
    fn && ((row: A) => fn(givenRow(row as Row) as A));
  return {
    rowClassName: on(rowClassName),
    onRowClick: onRowClick && on(onRowClick),
    rowId: on(rowId),
    cards: cards && {
      ...cards,
      image: on(cards.image),
      subtitle: on(cards.subtitle),
      alert: on(cards.alert),
      render: cards.render && ((row, shown) => cards.render!(givenRow(row), shown)),
    },
    catalogue: catalogue && {
      ...catalogue,
      image: (row) => catalogue.image(givenRow(row)),
      subtitle: on(catalogue.subtitle),
      chips: on(catalogue.chips),
      ribbon: on(catalogue.ribbon),
      action: catalogue.action && {
        ...catalogue.action,
        onClick: (row) => catalogue.action!.onClick(givenRow(row)),
      },
    },
  };
}

/** Counts what would not fit, before anything changes. On a long list the database counts every row. */
export async function previewType(
  to: ColumnDef,
  data: Row[],
  source: TableSource | undefined,
): Promise<TypePreview> {
  const read = converterOf(to);
  const { key } = to;
  if (!source) {
    const filled = data.filter((row) => !isBlank(givenRow(row)[key]));
    const unfit = read ? filled.filter((row) => read(givenRow(row)[key]) === null) : [];
    return {
      ok: true,
      filled: filled.length,
      unfit: unfit.length,
      examples: [...new Set(unfit.map((row) => toString(givenRow(row)[key])))].slice(0, EXAMPLES),
    };
  }
  const form = formOf(to);
  const nothing = { search: "", sort: [], rules: [], conjunction: "and" as const, groupBy: null };
  const [filled, unfit] = await Promise.all([
    source.read({
      ...nothing,
      // A checkbox always has a value.
      rules:
        to.from?.type === "checkbox" || to.from?.type === "boolean"
          ? []
          : [{ id: "filled", key, op: "is_not_empty", value: "" }],
      offset: 0,
    }),
    form ? source.read({ ...nothing, as: { [key]: form }, unfit: key, offset: 0 }) : null,
  ]);
  if (!filled.ok) return filled;
  if (unfit && !unfit.ok) return unfit;
  const [filledTotal, unfitTotal] = await Promise.all([filled.total, unfit?.total ?? null]);
  // Fewer than there are would read as "all of them fit".
  if ((filled.more && filledTotal === null) || (unfit?.more && unfitTotal === null))
    return { ok: false, message: "The values could not be counted. Please try again." };
  return {
    ok: true,
    filled: filledTotal ?? filled.rows.length,
    unfit: unfitTotal ?? unfit?.rows.length ?? 0,
    examples: [...new Set((unfit?.rows ?? []).map((row) => toString(givenRow(row)[key])))].slice(
      0,
      EXAMPLES,
    ),
  };
}
