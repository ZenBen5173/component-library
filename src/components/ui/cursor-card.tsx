"use client";

import dynamic from "next/dynamic";
import React, { useState } from "react";
import { Slot } from "radix-ui";
import { Nothing, orElse } from "@/lib/later";
import { cn } from "@/lib/utils";

// The card brings `motion` along, so it comes when somebody points at something that has one.
const FollowCard = dynamic(
  () =>
    orElse(
      import("./follow-card").then((m) => m.FollowCard),
      Nothing,
    ),
  {
    loading: () => null,
  },
);

export interface CursorCardProps {
  children: React.ReactNode;
  /** The picture in the card. Optional when `preview` supplies its own. */
  image?: string;
  description?: string;
  href?: string;
  className?: string;
  /**
   * Replaces the image-and-caption card entirely. For anything that is not a
   * photograph — a file that has no thumbnail, a row of stats, a definition.
   */
  preview?: React.ReactNode;
  /**
   * Render the trigger as the child element rather than wrapping it in the
   * component's own styled anchor. Without this the caller inherits an anchor
   * with an orange hover, which is right for prose and wrong everywhere else.
   */
  asChild?: boolean;
}

export function CursorCard({
  children,
  image,
  description,
  href = "#",
  className,
  preview,
  asChild,
}: CursorCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [used, setUsed] = useState(false);
  const [at, setAt] = useState({ x: 0, y: 0 });

  const triggerProps = {
    onMouseEnter: () => {
      setUsed(true);
      setIsHovered(true);
    },
    onMouseLeave: () => setIsHovered(false),
    onMouseMove: (e: React.MouseEvent) => setAt({ x: e.clientX, y: e.clientY }),
  };

  return (
    <>
      {asChild ? (
        <Slot.Root {...triggerProps}>{children}</Slot.Root>
      ) : (
        <a
          href={href}
          className={cn(
            "relative inline-block font-bold text-neutral-900 dark:text-neutral-100 transition-colors",
            "hover:bg-orange-100 dark:hover:bg-orange-900/40 rounded px-1 -mx-1",
            className,
          )}
          {...triggerProps}
        >
          {children}
        </a>
      )}

      {used && (
        <FollowCard at={at} open={isHovered}>
          {preview ?? (
            <>
              {image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="" className="w-full h-auto rounded-md mb-3 object-cover" />
              )}
              {description && (
                <p className="text-sm text-neutral-600 dark:text-neutral-400 m-0 leading-relaxed">
                  {description}
                </p>
              )}
            </>
          )}
        </FollowCard>
      )}
    </>
  );
}

export default CursorCard;
