/** About one screen. What comes after it is not seen coming in, so it is simply there. */
const FIRST_SCREEN = 12;

/** Written out, because Tailwind only makes the classes it can read. */
const FROM = {
  below: "motion-safe:slide-in-from-bottom-2",
  left: "motion-safe:slide-in-from-left-1.5",
  /** Out of a blur. For a few words, not for a list. */
  blur: "motion-safe:slide-in-from-bottom-2 motion-safe:blur-in-[4px]",
};

/**
 * Rows or cards that come in one after the other, for the element's `className` and `style`. The browser
 * does it by itself: the same with `motion` keeps a phone busy for a tenth of a second on a long list.
 * Times are in milliseconds.
 */
export function enter(
  i: number,
  { from = "below", wait = 0, step = 30, ms = 300 }: EnterOptions = {},
) {
  if (i >= FIRST_SCREEN) return {};
  return {
    className: `motion-safe:animate-in motion-safe:fade-in-0 motion-safe:fill-mode-backwards motion-safe:ease-expressive ${FROM[from]}`,
    style: { animationDelay: `${wait + i * step}ms`, animationDuration: `${ms}ms` },
  };
}
type EnterOptions = { from?: keyof typeof FROM; wait?: number; step?: number; ms?: number };
