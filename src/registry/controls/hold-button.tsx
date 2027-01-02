"use client";

/**
 * @name Hold Button
 * @description Button for a step that cannot be taken back: held for a second while it fills, or pressed twice with a key or a screen reader.
 * @tags button, confirm, hold, destructive, form, app, micro-interaction, must-have
 * @height 480
 * @note Letting go, sliding off or Escape stops it, and a press that is too short says what to do without the button changing its size. Holding a key needs timing that not everybody has (WCAG 2.1.1), so keys and screen readers press twice, with no time limit. It confirms what was on the screen when the hold began, even if the page changes meanwhile. With reduced motion it fills in four still steps. Not for Save or Next.
 * @source src/components/ui/hold-button.tsx
 */
import { useState } from "react";
import { Send, Trash2 } from "lucide-react";
import { HoldButton } from "@/components/ui/hold-button";

export default function HoldButtonDemo() {
  const [last, setLast] = useState<string | null>(null);

  return (
    <div className="flex min-h-[480px] flex-col items-center justify-center gap-8 bg-background p-10 text-foreground">
      <div className="text-center">
        <h2 className="font-display text-xl font-semibold tracking-tight">
          Invoice 1042
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          Once it is sent, it cannot be changed.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <HoldButton onConfirm={() => setLast("Invoice sent")}>
          <Send />
          Send the invoice
        </HoldButton>
        <HoldButton variant="outline" onConfirm={() => setLast("Payment approved")}>
          Approve the payment
        </HoldButton>
        <HoldButton variant="destructive" onConfirm={() => setLast("Draft deleted")}>
          <Trash2 />
          Delete the draft
        </HoldButton>
        <HoldButton disabled onConfirm={() => setLast("Booked")}>
          Nothing to book
        </HoldButton>
      </div>

      <p className="h-5 text-sm text-muted-foreground">{last}</p>
    </div>
  );
}
