/**
 * One small route per registry entry, for `npm run dev` only.
 *
 * `/preview/[category]/[slug]` reaches its component through an import built
 * at runtime, so the bundler compiles every entry — all of them, three.js and
 * both animation libraries included — to serve one. On a 16GB laptop that was
 * a minute of compiling and about 2.4GB of memory for the first preview,
 * which is what made the machine lag.
 *
 * A static segment wins over a dynamic one, so a page at
 * `src/app/preview/(dev)/app/data-table/page.tsx` answers
 * `/preview/app/data-table` and imports only that entry. Dev compiles routes
 * on demand, so only what is opened gets built. The `(dev)` group is
 * git-ignored and rebuilt at every start; a file added to or removed from
 * src/registry while the server runs gets its route within a moment.
 *
 * Nothing here runs for `next build`: deployed, the dynamic route serves every
 * entry, as before.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const REGISTRY = path.join(ROOT, "src", "registry");
const OUT = path.join(ROOT, "src", "app", "preview", "(dev)");
// Same rule as getCategories() in src/lib/registry.ts.
const isEntry = (f) => /\.tsx?$/.test(f) && !f.startsWith("_");
const SAFE = /^[a-z0-9-]+$/i;

function page(category, slug) {
  return `// Made by scripts/preview-routes.mjs for \`npm run dev\` — not committed, rebuilt at every start.
import { ReducedMotionScope } from "@/components/gallery/reduced-motion-scope";
import Component from "@/registry/${category}/${slug}";

export default function Preview() {
  return (
    <ReducedMotionScope>
      <Component />
    </ReducedMotionScope>
  );
}
`;
}

function wanted() {
  const out = new Map();
  for (const category of fs.readdirSync(REGISTRY, { withFileTypes: true })) {
    if (!category.isDirectory() || !SAFE.test(category.name)) continue;
    for (const file of fs.readdirSync(path.join(REGISTRY, category.name))) {
      if (!isEntry(file)) continue;
      const slug = file.replace(/\.tsx?$/, "");
      if (SAFE.test(slug)) out.set(`${category.name}/${slug}`, page(category.name, slug));
    }
  }
  return out;
}

/** Brings the (dev) folder in line with src/registry, touching only what changed. */
export function syncPreviewRoutes() {
  const want = wanted();
  fs.mkdirSync(OUT, { recursive: true });
  let changed = 0;

  for (const [key, body] of want) {
    const file = path.join(OUT, key, "page.tsx");
    let current = null;
    try {
      current = fs.readFileSync(file, "utf8");
    } catch {
      /* new entry */
    }
    // Rewriting an unchanged file would make the bundler recompile it.
    if (current === body) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
    changed += 1;
  }

  for (const category of fs.readdirSync(OUT, { withFileTypes: true })) {
    if (!category.isDirectory()) continue;
    const dir = path.join(OUT, category.name);
    for (const slug of fs.readdirSync(dir)) {
      if (want.has(`${category.name}/${slug}`)) continue;
      fs.rmSync(path.join(dir, slug), { recursive: true, force: true });
      changed += 1;
    }
    if (fs.readdirSync(dir).length === 0) fs.rmSync(dir, { recursive: true, force: true });
  }
  return { entries: want.size, changed };
}

/** Re-syncs when files are added to or removed from src/registry. Returns a stop function. */
export function watchPreviewRoutes() {
  let timer = null;
  const watcher = fs.watch(REGISTRY, { recursive: true }, (_event, name) => {
    // Edits to an entry's contents need nothing here; only its existence matters.
    if (name && !/\.tsx?$/.test(String(name))) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        const { changed } = syncPreviewRoutes();
        if (changed) console.log(`[dev] preview routes updated (${changed})`);
      } catch (err) {
        console.log(`[dev] could not update preview routes: ${err.message}`);
      }
    }, 300);
  });
  return () => {
    clearTimeout(timer);
    watcher.close();
  };
}
