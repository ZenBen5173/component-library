import { useLayoutEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { xOfDay, type Frame } from "./timeline";

/**
 * Moves a timeline from how it was to how it is (ADR 0075): bars, bands and the lines of the days slide to
 * their new place, new ones come in from where they were in time, and old ones fade on their way out.
 *
 * React has already put everything in its new place when this runs. It compares that with the last time and
 * plays the difference in the browser, so nothing is drawn by React while it moves. A second click halfway
 * goes on from where things are at that moment.
 */

const MOVE = { duration: 360, easing: "cubic-bezier(0.32, 0.72, 0, 1)" };
const ENTER = { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };
const LEAVE = { duration: 140, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };

type Item = {
  el: HTMLElement;
  parent: HTMLElement;
  kind: string;
  /** Where it stands, and how wide the bar itself is, once nothing moves. */
  x: number;
  y: number;
  w: number;
  /** The day it belongs to, to know where it was or will be when it is not on screen. */
  day: string;
  bar: HTMLElement | null;
  words: HTMLElement | null;
};
/** Every band and where it stands, also those too far down to be drawn. */
type Bands = { key: string; top: number }[];
type Shot = { items: Map<string, Item>; bands: Bands; frame: Frame; height: number };

const px = (v: string) => parseFloat(v) || 0;

/** Read from the styles that React wrote, so the browser does not have to lay anything out for it. */
function look(root: HTMLElement) {
  const items = new Map<string, Item>();
  for (const el of root.querySelectorAll<HTMLElement>("[data-glide]")) {
    if (el.closest("[data-leaving]")) continue;
    const bar = el.querySelector<HTMLElement>(":scope > [data-bar]");
    items.set(`${el.dataset.glide} ${el.dataset.key}`, {
      el,
      parent: el.parentElement!,
      kind: el.dataset.glide!,
      x: px(el.style.left) + px(bar?.style.left ?? ""),
      y: px(el.style.top),
      w: px(bar?.style.width ?? ""),
      day: el.dataset.day ?? "",
      bar,
      words: el.querySelector<HTMLElement>(":scope > [data-words]"),
    });
  }
  return items;
}

const slide = (x: number, y: number) => `translate(${x}px, ${y}px)`;

export function useGlide(
  root: RefObject<HTMLElement | null>,
  content: RefObject<HTMLElement | null>,
  /** A new `bands` is a change to play. `drawn` says which lines are on screen: scrolling plays nothing. */
  { bands, frame, height, drawn }: { bands: Bands; frame: Frame; height: number; drawn: string },
) {
  const last = useRef<Shot | null>(null);
  const running = useRef(new Map<HTMLElement, Animation>());

  useLayoutEffect(() => {
    if (!root.current || !content.current) return;
    const before = last.current;
    const items = look(root.current);
    last.current = { items, bands, frame, height };
    // A screen that changes its size is not something to play.
    if (!before || before.bands === bands || before.frame.room !== frame.room) return;

    const still = prefersReducedMotion();
    const inTime = before.frame.from !== frame.from || before.frame.days !== frame.days;
    const topIn = (list: Bands, key: string) =>
      list.find((band) => `band ${band.key}` === key)?.top;
    const near = (x: number) => Math.max(-frame.room, Math.min(frame.room, x));
    // Nothing comes from further than the edge of the box, or it would race past. Unless the box has to
    // scroll up because it got shorter: then everything moves along with that.
    const { scrollTop, clientHeight } = root.current;
    const far = scrollTop > height - clientHeight ? Infinity : clientHeight;
    const close = (y: number) => Math.max(-far, Math.min(far, y));
    // Both ends are named. Left open, the end would follow the next change and make the bar jump.
    const play = (el: HTMLElement, from: Keyframe, to: Keyframe) => {
      const a = el.animate([from, to], MOVE);
      running.current.set(el, a);
      a.onfinish = a.oncancel = () => {
        if (running.current.get(el) === a) running.current.delete(el);
      };
    };

    // First only reading: where is everything right now, also when it is still on its way?
    const shift = (el: HTMLElement | null) => {
      if (!el || !running.current.has(el)) return { x: 0, y: 0 };
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return { x: m.m41, y: m.m42 };
    };
    const size = (el: HTMLElement, rest: number) =>
      running.current.has(el) ? px(getComputedStyle(el).width) : rest;
    const plays: (() => void)[] = [];

    const box = content.current;
    const wasHigh = running.current.has(box) ? px(getComputedStyle(box).height) : before.height;
    if (!still && Math.abs(wasHigh - height) > 1)
      plays.push(() => play(box, { height: `${wasHigh}px` }, { height: `${height}px` }));

    for (const [key, now] of items) {
      const old = before.items.get(key);
      if (!old || old.el !== now.el) {
        const x = inTime && now.day ? near(xOfDay(before.frame, now.day) - xOfDay(frame, now.day)) : 0; // prettier-ignore
        // A band that was too far down to be drawn comes from there.
        const was = now.kind === "band" ? topIn(before.bands, key) : undefined;
        const y = was !== undefined ? close(was - now.y) : !inTime && now.kind === "bar" ? -6 : 0;
        plays.push(() => {
          if (!still && (x || y))
            play(now.el, { transform: slide(x, y) }, { transform: slide(0, 0) });
          now.el.animate([{ opacity: 0 }, {}], ENTER);
        });
        continue;
      }
      if (still) continue;
      const at = shift(now.el);
      const x = old.x + at.x - now.x;
      const y = close(old.y + at.y - now.y);
      if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5)
        plays.push(() => play(now.el, { transform: slide(x, y) }, { transform: slide(0, 0) }));
      else if (at.x || at.y) plays.push(() => running.current.get(now.el)?.cancel());

      if (!now.bar || !old.w || !now.w) continue;
      const { bar, words } = now;
      const wide = size(bar, old.w);
      if (Math.abs(wide - now.w) > 0.5)
        plays.push(() => play(bar, { width: `${wide}px` }, { width: `${now.w}px` }));
      if (!words) continue;
      if (words !== old.words) plays.push(() => words.animate([{ opacity: 0 }, {}], ENTER));
      else if (words.dataset.words === "right" && Math.abs(wide - now.w) > 0.5)
        plays.push(() =>
          play(words, { transform: slide(wide - now.w, 0) }, { transform: slide(0, 0) }),
        );
    }

    // What is gone comes back for a moment, out of everybody's way, to fade where it was.
    for (const [key, old] of before.items) {
      if (items.has(key) || old.el.isConnected || !old.parent.isConnected) continue;
      const x =
        inTime && old.day ? near(xOfDay(frame, old.day) - xOfDay(before.frame, old.day)) : 0;
      const goes = old.kind === "band" ? topIn(bands, key) : undefined;
      const y = goes === undefined ? 0 : close(goes - old.y);
      plays.push(() => {
        const { el } = old;
        el.dataset.leaving = "";
        el.inert = true;
        el.ariaHidden = "true";
        el.style.pointerEvents = "none";
        for (const e of [el, ...el.querySelectorAll("[data-row-id], [data-today]")]) {
          e.removeAttribute("data-row-id");
          e.removeAttribute("data-today");
        }
        old.parent.append(el);
        const gone = el.animate([{}, { opacity: 0 }], { ...LEAVE, fill: "forwards" });
        if (!still && (x || y)) el.animate([{}, { transform: slide(x, y) }], MOVE);
        gone.onfinish = gone.oncancel = () => el.remove();
      });
    }
    for (const go of plays) go();
  }, [root, content, bands, frame, height, drawn]);
}
