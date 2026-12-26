"use client";

import { useEffect, type ComponentType } from "react";
import { toast } from "sonner";

const TEXT = "This part did not load. Check your connection, then reload the page.";

/** In place of a part that could not be fetched. The rest of the page goes on. */
export function NotLoaded() {
  return (
    <p role="alert" className="p-4 text-sm text-muted-foreground">
      {TEXT}
    </p>
  );
}

/** The same for a dialog, which has no place of its own on the page. Says so each time it is opened. */
export function DialogNotLoaded({
  open = true,
  onOpenChange,
  onClose,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    toast.error(TEXT, { id: "not-loaded" });
    onOpenChange?.(false);
    onClose?.();
  }, [open, onOpenChange, onClose]);
  return null;
}

/** For decoration: without it nothing is missing. */
export const Nothing = () => null;

/**
 * A part that is loaded later, inside `dynamic` or `lazy`. On a weak line, or after an update while the
 * page was open, its file cannot be fetched. Without this, that error would replace the whole page.
 */
export function orElse<P>(
  part: Promise<ComponentType<P>>,
  other: ComponentType<P> | ComponentType<object>,
): Promise<ComponentType<P>> {
  return part.catch((error: unknown) => {
    // On the server the file is always there, so an error is a fault in the code.
    if (typeof window === "undefined") throw error;
    return other as ComponentType<P>;
  });
}
