"use client";

import { createContext, type ReactNode } from "react";
import type { ColumnDef, ColumnLook, ColumnType, Display } from "./types";
import { COLUMN_TYPE_REGISTRY, toString } from "./columnTypes";
import { targetsOf, whyFixed } from "./convert";

/**
 * How a column is shown, on top of what the code says : its name, its icon and the way a
 * value is drawn. The value itself, and everything that sorts, filters or adds it up, stays the same.
 */

/** The company's currency, for a column shown as money. */
export const Currency = createContext<string | undefined>(undefined);

const NUMBERS: Display[] = ["plain", "money", "percent", "bar"];
const WORDS: Display[] = ["plain", "link", "email", "phone"];

/** The ways this column can be drawn: only those that fit the values it holds. */
export function displaysOf(column: Pick<ColumnDef, "type" | "displays">): Display[] {
  const all =
    column.type === "number"
      ? NUMBERS
      : ["text", "url", "email", "phone"].includes(column.type)
        ? WORDS
        : [];
  return column.displays ? all.filter((d) => column.displays!.includes(d)) : all;
}

/** Only a web address becomes a link: not javascript:, and not one with a name before its host. */
function isWebAddress(text: string): boolean {
  if (!/^https?:\/\//i.test(text) || !URL.canParse(text)) return false;
  const { username, password } = new URL(text);
  return !username && !password;
}

export const DISPLAY_META: Record<Display, { label: string; icon: string; as: string }> = {
  plain: { label: "Plain", icon: "align-left", as: "it is" },
  money: { label: "Money", icon: "banknote", as: "money" },
  percent: { label: "Percent", icon: "percent", as: "a percent" },
  bar: { label: "Bar", icon: "chart-bar", as: "a bar" },
  link: { label: "Link", icon: "link", as: "a link" },
  email: { label: "Email", icon: "at-sign", as: "an email address" },
  phone: { label: "Phone", icon: "phone", as: "a phone number" },
};

/**
 * The column under the type it was given (ADR 0071). A type that no longer fits what the column holds,
 * because the code changed, is left out. What the code draws, adds up or edits belongs to its own type.
 */
function withType(c: ColumnDef, type: ColumnType | undefined, isTitle: boolean): ColumnDef {
  return !type || !targetsOf(c).includes(type) || whyFixed(c, isTitle, false) ? c : asType(c, type);
}

/** A column of the code, read and shown as another type. */
export function asType(c: ColumnDef, type: ColumnType): ColumnDef {
  return {
    key: c.key,
    label: c.label,
    icon: c.icon,
    type,
    from: c,
    hidden: c.hidden,
    width: c.width,
    grow: c.grow,
    sortable: c.sortable,
    filterable: c.filterable,
    aggregate: type === "number" ? c.aggregate : undefined,
    editable: false,
  };
}

/** The columns as people see them. `own` keeps the code's name, for downloads. */
export function applyLooks(
  columns: ColumnDef[],
  looks: Record<string, ColumnLook> | undefined,
  titleKey?: string,
): ColumnDef[] {
  if (!looks || Object.keys(looks).length === 0) return columns;
  return columns.map((coded) => {
    const look = Object.hasOwn(looks, coded.key) ? looks[coded.key] : undefined;
    if (!look) return coded;
    const c = withType(coded, look.type, coded.key === titleKey);
    // A display that no longer fits, because the code changed the type, is left out. The title
    // opens the record, so it is never drawn as something else.
    const display =
      look.display && c.key !== titleKey && displaysOf(c).includes(look.display)
        ? look.display
        : undefined;
    return {
      ...c,
      label: look.label ?? c.label,
      icon: look.icon ?? c.icon,
      ownLabel: c.label,
      ...(display ? { display, barFull: look.full, shownAs: undefined } : {}),
    };
  });
}

const BLANK = <span className="text-[var(--muted-foreground)]">—</span>;
const number = (n: number, options?: Intl.NumberFormatOptions) =>
  n.toLocaleString("en", { maximumFractionDigits: 2, ...options });

/** A value drawn the way someone picked. */
export function drawAs(column: ColumnDef, value: unknown, currency?: string): ReactNode {
  const text = toString(value).trim();
  if (!text) return BLANK;
  switch (column.display) {
    case "link":
      return isWebAddress(text) ? (
        <span title={text}>{COLUMN_TYPE_REGISTRY.url.renderCell(text, {})}</span>
      ) : (
        text
      );
    case "email":
      return /^[^\s@?&%,;:<>"#]+@[^\s@?&%,;:<>"#]+$/.test(text)
        ? COLUMN_TYPE_REGISTRY.email.renderCell(text, {})
        : text;
    case "phone":
      return /^[+\d][\d\s()./-]*$/.test(text)
        ? COLUMN_TYPE_REGISTRY.phone.renderCell(text, {})
        : text;
  }
  const n = Number(text);
  if (column.type !== "number" || !Number.isFinite(n)) return text;
  switch (column.display) {
    case "money": {
      const two = { minimumFractionDigits: 2 };
      return number(
        n,
        currency ? { ...two, style: "currency", currency, currencyDisplay: "narrowSymbol" } : two,
      );
    }
    case "percent":
      return `${number(n)}%`;
    case "bar": {
      const part = Math.min(1, Math.max(0, n / (column.barFull ?? 100)));
      return (
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-2 min-w-8 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full rounded-full bg-gold-solid"
              style={{ width: `${part * 100}%` }}
            />
          </span>
          <span className="shrink-0 tabular-nums">{number(n)}</span>
        </span>
      );
    }
    default:
      return number(n);
  }
}
