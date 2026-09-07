import { notFound } from "next/navigation";
import { ReducedMotionScope } from "@/components/gallery/reduced-motion-scope";
import { loadComponent } from "@/lib/load-component";
import { getAllEntries, getEntry } from "@/lib/registry";

/**
 * Built once, at build time, rather than on every request.
 *
 * This used to be `force-dynamic` so a component dropped into src/registry
 * appeared without restarting — which is an authoring need. Deployed, the set
 * of components is fixed the moment the site is built, so re-reading the
 * folder per request bought nothing and cost a server round trip on every
 * hover in the gallery. `npm run dev` renders on every request regardless, so
 * dropping a file in still works there.
 *
 * `dynamicParams` stays on its default, so a slug that was not in the build —
 * a component that is git-ignored locally — still renders on demand.
 */
export async function generateStaticParams() {
  const entries = await getAllEntries();
  return entries.map((e) => ({ category: e.category, slug: e.slug }));
}

/** Bare render of a single registry component — this is what the iframe loads. */
export default async function PreviewPage({
  params,
}: {
  params: Promise<{ category: string; slug: string }>;
}) {
  const { category, slug } = await params;
  const entry = await getEntry(category, slug);
  if (!entry) notFound();

  const Component = await loadComponent(category, slug);

  if (!Component) {
    return (
      <div className="grid min-h-dvh place-items-center p-8 text-center">
        <div>
          <p className="text-sm font-medium">Nothing to render.</p>
          <p className="mt-2 max-w-sm text-xs leading-relaxed text-g-dim">
            <code className="font-mono">{entry.file}</code> has no default
            export, or it threw while loading. Check the terminal for the error.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ReducedMotionScope>
      <Component />
    </ReducedMotionScope>
  );
}
