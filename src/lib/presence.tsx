"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "./utils";

/** Calls `then` when the element's own animations are over, at once when it has none. */
function useWhenDone<T extends HTMLElement>(waiting: boolean, then: () => void) {
  const ref = useRef<T>(null);
  const next = useRef(then);
  useLayoutEffect(() => {
    next.current = then;
  });
  useLayoutEffect(() => {
    if (!waiting) return;
    let on = true;
    const runs = ref.current?.getAnimations?.() ?? [];
    void Promise.allSettled(runs.map((a) => a.finished)).then(() => on && next.current());
    return () => {
      on = false;
    };
  }, [waiting]);
  return ref;
}

/**
 * Something that comes and goes with the browser's own animations: `enter` is the class for coming in, and
 * `leave` for going out, after which it is taken off the page. What is there from the start does not come
 * in, unless `first` says how. Use it instead of AnimatePresence on what every page draws: `motion` keeps a
 * phone busy while a page starts.
 */
export function Present({
  show,
  enter,
  leave,
  first,
  as: Tag = "div",
  className,
  children,
  ...rest
}: {
  show: boolean;
  enter: string;
  leave: string;
  first?: string;
  as?: "div" | "span" | "li";
  children?: ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "children">) {
  const [here, setHere] = useState(show);
  const [came, setCame] = useState(first);
  if (show && !here) {
    setHere(true);
    setCame(enter);
  }
  const ref = useWhenDone<HTMLElement>(!show && here, () => setHere(false));
  if (!here) return null;
  return (
    <Tag {...rest} ref={ref as never} className={cn(className, show ? came : leave)}>
      {children}
    </Tag>
  );
}

/** One thing in the place of another: the old one goes out, then the new one comes in. */
export function Swap<K extends string>({
  id,
  enter,
  leave,
  className,
  children,
}: {
  id: K;
  enter: string;
  leave: string;
  className?: string;
  /** Draws the one with this id, which is the old one until it has gone. */
  children: (id: K) => ReactNode;
}) {
  const [shown, setShown] = useState(id);
  const [comes, setComes] = useState(false);
  const ref = useWhenDone<HTMLSpanElement>(id !== shown, () => {
    setComes(true);
    setShown(id);
  });
  return (
    <span ref={ref} key={shown} className={cn(className, id === shown ? comes && enter : leave)}>
      {children(shown)}
    </span>
  );
}
