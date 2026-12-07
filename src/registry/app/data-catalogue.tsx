"use client";

/**
 * @name Data Catalogue
 * @description The Data Table with a Catalogue view: the same rows as picture cards, switched from tabs on the toolbar — search, filters, sort and paging carry across.
 * @tags table, catalogue, cards, grid, products, data, app
 * @height 900
 * @deps @tanstack/react-virtual, @dnd-kit/core, @dnd-kit/sortable, date-fns
 * @note Pass `catalogue` to the Data Table and it gains Catalogue / Table tabs at the left of its toolbar; the underline slides between them and the choice is remembered per `viewId` (applied after mount, so the server's HTML still matches). A card is a picture, a name, an optional subtitle, up to a few `fields` (column keys, drawn by the same cell renderers as the table, so a select is still a coloured tag), `chips` coloured ok / warn / bad, an optional corner `ribbon` that slides open to its word on hover or tap, and one `action` that rises in on hover and ticks when pressed. Cards enter staggered, capped at the first dozen so a long page doesn't trail; hovered, a card lifts, its picture zooms slightly and a soft glow follows the pointer through CSS variables, so moving costs no render. With `bulkActions` a checkbox appears on the picture on hover. Cards are not grouped: a group set in the table is ignored here, and the pager stays. On touch screens the action and checkbox show all the time. Pictures that fail to load fall back to a placeholder. Based on the Catalogue view of an internal stock page.
 * @source src/components/gustflow-table/components/CatalogueGrid.tsx
 * @source src/components/gustflow-table/DataTable.tsx
 */
import { useState } from "react";
import { ShoppingBag } from "lucide-react";
import { DataTable } from "@/components/gustflow-table/DataTable";
import type { CatalogueDef, ColumnDef } from "@/components/gustflow-table/types";

const COLUMNS: ColumnDef[] = [
  { key: "name", label: "Product", type: "title", sortable: true, filterable: true, width: 240, grow: true },
  { key: "category", label: "Category", type: "select", sortable: true, filterable: true, width: 140,
    options: [
      { value: "packs", label: "Packs" },
      { value: "shelter", label: "Shelter" },
      { value: "cook", label: "Cook" },
      { value: "light", label: "Light" },
      { value: "sleep", label: "Sleep" },
    ] },
  { key: "brand", label: "Brand", type: "text", sortable: true, filterable: true, width: 140 },
  { key: "price", label: "Price (£)", type: "number", icon: "tag", sortable: true, filterable: true, width: 120 },
  { key: "stock", label: "In stock", type: "number", icon: "package", sortable: true, filterable: true, aggregate: "sum", width: 120 },
  { key: "incoming", label: "On order", type: "number", icon: "truck", sortable: true, width: 120 },
  { key: "weight", label: "Weight (g)", type: "number", sortable: true, width: 130 },
  { key: "sku", label: "SKU", type: "text", sortable: true, filterable: true, width: 130 },
  { key: "updated", label: "Updated", type: "date", sortable: true, filterable: true, width: 150 },
];

const NAMES: Record<string, string[]> = {
  packs: ["Ridge 28 Daypack", "Summit 45 Pack", "Trail Sling", "Hauler 60 Duffel"],
  shelter: ["Cirrus 2 Tent", "Bivy Lite", "Tarp 3×3", "Dome 4 Tent"],
  cook: ["Titan Pot 750", "Pocket Stove", "Spork Duo", "Kettle 1L"],
  light: ["Beam 400 Headlamp", "Lantern Mini", "Glow Sticks ×6", "Beam 900 Headlamp"],
  sleep: ["Down Quilt −5°", "Air Pad Regular", "Pillow Pump", "Liner Silk"],
};
const CATS = Object.keys(NAMES);
const BRANDS = ["Northcairn", "Fellwalk", "Oxbow", "Tamarisk"];

/**
 * Sixty deterministic products. Pictures come from picsum by a fixed seed, so
 * every load draws the same image for the same row.
 */
const DATA = Array.from({ length: 60 }, (_, i) => {
  const category = CATS[i % CATS.length]!;
  const name = NAMES[category]![Math.floor(i / CATS.length) % 4]!;
  const stock = [24, 0, 7, 3, 0, 48, 12, 1][i % 8]!;
  return {
    id: `p-${i + 1}`,
    name: i >= 20 ? `${name} ${["Mk II", "Pro", "Ultra"][Math.floor(i / 20) - 1]}` : name,
    category,
    brand: BRANDS[(i * 3) % BRANDS.length],
    price: 12 + ((i * 37) % 280),
    stock,
    incoming: stock === 0 && i % 3 !== 0 ? 20 : stock < 4 ? 10 : 0,
    weight: 80 + ((i * 53) % 1900),
    sku: `NC-${String(1000 + i * 7)}`,
    updated: new Date(Date.UTC(2026, 10, 1 + (i % 28))).toISOString(),
    photo: `https://picsum.photos/seed/catalogue-${i + 3}/480/360`,
    clearance: i % 9 === 4,
  };
});

const CATALOGUE: Omit<CatalogueDef, "action"> = {
  image: (row) => row.photo as string,
  subtitle: (row) => `${row.brand} · ${row.sku}`,
  fields: ["category", "price"],
  chips: (row) => {
    const stock = row.stock as number;
    const incoming = row.incoming as number;
    const chips: ReturnType<NonNullable<CatalogueDef["chips"]>> = [];
    chips.push(
      stock === 0
        ? { label: incoming ? "None now" : "Sold out", tone: incoming ? "warn" : "bad" }
        : { label: `${stock} in stock`, tone: stock < 4 ? "warn" : "ok" },
    );
    if (incoming) chips.push({ label: `+${incoming} due`, tone: "neutral", title: "On order from the supplier" });
    return chips;
  },
  ribbon: (row) => (row.clearance ? { text: "Clearance" } : undefined),
};

export default function DataCatalogueDemo() {
  const [rows, setRows] = useState(DATA);
  const [basket, setBasket] = useState(0);

  return (
    <div className="min-h-[900px] bg-background p-6 text-foreground">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold">Gear</h2>
        <span className="text-sm tabular-nums text-muted-foreground">{basket} in basket</span>
      </div>
      <DataTable
        columns={COLUMNS}
        data={rows}
        viewId="registry-catalogue"
        catalogue={{
          ...CATALOGUE,
          action: { label: "Add", doneLabel: "Added", icon: <ShoppingBag className="size-3.5" />, onClick: () => setBasket((n) => n + 1) },
        }}
        rowClassName={(row) => ((row.stock as number) === 0 && !(row.incoming as number) ? "opacity-60" : undefined)}
        pageSize={24}
        paginated
        searchable
        exportable="gear"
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
