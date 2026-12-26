"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useMotionValue, useSpring } from "motion/react";
import { cn } from "@/lib/utils";

const FOLLOW = { damping: 25, stiffness: 300 };

/** The card of CursorCard, which trails the pointer. */
export function FollowCard({
  at,
  open,
  children,
}: {
  at: { x: number; y: number };
  open: boolean;
  children: ReactNode;
}) {
  // Centered under the pointer: the card is 240 wide.
  const x = useMotionValue(at.x - 120);
  const y = useMotionValue(at.y + 20);
  const springX = useSpring(x, FOLLOW);
  const springY = useSpring(y, FOLLOW);
  useEffect(() => {
    x.set(at.x - 120);
    y.set(at.y + 20);
  }, [at, x, y]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.8 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          style={{ x: springX, y: springY }}
          className={cn(
            "fixed top-0 left-0 pointer-events-none z-50 w-[240px]",
            "bg-white dark:bg-neutral-900 p-3 shadow-2xl rounded-xl border border-neutral-200 dark:border-neutral-800",
          )}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
