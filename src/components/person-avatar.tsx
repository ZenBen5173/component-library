"use client";

import { useState } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

/** Up to two letters: the first and last name's first letter. */
export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

/**
 * A person's photo, or their initials when they have none or it cannot load.
 * The name should stand beside it, so screen readers skip the circle. Small by
 * default; size it with className, for example "size-9 text-xs".
 */
export function PersonAvatar({
  name,
  src,
  className,
}: {
  name: string | null | undefined;
  src?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <Avatar aria-hidden className={cn("size-6 text-[11px]", className)}>
      <AvatarFallback className="text-[length:inherit] font-medium">
        {initials(name)}
      </AvatarFallback>
      {src && failed !== src && (
        // A plain img over the initials: they show until it loads, and stay if it fails.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          decoding="async"
          draggable={false}
          onError={() => setFailed(src)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </Avatar>
  );
}
