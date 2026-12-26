/** About one screen. What comes after it is not seen coming in, so it is simply there. */
const FIRST_SCREEN = 12;

/**
 * Rows or cards that come in one after the other, for the element's `className` and `style`. The browser
 * does it by itself: the same with `motion` keeps a phone busy for a tenth of a second on a long list.
 */
export function enter(i: number) {
  if (i >= FIRST_SCREEN) return {};
  return {
    className:
      "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-backwards",
    style: { animationDelay: `${i * 30}ms`, animationDuration: "300ms" },
  };
}
