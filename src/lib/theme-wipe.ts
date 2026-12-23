import { WIPE } from "@/lib/motion";
import { prefersReducedMotion } from "@/lib/reduced-motion";

let latest: ViewTransition | undefined;

/**
 * Reveals a theme change as a circle growing out of the button that triggered
 * it, using the View Transitions API.
 *
 * Shared by the gallery's toggle and the one registry entries use, so the two
 * cannot drift. Callers pass a `commit` that performs the theme change —
 * wrapped in flushSync by the caller if it is React state, since
 * startViewTransition snapshots the DOM as soon as its callback resolves.
 */
export function wipeTheme(origin: HTMLElement | null, commit: () => void) {
  if (!origin || typeof document === "undefined") return commit();
  if (!document.startViewTransition || prefersReducedMotion()) return commit();

  const box = origin.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  // Turns on the rules in globals.css for this transition only: no browser cross-fade over
  // the circle, and no part fading its own colour later than the page around it.
  document.documentElement.dataset.vtWipe = "";

  const transition = document.startViewTransition(commit);
  latest = transition;
  // While the circle runs, the browser gives every click to the page root. End the circle and pass
  // the click on, so nothing is lost: a second click on the switch turns the theme back.
  const onClick = (e: MouseEvent) => {
    if (e.target !== document.documentElement) return;
    transition.skipTransition();
    void transition.finished.then(() => {
      const el = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>(
          "a, button, input, textarea, select, label, [role], [tabindex]",
        );
      el?.focus();
      el?.click();
    });
  };
  document.addEventListener("click", onClick);
  transition.finished.finally(() => {
    document.removeEventListener("click", onClick);
    // a second click ends the first wipe early, and the second still needs the rules
    if (latest === transition) delete document.documentElement.dataset.vtWipe;
  });

  // A skipped transition rejects `ready` — the browser skips it whenever the
  // document is hidden. The theme has already changed by then, so there is
  // nothing to recover, but an uncaught rejection would surface as an error.
  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: WIPE.duration * 1000,
          easing: `cubic-bezier(${WIPE.ease.join(",")})`,
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {});
}
