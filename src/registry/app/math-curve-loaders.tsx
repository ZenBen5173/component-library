"use client";

/**
 * @name Math Curve Loaders
 * @description Loading spinners that trace mathematical curves — rose, Lissajous, hypotrochoid, cardioid, Cassini, epitrochoid, butterfly and spiral, each plotted from its own equation.
 * @tags loading, loader, spinner, svg, math, animated, app, must-have
 * @height 620
 * @note Every curve is plotted from its parametric equation rather than traced by hand, so changing a parameter changes the shape correctly. The animation is a dash travelling along the path, not a rotating element, so the head follows the curve exactly however it loops or crosses itself — and each path is normalised to pathLength 1, which is what lets one set of dash numbers serve a cardioid and a twelve-turn butterfly alike. Pure CSS on purpose: a loader is the one component certain to be on screen while the main thread is busy, and a spinner that stutters during a load is worse than none. Under reduced motion the curve stops being drawn and simply shows itself whole.
 * @source src/components/ui/math-curve-loader.tsx
 */
import { useState } from "react";
import {
  CURVE_NAMES,
  MathCurveLoader,
  curveInfo,
} from "@/components/ui/math-curve-loader";
import { Button } from "@/components/ui/button";

export default function MathCurveLoadersDemo() {
  const [speed, setSpeed] = useState(3);

  return (
    <div className="min-h-[620px] bg-background p-10">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
              Eight curves
            </p>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
              Each one is its own equation, sampled and drawn. The bright
              segment travels the path rather than spinning on top of it.
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {[1.5, 3, 6].map((s) => (
              <Button
                key={s}
                size="sm"
                variant={speed === s ? "default" : "outline"}
                onClick={() => setSpeed(s)}
              >
                {s === 1.5 ? "Fast" : s === 3 ? "Normal" : "Slow"}
              </Button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CURVE_NAMES.map((curve) => {
            const { label, formula } = curveInfo(curve);
            return (
              <div
                key={curve}
                className="group flex flex-col items-center gap-3 rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/20"
              >
                <MathCurveLoader
                  curve={curve}
                  size={72}
                  speed={speed}
                  label={`${label} loader`}
                  className="text-primary"
                />
                <div className="text-center">
                  <p className="text-xs font-medium">{label}</p>
                  <p className="mt-1 font-mono text-[10px] leading-relaxed text-muted-foreground">
                    {formula}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-3">
          <Sample title="Inline, at text size">
            <span className="inline-flex items-center gap-2 text-sm">
              <MathCurveLoader curve="lissajous" size={16} speed={speed} strokeWidth={1.5} />
              Saving changes
            </span>
          </Sample>

          <Sample title="No guide, head only">
            <MathCurveLoader
              curve="hypotrochoid"
              size={56}
              speed={speed}
              showGuide={false}
              trail={0.16}
              className="text-foreground"
            />
          </Sample>

          <Sample title="Long trail, slow">
            <MathCurveLoader
              curve="spiral"
              size={56}
              speed={speed * 2}
              trail={0.6}
              strokeWidth={3}
              className="text-primary"
            />
          </Sample>
        </div>
      </div>
    </div>
  );
}

function Sample({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
        {title}
      </p>
      <div className="mt-4 grid min-h-[72px] place-items-center">{children}</div>
    </div>
  );
}
