import { prefersReducedMotion } from "@/lib/reduced-motion";

/**
 * The light on every gold part. There is one light for the whole screen. It follows the
 * mouse slowly, and each gold part shows it from its own angle through --gold-x and --gold-y, which
 * the gold classes in globals.css read. Without a mouse, or with reduced motion, those keep their
 * CSS value: a still light from the top left. Nothing runs once the light has come to rest.
 */
export type Angle = { x: number; y: number };
/** Where the light is, and how much of it comes from the mouse (0 is the still light, 1 the mouse). */
export type Light = { x: number; y: number; on: number };

/** The still light. Keep the same as the initial values of --gold-x and --gold-y in globals.css. */
export const REST: Angle = { x: -0.55, y: -0.55 };
/** How far away the light feels, in px. Larger turns less as the mouse passes over a part. */
const DEPTH = 520;
/** Time constant of each of the two smoothing steps, in ms. */
const SMOOTH = 320;
/** A slow or first frame counts as at most this long, so the light never jumps to catch up. */
const LONGEST_FRAME = 50;

/** One smoothing step. The result does not depend on how many frames the time is cut into. */
export function ease(from: Light, to: Light, ms: number): Light {
  const k = 1 - Math.exp(-ms / SMOOTH);
  return {
    x: from.x + (to.x - from.x) * k,
    y: from.y + (to.y - from.y) * k,
    on: from.on + (to.on - from.on) * k,
  };
}

/** The angle a part centred on (cx, cy) sees the light from. It has no jump, also right on the part. */
export function angle(light: Light, cx: number, cy: number): Angle {
  const vx = (light.x - cx) / DEPTH;
  const vy = (light.y - cy) / DEPTH;
  const n = Math.sqrt(1 + vx * vx + vy * vy);
  return {
    x: REST.x + (vx / n - REST.x) * light.on,
    y: REST.y + (vy / n - REST.y) * light.on,
  };
}

const OFF: Light = { x: 0, y: 0, on: 0 };
const parts = new Set<HTMLElement>();
let target = OFF;
// Two steps in a row: the light also starts and stops gently, not only slows down.
let middle = OFF;
let light = OFF;
let frame = 0;
let last = 0;

const near = (a: Light, b: Light) =>
  Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.on - b.on) < 0.002;

function paint(els: Iterable<HTMLElement>) {
  // read every place first, then write, so the browser lays the page out at most once
  const next: [HTMLElement, Angle][] = [];
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > window.innerHeight) continue;
    next.push([el, angle(light, r.left + r.width / 2, r.top + r.height / 2)]);
  }
  for (const [el, a] of next) {
    el.style.setProperty("--gold-x", a.x.toFixed(3));
    el.style.setProperty("--gold-y", a.y.toFixed(3));
  }
}

function tick(now: number) {
  const ms = Math.min(now - last, LONGEST_FRAME);
  last = now;
  middle = ease(middle, target, ms);
  light = ease(light, middle, ms);
  const done = near(middle, target) && near(light, target);
  if (done) middle = light = target;
  paint(parts);
  frame = done ? 0 : requestAnimationFrame(tick);
}

function wake() {
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function onMove(e: PointerEvent) {
  if (e.pointerType !== "mouse") return;
  if (prefersReducedMotion()) {
    if (light.on || target.on) {
      target = middle = light = OFF;
      wake();
    }
    return;
  }
  // coming from the still light: start where the mouse is and only turn the light up
  if (!light.on) middle = light = { x: e.clientX, y: e.clientY, on: 0 };
  target = { x: e.clientX, y: e.clientY, on: 1 };
  wake();
}

function onLeave() {
  target = { ...target, on: 0 };
  wake();
}

/** Scrolling moves the parts under a light that stands still. */
function onScroll() {
  if (light.on) wake();
}

function listen(on: boolean) {
  const root = document.documentElement;
  if (on) {
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    root.addEventListener("pointerleave", onLeave);
    return;
  }
  window.removeEventListener("pointermove", onMove);
  window.removeEventListener("scroll", onScroll, { capture: true });
  root.removeEventListener("pointerleave", onLeave);
  cancelAnimationFrame(frame);
  frame = 0;
  target = middle = light = OFF;
}

/**
 * Pass as `ref` to an element with a gold class (`gold-fill`, `gold-text`, `gold-mark` or `gold-rim`). A part
 * that appears later starts in the light as it is now.
 */
export function goldRef(el: HTMLElement | null) {
  if (!el) return;
  parts.add(el);
  if (parts.size === 1) listen(true);
  if (light.on) paint([el]);
  return () => {
    parts.delete(el);
    el.style.removeProperty("--gold-x");
    el.style.removeProperty("--gold-y");
    if (!parts.size) listen(false);
  };
}
