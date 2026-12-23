// Builds public/r/<slug>.json for every committed gallery entry, so anyone can
// install one with: npx shadcn@latest add https://<site>/r/<slug>.json
//
// Only files tracked by git are shipped. Untracked files are the ones we may not
// redistribute (see .gitignore and CREDITS.md); an entry that needs one is skipped.
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "public", "r");
const HOMEPAGE = "https://component-library-rho.vercel.app";

// On Vercel the checkout may have no .git, but it only holds committed files
// anyway, so every file on disk counts as tracked there.
function listTracked() {
  try {
    return execSync("git ls-files", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\n")
      .filter(Boolean);
  } catch {
    return readdirSync("src", { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile())
      .map((d) => path.posix.join(d.parentPath ?? d.path, d.name).replaceAll("\\", "/"));
  }
}
const tracked = new Set(listTracked());
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const knownDeps = { ...pkg.dependencies, ...pkg.devDependencies };
// Every React/Next app already has these.
const IMPLIED = new Set(["react", "react-dom", "next"]);

const EXTS = ["", ".tsx", ".ts", ".jsx", ".js", "/index.tsx", "/index.ts", "/index.js"];

function resolveLocal(spec, fromFile) {
  let base;
  if (spec.startsWith("@/")) base = path.posix.join("src", spec.slice(2));
  else if (spec.startsWith(".")) base = path.posix.join(path.posix.dirname(fromFile), spec);
  else return null;
  for (const ext of EXTS) {
    const p = base + ext;
    if (existsSync(p) && !p.endsWith("/") && tracked.has(p)) return { path: p };
    if (existsSync(p) && !tracked.has(p) && ext !== "" ) return { untracked: p };
  }
  if (existsSync(base) && !tracked.has(base)) return { untracked: base };
  return { missing: base };
}

function packageName(spec) {
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

const IMPORT_RE = /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g;

// Everything ships as a plain file. Typed files (registry:ui and friends) get
// rewritten on install to match the user's shadcn style, and the default Base UI
// style turns Radix `asChild` into `render`, which breaks these components.
function fileType() {
  return "registry:file";
}

function meta(src, tag) {
  return [...src.matchAll(new RegExp(`^\\s*\\*\\s*@${tag}\\s+(.+)$`, "gm"))].map((m) => m[1].trim());
}

function collect(entry, slug) {
  const files = new Map(); // repo path -> target
  const deps = new Set();
  const registryDeps = new Set();
  const problems = [];
  const queue = [entry];
  const src = readFileSync(entry, "utf8");
  for (const s of meta(src, "source")) queue.push(s);
  for (const d of meta(src, "deps").flatMap((l) => l.split(","))) {
    const name = d.trim();
    if (name) deps.add(name);
  }
  while (queue.length) {
    const file = queue.shift();
    if (files.has(file)) continue;
    if (!tracked.has(file)) {
      problems.push(`not committed: ${file}`);
      continue;
    }
    // The gallery entry is the component itself; give it the slug as its file name.
    const target = file === entry ? `components/${slug}.tsx` : file.replace(/^src\//, "");
    files.set(file, target);
    if (!/\.(tsx?|jsx?)$/.test(file)) continue;
    const code = readFileSync(file, "utf8");
    for (const m of code.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (spec === "@/lib/utils") {
        registryDeps.add("utils"); // shadcn's own cn() helper, every shadcn app has it
        continue;
      }
      if (spec.startsWith("@/") || spec.startsWith(".")) {
        const r = resolveLocal(spec, file);
        if (r.path) queue.push(r.path);
        else if (r.untracked) problems.push(`not committed: ${r.untracked}`);
        else problems.push(`unresolved: ${spec} in ${file}`);
      } else if (!spec.startsWith("node:")) {
        const name = packageName(spec);
        if (!IMPLIED.has(name) && knownDeps[name]) deps.add(name);
      }
    }
  }
  return { files, deps, registryDeps, problems, src };
}

// The gold tokens and classes, and the rules for the theme circle, live in globals.css. An entry that
// uses them would draw nothing, or fade over its own circle, in an app without them, so they go along.
const globals = postcss.parse(readFileSync("src/app/globals.css", "utf8"));
const GOLD_TOKEN = /^--(gold|on-gold)/;

function toObject(node) {
  const out = {};
  for (const n of node.nodes) {
    if (n.type === "decl") out[n.prop] = n.value + (n.important ? " !important" : "");
    else if (n.type === "rule") out[n.selector] = toObject(n);
    else if (n.type === "atrule") out[`@${n.name} ${n.params}`] = n.nodes ? toObject(n) : {};
  }
  return out;
}

const goldVars = { theme: {}, light: {}, dark: {} };
for (const n of globals.nodes) {
  const mode = n.selector === ":root" ? "light" : n.selector === ".dark" ? "dark" : null;
  if (mode)
    n.walkDecls(GOLD_TOKEN, (d) => void (goldVars[mode][d.prop.slice(2)] = d.value));
  if (n.type === "atrule" && n.name === "theme")
    n.walkDecls(/^--color-(gold|on-gold)/, (d) => void (goldVars.theme[d.prop.slice(2)] = d.value));
}

const goldCss = {};
const wipeCss = {};
let inGold = false;
for (const n of globals.nodes) {
  if (n.type === "comment" && n.text.startsWith("gold:")) inGold = n.text.startsWith("gold:start");
  else if (inGold && n.type === "atrule") goldCss[`@${n.name} ${n.params}`] = toObject(n);
  else if (n.type === "rule" && n.selector.includes("data-vt-wipe"))
    wipeCss[n.selector.replace(/\s+/g, " ")] = toObject(n);
}

/** The styles an entry needs beyond stock shadcn, judged by what its files mention. */
function styles(code) {
  const gold = /\b(gold-(solid|fill|mark|rim|text|shape)|text-gold|on-gold)\b/.test(code);
  const wipe = code.includes("vtWipe");
  if (!gold && !wipe) return {};
  return {
    ...(gold && { cssVars: goldVars }),
    css: { ...(gold && goldCss), ...(wipe && wipeCss) },
  };
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const entries = [...tracked]
  .filter((f) => /^src\/registry\/[^/]+\/[^/]+\.tsx$/.test(f))
  .sort();

const index = [];
const skipped = [];
for (const entry of entries) {
  const category = entry.split("/")[2];
  const slug = path.basename(entry, ".tsx");
  const { files, deps, registryDeps, problems, src } = collect(entry, slug);
  if (problems.length) {
    skipped.push({ slug, problems });
    continue;
  }
  const title = meta(src, "name")[0] ?? slug;
  const description = meta(src, "description")[0] ?? "";
  const item = {
    $schema: "https://ui.shadcn.com/schema/registry-item.json",
    name: slug,
    type: "registry:block",
    title,
    description,
    categories: [category],
    dependencies: [...deps].sort().map((d) => (knownDeps[d] ? `${d}@${knownDeps[d]}` : d)),
    // Untyped packages need their @types too, or the user's typecheck fails.
    devDependencies: [...deps]
      .map((d) => `@types/${d.replace(/^@([^/]+)\//, "$1__")}`)
      .filter((t) => knownDeps[t])
      .sort()
      .map((t) => `${t}@${knownDeps[t]}`),
    registryDependencies: [...registryDeps],
    files: [...files].map(([p, target]) => ({
      path: p,
      type: fileType(p),
      target,
      // Images in public/ can't travel inside JSON, so point them at the live site.
      content: readFileSync(p, "utf8").replace(/(["'`])\/(animated-footer\/)/g, `$1${HOMEPAGE}/$2`),
    })),
  };
  Object.assign(item, styles(item.files.map((f) => f.content).join("\n")));
  writeFileSync(path.join(OUT, `${slug}.json`), JSON.stringify(item, null, 2));
  index.push({ name: slug, type: item.type, title, description, categories: [category] });
}

writeFileSync(
  path.join(OUT, "registry.json"),
  JSON.stringify(
    {
      $schema: "https://ui.shadcn.com/schema/registry.json",
      name: "component-library",
      homepage: HOMEPAGE,
      items: index,
    },
    null,
    2,
  ),
);

console.log(`registry: ${index.length} installable, ${skipped.length} skipped`);
for (const s of skipped) console.log(`  skip ${s.slug}: ${s.problems.join("; ")}`);
