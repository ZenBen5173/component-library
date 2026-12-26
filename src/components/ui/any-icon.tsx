"use client";

import type { LucideProps } from "lucide-react";
import { DynamicIcon, iconNames, type IconName } from "lucide-react/dynamic";

/** A saved icon may be gone from a later version of the icon set. */
const KNOWN = new Set<string>(iconNames);

/** Any lucide icon by its name. Loaded only by a page that shows one (animated-lucide.tsx). */
export default function AnyIcon({ name, ...rest }: LucideProps & { name: IconName }) {
  return <DynamicIcon name={KNOWN.has(name) ? name : "align-left"} {...(rest as object)} />;
}
