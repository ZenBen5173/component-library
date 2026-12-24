"use client";

/**
 * @name Status Donut
 * @description Records split by status in one donut: the total in the middle, and beside it every status with its count, amount and share. Point at a part to see it alone, press it to pick it.
 * @tags must-have, versatile, donut, chart, status, dashboard, app
 * @height 420
 * @source src/components/ui/donut.tsx
 * @note Use it instead of a row of number boxes. The same donut is drawn by the Data Table's Chart layout. Leave `detail` out for only a count and a share, and `onPick` out for a donut that nobody can press.
 */
import { useState } from "react";
import { Donut, type DonutPart } from "@/components/ui/donut";

const QUOTES: DonutPart[] = [
  { key: "draft", label: "Draft", value: 8, detail: "RM 84,749", color: "var(--color-neutral-400)" },
  { key: "review", label: "In review", value: 5, detail: "RM 202,285", color: "var(--color-purple-500)" },
  { key: "won", label: "Won", value: 58, detail: "RM 793,977", color: "var(--color-green-600)" },
  { key: "lost", label: "Lost", value: 11, detail: "RM 150,145", color: "var(--color-red-500)" },
];

export default function StatusDonut({ parts = QUOTES, name = "quotes" }: { parts?: DonutPart[]; name?: string }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="flex min-h-[420px] items-center justify-center bg-background p-6 text-foreground">
      <Donut
        parts={parts}
        title={`${name} by status`}
        name={name}
        picked={picked}
        onPick={(key) => setPicked(key === picked ? null : key)}
      />
    </div>
  );
}
