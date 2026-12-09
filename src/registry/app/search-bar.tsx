"use client";

/**
 * @name Search Bar
 * @description One search box for a whole list: last searches, filter suggestions that turn into chips, matching items with a photo and an add button, and an advanced filter that opens inside the same drop-down from the slider icon on the right.
 * @tags search, filter, autocomplete, combobox, chips, app, micro-interaction, must-have
 * @height 640
 * @deps motion, lucide-react, radix-ui
 * @note You own the data: `suggest(q)` gives the quick item matches, `facets(q)` the filter suggestions (picking one calls `pick()` and keeps the rest of the words), `chips` the filters in force (Backspace in an empty box removes the last). Optional `ask(q, signal)` is a slower, fuller search; its answer joins under the quick list 300 ms after typing stops and is aborted when the words change. Pass `advanced.panel` to draw the filter inside the drop-down (it then pushes the page down instead of floating); leave it out and `advanced.toggle` opens your own filter elsewhere. `FilterPane` is the Where / And rule list used here; `Choose` is its searchable picker.
 * @source src/components/ui/search-bar.tsx
 */
import { useState } from "react";
import { FilterPane, SearchBox, type Chip, type Facet, type Hit, type Rule } from "@/components/ui/search-bar";

const ITEMS: (Hit & { brand: string; cat: string })[] = [
  ["NC-1000", "Ridge 28 Daypack", "Northcairn", "Packs", "24"],
  ["NC-1007", "Cirrus 2 Tent", "Tamarisk", "Shelter", "8"],
  ["NC-1014", "Titan Pot 750", "Oxbow", "Cook", "41"],
  ["NC-1021", "Beam 400 Headlamp", "Fellwalk", "Light", "63"],
  ["NC-1028", "Down Quilt −5°", "Northcairn", "Sleep", "5"],
  ["NC-1035", "Summit 45 Pack", "Tamarisk", "Packs", "12"],
  ["NC-1042", "Bivy Lite", "Oxbow", "Shelter", "0"],
  ["NC-1049", "Pocket Stove", "Fellwalk", "Cook", "30"],
  ["NC-1056", "Lantern Mini", "Northcairn", "Light", "17"],
  ["NC-1063", "Trail Mat Air", "Tamarisk", "Sleep", "22"],
].map(([code, desc, brand, cat, n]) => ({ code: code!, desc: desc!, brand: brand!, cat: cat!, stock: `${n} in stock`, photo: "" }));

const BRANDS = [...new Set(ITEMS.map((i) => i.brand))];
const CATS = [...new Set(ITEMS.map((i) => i.cat))];

export default function SearchBarDemo() {
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState(["Headlamp", "Tent", "Northcairn pack"]);
  const [brand, setBrand] = useState("");
  const [cat, setCat] = useState("");
  const [inStock, setInStock] = useState("any");
  const [searched, setSearched] = useState("");

  const fits = (i: (typeof ITEMS)[number]) => (!brand || i.brand === brand) && (!cat || i.cat === cat) && (inStock === "any" || !i.stock.startsWith("0"));
  const match = (i: Hit, words: string) => words.toLowerCase().split(/\s+/).filter(Boolean).every((w) => `${i.desc} ${i.code}`.toLowerCase().includes(w));
  const suggest = (text: string) => (text.trim() ? ITEMS.filter((i) => fits(i) && match(i, text)) : []);

  // a word that names a brand or a category becomes a filter chip; the other words stay typed
  const facets = (text: string): Facet[] => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const out: Facet[] = [];
    for (const w of words) {
      const rest = words.filter((x) => x !== w).join(" ");
      const b = BRANDS.find((x) => x.toLowerCase().startsWith(w.toLowerCase()) && w.length > 1);
      if (b && b !== brand) out.push({ id: "b" + b, label: "Brand", value: b, rest, pick: () => setBrand(b) });
      const c = CATS.find((x) => x.toLowerCase().startsWith(w.toLowerCase()) && w.length > 1);
      if (c && c !== cat) out.push({ id: "c" + c, label: "Category", value: c, rest, pick: () => setCat(c) });
    }
    return out.slice(0, 3);
  };

  const chips: Chip[] = [
    ...(brand ? [{ key: "brand", label: brand, off: () => setBrand("") }] : []),
    ...(cat ? [{ key: "cat", label: cat, off: () => setCat("") }] : []),
  ];

  const rules: Rule[] = [
    { key: "brand", label: "Brand", options: BRANDS.map((b) => [b, b]), value: brand, neutral: "", set: setBrand },
    { key: "cat", label: "Category", options: CATS.map((c) => [c, c]), value: cat, neutral: "", set: setCat },
    { key: "stock", label: "Stock", options: [["any", "Any"], ["in", "In stock"]], value: inStock, neutral: "any", set: setInStock },
  ];
  const ruleCount = rules.filter((r) => r.value !== r.neutral).length;
  const clear = () => {
    setBrand("");
    setCat("");
    setInStock("any");
  };

  const results = ITEMS.filter((i) => fits(i) && (!searched || match(i, searched)));

  return (
    <div className="min-h-[640px] bg-neutral-100 p-6 pt-14 dark:bg-background">
      <div className="mx-auto w-full max-w-2xl">
        <SearchBox
          q={q}
          recent={recent}
          loading={false}
          suggest={suggest}
          facets={facets}
          chips={chips}
          onQ={setQ}
          onSearch={() => {
            setSearched(q);
            if (q.trim()) setRecent((r) => [q.trim(), ...r.filter((x) => x !== q.trim())].slice(0, 8));
          }}
          onAdd={() => {}}
          placeholder="Search gear"
          advanced={{
            open: false,
            on: ruleCount > 0,
            toggle: () => {},
            panel: () => <FilterPane rules={rules} onClear={clear} err="" />,
          }}
        />
        <p className="px-1 pb-2 pt-5 text-xs text-muted-foreground">
          {results.length} items{searched ? ` for “${searched}”` : ""}
        </p>
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {results.map((i) => (
            <li key={i.code} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{i.desc}</span>
              <span className="font-mono text-xs text-muted-foreground">{i.code}</span>
              <span className="w-24 text-right text-xs text-muted-foreground tabular-nums">{i.stock}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
