"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MotionConfig as MotionConfigFramer } from "framer-motion";
import { MotionConfig } from "motion/react";

/**
 * Forces reduced motion inside a preview, without anyone touching an OS setting.
 *
 * `reducedMotion="always"` overrides the user's actual preference for this
 * subtree, and the injected stylesheet does the same job for anything animated
 * with plain CSS. Together they reproduce exactly what a visitor with the
 * setting enabled would see.
 */
export function ReducedMotionScope({
  active: forced,
  children,
}: {
  /** Forced on by a caller. Left off, the `?reduce=1` in the URL decides. */
  active?: boolean;
  children: ReactNode;
}) {
  /**
   * The flag is read here rather than handed down from the server.
   *
   * Reading `searchParams` in the page made the whole preview route render on
   * the server for every request — no prerendering, no caching, and on a
   * deployed site a round trip per hover. Nothing else on the page varies by
   * request, so moving this one flag to the browser lets the route be built
   * once.
   *
   * It starts false and is set after mount, never during render: the server
   * has no URL to read, and deciding during render would make the two
   * disagree and cost the page its markup.
   */
  const [fromUrl, setFromUrl] = useState(false);

  useEffect(() => {
    setFromUrl(new URLSearchParams(window.location.search).get("reduce") === "1");
  }, []);

  const active = forced ?? fromUrl;
  // Component-level guards read this flag, so the toggle exercises the same
  // code path a real OS preference would.
  useEffect(() => {
    const root = document.documentElement;
    if (active) root.dataset.reduceMotion = "1";
    else delete root.dataset.reduceMotion;
    return () => {
      delete root.dataset.reduceMotion;
    };
  }, [active]);

  if (!active) {
    return (
      <MotionConfig reducedMotion="user">
        <MotionConfigFramer reducedMotion="user">{children}</MotionConfigFramer>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="always">
      <MotionConfigFramer reducedMotion="always">
        <style>{`
          *, *::before, *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
          }
        `}</style>
        {children}
      </MotionConfigFramer>
    </MotionConfig>
  );
}
