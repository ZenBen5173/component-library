/**
 * Import: the other way from export. Reads an Excel (.xlsx), CSV / TSV, or JSON file, or rows pasted from a
 * spreadsheet, and turns them into row objects keyed on the table's columns. A file's header row is matched to
 * each column by its label or key (case and spacing ignored), so a file exported from the table comes back as is;
 * unknown headers are dropped. Numbers become numbers, checkboxes true / false, lists split on ";".
 * No library: .xlsx is a zip, read with the browser's own DecompressionStream.
 */
import type { ColumnDef } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/[\s_\-]+/g, "");

/** CSV or tab-separated text (what a copy from Excel gives) into a grid */
export function parseDelimited(text: string): string[][] {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = first.includes("\t") ? "\t" : first.split(";").length > first.split(",").length ? ";" : ",";
  const out: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"' && cell === "") q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); out.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); out.push(row); }
  return out.filter((r) => r.some((c) => c.trim() !== ""));
}

/* ---- .xlsx: unzip the first sheet and its shared strings ---- */
async function unzip(buf: ArrayBuffer): Promise<Map<string, string>> {
  const v = new DataView(buf), u8 = new Uint8Array(buf), files = new Map<string, string>();
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("Not an Excel file");
  let p = v.getUint32(e + 16, true);
  const n = v.getUint16(e + 10, true), dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    const off = v.getUint32(p + 42, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (!/^xl\/(worksheets\/sheet\d+|sharedStrings|workbook)\.xml$/.test(name) && !/^xl\/_rels\/workbook\.xml\.rels$/.test(name)) continue;
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    const raw = u8.slice(start, start + size);
    const data = method === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    files.set(name, dec.decode(data));
  }
  return files;
}
const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const colIdx = (ref: string) => { let n = 0; for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

export async function parseXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const f = await unzip(buf);
  const doc = (x: string) => new DOMParser().parseFromString(x, "application/xml");
  const shared = [...doc(f.get("xl/sharedStrings.xml") ?? "<sst/>").getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((t) => t.textContent ?? "").join(""));
  const sheet = [...f.keys()].filter((k) => k.startsWith("xl/worksheets/")).sort()[0];
  if (!sheet) throw new Error("No sheet in this file");
  const out: string[][] = [];
  for (const r of doc(f.get(sheet)!).getElementsByTagName("row")) {
    const row: string[] = [];
    for (const c of r.getElementsByTagName("c")) {
      const t = c.getAttribute("t"), vEl = c.getElementsByTagName("v")[0];
      let val = t === "inlineStr" ? [...c.getElementsByTagName("t")].map((x) => x.textContent ?? "").join("") : vEl?.textContent ?? "";
      if (t === "s") val = shared[Number(val)] ?? "";
      else if (t === "b") val = val === "1" ? "true" : "false";
      row[colIdx(c.getAttribute("r") ?? "A")] = unxml(val);
    }
    out.push(Array.from(row, (x) => x ?? ""));
  }
  return out.filter((r) => r.some((c) => c.trim() !== ""));
}

/* ---- grid → rows on the table's columns ---- */
function cast(v: string, c: ColumnDef): unknown {
  const s = v.trim();
  if (s === "") return null;
  const t = c.type as string;
  if (["number", "currency", "percent"].includes(t)) { const n = Number(s.replace(/[^\d.\-eE]/g, "")); return Number.isFinite(n) ? n : s; }
  if (t === "checkbox") return /^(true|yes|y|1|✓|x)$/i.test(s);
  // a select shows labels and stores values: "Production" in the file goes back to "production"
  const opts = (c as { options?: { value: string; label: string }[] }).options;
  const opt = (x: string) => opts?.find((o) => norm(o.label) === norm(x) || norm(o.value) === norm(x))?.value ?? x;
  if (t === "multi_select") return s.split(/\s*[;,]\s*/).filter(Boolean).map(opt);
  if (t === "files") return s.split(/\s*;\s*/).filter(Boolean);
  if (t === "select" || t === "status") return opt(s);
  return s.replace(/^'(?=[=+\-@])/, ""); // undo the export's formula guard
}

export function gridToRows(grid: string[][], columns: ColumnDef[]): { rows: Record<string, unknown>[]; matched: string[] } {
  const [head = [], ...body] = grid;
  const cols = columns.filter((c) => c.type !== "actions");
  const map = head.map((h) => cols.find((c) => norm(c.label) === norm(h) || norm(c.key) === norm(h)));
  const rows = body.map((r) => {
    const o: Record<string, unknown> = {};
    map.forEach((c, i) => { if (c) o[c.key] = cast(r[i] ?? "", c); });
    return o;
  }).filter((o) => Object.values(o).some((x) => x != null && x !== ""));
  return { rows, matched: map.filter(Boolean).map((c) => c!.label) };
}

/** one call for any source: a File (xlsx / csv / tsv / txt / json) or pasted text */
export async function readImport(src: File | string, columns: ColumnDef[]) {
  let grid: string[][];
  if (typeof src === "string") grid = parseDelimited(src);
  else if (/\.xlsx$/i.test(src.name)) grid = await parseXlsx(await src.arrayBuffer());
  else if (/\.json$/i.test(src.name)) {
    const j = JSON.parse(await src.text());
    const arr: Record<string, unknown>[] = Array.isArray(j) ? j : Array.isArray(j?.rows) ? j.rows : [];
    const keys = [...new Set(arr.flatMap((o) => Object.keys(o)))];
    grid = [keys, ...arr.map((o) => keys.map((k) => { const x = o[k]; return x == null ? "" : Array.isArray(x) ? x.join("; ") : typeof x === "object" ? JSON.stringify(x) : String(x); }))];
  } else grid = parseDelimited(await src.text());
  if (grid.length < 2) throw new Error("No rows found");
  const out = gridToRows(grid, columns);
  if (!out.matched.length) throw new Error("No column names matched");
  return out;
}
