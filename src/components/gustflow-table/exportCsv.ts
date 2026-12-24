/**
 * Section J3 — CSV export from a DataTable's processed rows.
 *
 * Pure helper. Takes the post-filter rows + the visible columns, returns
 * a CSV string. Uses RFC 4180 escaping (double-quoted fields, doubled-up
 * quotes inside, CRLF line endings). Triggers a browser download via
 * Blob + anchor click.
 */

import type { ColumnDef } from "./types";

/** Coerce any cell value to a CSV-safe string. */
function csvCell(value: unknown): string {
  if (value == null) return "";
  // Date / Date-like ISO string → leave as-is. Arrays → comma-join.
  // Objects with `name` / `label` (e.g. relation values) → use that.
  if (Array.isArray(value)) {
    return value.map((v) => csvCell(v)).join("; ");
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.name === "string") return obj.name;
    if (typeof obj.label === "string") return obj.label;
    if (typeof obj.title === "string") return obj.title;
    return JSON.stringify(value);
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

/** RFC 4180 escape: wrap in quotes, double up internal quotes. */
function escapeCsv(s: string): string {
  if (s == null) return "";
  // a text starting like a formula would run when the file is opened in Excel: a leading quote keeps it text
  // Phone numbers (+44 20 …) start with "+" too, but cannot run, so they are left alone.
  s = formulaGuard(s);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** A leading quote on text that starts like a formula, so a spreadsheet keeps it as text. */
function formulaGuard(s: string): string {
  return FORMULA_START.test(s) && Number.isNaN(Number(s)) && !/^\+[\d\s()-]+$/.test(s)
    ? "'" + s
    : s;
}
/** OWASP's list. A spreadsheet reads the full-width signs the same in some languages. */
const FORMULA_START = /^[=+\-@\t\r\n＝＋－＠]/;

/**
 * Build the CSV string for the given rows + column list.
 * Header row uses `column.label`; cell values come from `row[column.key]`.
 */
export function buildCsv(rows: Record<string, unknown>[], columns: ColumnDef[]): string {
  const header = columns.map((c) => escapeCsv(c.label)).join(",");
  // What the cell shows, not what it stores: a select's label rather than its
  // value, and an ID with its prefix — the stored "0042" is "DEP-0042" on screen.
  const shown = columns.map((c) => {
    const labels = new Map((c.options ?? []).map((o) => [o.value, o.label]));
    return (value: unknown): string => {
      if (c.type === "id" && c.idPrefix && value != null && value !== "")
        return `${c.idPrefix}${value}`;
      if (!labels.size) return csvCell(value);
      const parts = Array.isArray(value)
        ? value.map(String)
        : typeof value === "string" && value.includes(",")
          ? value.split(",").map((p) => p.trim())
          : null;
      if (parts) return parts.map((p) => labels.get(p) ?? p).join("; ");
      return labels.get(String(value ?? "")) ?? csvCell(value);
    };
  });
  const body = rows
    .map((row) => columns.map((c, i) => escapeCsv(shown[i]!(row[c.key]))).join(","))
    .join("\r\n");
  return `${header}\r\n${body}`;
}

/**
 * Trigger a browser download of the given rows as a CSV file. Filename
 * defaults to `<tableName>-<YYYY-MM-DD>.csv`.
 */
export function downloadCsv(
  rows: Record<string, unknown>[],
  columns: ColumnDef[],
  tableName: string = "export",
): void {
  const csv = buildCsv(rows, columns);
  // The byte-order mark is how Excel knows the file is UTF-8; without it "£" and "×" arrive garbled.
  const blob = new Blob(["﻿", csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const date = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${tableName}-${date}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoke after a tick — some browsers need the URL alive briefly.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- more formats (View settings → Export) ---------- */

/** the same cells the CSV gets, as a grid of plain text (header first) */
function grid(rows: Record<string, unknown>[], columns: ColumnDef[]): string[][] {
  const csv = buildCsv(rows, columns);
  // parse back the CSV we just built, so every format shows exactly the same text
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i]!;
    if (q) {
      if (ch === '"' && csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && csv[i + 1] === "\n") {
      row.push(cell);
      out.push(row);
      row = [];
      cell = "";
      i++;
    } else cell += ch;
  }
  row.push(cell);
  out.push(row);
  // the formula guard is for CSV only; the other formats store text as text
  return out.map((r) =>
    r.map((c) => (c[0] === "'" && FORMULA_START.test(c.slice(1)) ? c.slice(1) : c)),
  );
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const stamp = () => new Date().toISOString().slice(0, 10);
const xml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

/* a real .xlsx is a zip of a few XML files; stored (not compressed) so no library is needed */
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zip(files: [string, string][]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const dir: Uint8Array[] = [];
  let off = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name);
    const d = enc.encode(text);
    const crc = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint32(14, crc, true);
    h.setUint32(18, d.length, true);
    h.setUint32(22, d.length, true);
    h.setUint16(26, n.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, d.length, true);
    c.setUint32(24, d.length, true);
    c.setUint16(28, n.length, true);
    c.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), n, d);
    dir.push(new Uint8Array(c.buffer), n);
    off += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, files.length, true);
  e.setUint16(10, files.length, true);
  e.setUint32(12, size, true);
  e.setUint32(16, off, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)] as BlobPart[], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
const colName = (i: number) => {
  let s = "";
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};

/** Excel file: numbers stay numbers, header row bold and frozen */
export function downloadXlsx(
  rows: Record<string, unknown>[],
  columns: ColumnDef[],
  tableName = "export",
) {
  const g = grid(rows, columns);
  const numeric = columns.map((c) => ["number", "currency", "percent"].includes(c.type as string));
  const sheet = g
    .map(
      (r, y) =>
        `<row r="${y + 1}">${r
          .map((v, x) => {
            const ref = `${colName(x)}${y + 1}`;
            if (y > 0 && numeric[x] && v !== "" && Number.isFinite(Number(v)))
              return `<c r="${ref}"><v>${Number(v)}</v></c>`;
            return `<c r="${ref}" t="inlineStr"${y === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
          })
          .join("")}</row>`,
    )
    .join("");
  const widths = (g[0] ?? []).map((_, x) =>
    Math.min(60, Math.max(8, ...g.slice(0, 200).map((r) => (r[x] ?? "").length + 2))),
  );
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  save(
    zip([
      [
        "[Content_Types].xml",
        `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
      ],
      [
        "_rels/.rels",
        `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ],
      [
        "xl/workbook.xml",
        `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(tableName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ],
      [
        "xl/_rels/workbook.xml.rels",
        `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      ],
      [
        "xl/styles.xml",
        `${X}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      ],
      [
        "xl/worksheets/sheet1.xml",
        `${X}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${sheet}</sheetData></worksheet>`,
      ],
    ]),
    `${tableName}-${stamp()}.xlsx`,
  );
}

/** JSON file (for other systems) */
export function downloadJson(
  rows: Record<string, unknown>[],
  columns: ColumnDef[],
  tableName = "export",
) {
  const [head = [], ...body] = grid(rows, columns);
  const list = body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
  save(
    new Blob([JSON.stringify(list, null, 2)], { type: "application/json" }),
    `${tableName}-${stamp()}.json`,
  );
}

/** copies the rows as tab-separated text: pastes straight into Excel, Sheets or WhatsApp */
export async function copyRows(rows: Record<string, unknown>[], columns: ColumnDef[]) {
  // pasted into a spreadsheet a cell is read like a CSV cell, so the formula guard stays, and a cell
  // that starts with a quote (LibreOffice skips spaces before it) is quoted, or they would take the
  // quote off and read what is behind it
  const cell = (c: string) => {
    const s = formulaGuard(c).replace(/[\t\r\n]+/g, " ");
    return /^\s*"/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = grid(rows, columns)
    .map((r) => r.map(cell).join("\t"))
    .join("\n");
  await navigator.clipboard.writeText(text);
}

/** a clean printable sheet; the browser's print box saves it as PDF */
export function printRows(
  rows: Record<string, unknown>[],
  columns: ColumnDef[],
  tableName = "export",
) {
  const [head = [], ...body] = grid(rows, columns);
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${xml(tableName)} ${stamp()}</title><style>
    body{font:12px system-ui,sans-serif;margin:16px;color:#111}h1{font-size:16px;margin:0 0 8px}
    table{border-collapse:collapse;width:100%}th,td{border:1px solid #ccc;padding:4px 6px;text-align:left;vertical-align:top}
    th{background:#f2f2f2}tr{break-inside:avoid}@page{size:landscape;margin:12mm}</style></head><body>
    <h1>${xml(tableName)} · ${stamp()} · ${body.length} rows</h1><table><thead><tr>${head.map((h) => `<th>${xml(h)}</th>`).join("")}</tr></thead>
    <tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${xml(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></body></html>`;
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  const d = f.contentDocument!;
  d.open();
  d.write(html);
  d.close();
  setTimeout(() => {
    f.contentWindow!.focus();
    f.contentWindow!.print();
    setTimeout(() => f.remove(), 1000);
  }, 50);
}
