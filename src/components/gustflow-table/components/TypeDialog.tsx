"use client";

import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useSteadyCallback } from "../useDataTable";
import type { ColumnDef, TypePreview } from "../types";
import { TYPE_META } from "../column-icons";

const n = (count: number) => count.toLocaleString("en");
const FAILED = "The values could not be counted. Please try again.";

/** What another type does to a column, before it is changed for everyone (ADR 0071). */
export function TypeDialog({
  column,
  views,
  preview,
  onConfirm,
  onClose,
}: {
  /** The column under the new type. */
  column: ColumnDef;
  /** Views that filter or add up in a way the new type has no answer to. */
  views: string[];
  preview: () => Promise<TypePreview>;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [found, setFound] = useState<TypePreview | null>(null);
  const count = useSteadyCallback(preview);
  useEffect(() => {
    let gone = false;
    void count()
      .catch(() => ({ ok: false as const, message: FAILED }))
      .then((result) => {
        if (!gone) setFound(result);
      });
    return () => {
      gone = true;
    };
  }, [count]);
  const from = TYPE_META[column.from!.type]!.label;
  const to = TYPE_META[column.type]!.label;
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Change {column.label} from {from} to {to}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            It changes for everyone who uses this table. The old values are kept, so you can go back
            at any time.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3 text-sm" aria-live="polite">
          {!found && <p className="text-muted-foreground">Counting the values</p>}
          {found && !found.ok && (
            <p role="alert" className="text-destructive">
              {found.message}
            </p>
          )}
          {found?.ok && (
            <p>
              {found.unfit === 0
                ? `All ${n(found.filled)} values fit.`
                : `${n(found.filled - found.unfit)} of ${n(found.filled)} values fit. The other ${n(found.unfit)} will say “Does not fit”, with the old value on hover.`}
            </p>
          )}
          {found?.ok && found.examples.length > 0 && (
            <ul aria-label="Values that do not fit" className="flex flex-wrap gap-1.5">
              {found.examples.map((e) => (
                <li key={e} className="max-w-full truncate rounded bg-muted px-1.5 py-0.5 text-xs">
                  {e}
                </li>
              ))}
            </ul>
          )}
          {views.length > 0 && (
            <p>
              Some filters or totals on this column stop working in {views.join(", ")} until the
              type is changed back.
            </p>
          )}
          <p className="text-muted-foreground">
            Forms still ask for {from.toLowerCase()}, so a new value can also not fit.
          </p>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button disabled={!found?.ok} onClick={onConfirm}>
            Change type
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
