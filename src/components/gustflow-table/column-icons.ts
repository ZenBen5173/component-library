import { DISPLAY_META } from "./looks";
import type { ColumnDef } from "./types";

/**
 * Each type's icon, as a lucide *name* rather than a component.
 *
 * Names, because every icon in the menu and in the headings is rendered
 * through AnimatedLucide — which loads by name. Holding components here meant
 * a column with a chosen icon animated and a column relying on its type's
 * default did not, which is the inconsistency that showed.
 */
export const TYPE_META: Record<string, { label: string; icon: string }> = {
  text: { label: "Text", icon: "align-left" },
  number: { label: "Number", icon: "hash" },
  select: { label: "Select", icon: "circle-chevron-down" },
  multi_select: { label: "Multi-select", icon: "list" },
  status: { label: "Status", icon: "circle-dashed" },
  date: { label: "Date", icon: "calendar-days" },
  person: { label: "Person", icon: "users" },
  files: { label: "Files & media", icon: "paperclip" },
  checkbox: { label: "Checkbox", icon: "square-check" },
  url: { label: "URL", icon: "link" },
  email: { label: "Email", icon: "at-sign" },
  phone: { label: "Phone", icon: "phone" },
  created_time: { label: "Created time", icon: "clock" },
  created_by: { label: "Created by", icon: "circle-user" },
  last_edited_time: { label: "Last edited time", icon: "clock" },
  last_edited_by: { label: "Last edited by", icon: "circle-user" },
  button: { label: "Button", icon: "mouse-pointer-click" },
  place: { label: "Place", icon: "map-pin" },
  id: { label: "ID", icon: "id-card" },
  // The older names, so a column declared before these existed still shows
  // something sensible at the top of its menu.
  title: { label: "Text", icon: "align-left" },
  boolean: { label: "Checkbox", icon: "square-check" },
  badge: { label: "Select", icon: "circle-chevron-down" },
  department: { label: "Multi-select", icon: "list" },
  record: { label: "Text", icon: "align-left" },
  priority: { label: "Select", icon: "circle-chevron-down" },
  role: { label: "Select", icon: "circle-chevron-down" },
  actions: { label: "Actions", icon: "mouse-pointer-click" },
};

/** The icon a column shows: the one it was given, else its type's. */
export function columnIconName(column: { type: string; icon?: string }): string {
  return column.icon || (TYPE_META[column.type]?.icon ?? "align-left");
}

/** The column's type in words, with how it is drawn when that is not the usual way. */
export function columnTypeName(column: Pick<ColumnDef, "type" | "shownAs" | "display">): string {
  const name = TYPE_META[column.type]?.label ?? "Text";
  const as =
    column.display === "plain"
      ? undefined
      : column.display
        ? DISPLAY_META[column.display].as
        : column.shownAs;
  return as ? `${name}, shown as ${as}` : name;
}
