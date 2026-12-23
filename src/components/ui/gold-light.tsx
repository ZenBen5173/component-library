"use client";

import { goldRef } from "@/lib/gold-light";

/** Words in gold, lit from the same light as every other gold part. */
export function GoldText({ children }: { children: React.ReactNode }) {
  return (
    <span ref={goldRef} className="gold-text">
      {children}
    </span>
  );
}
