"use client";

import { cn } from "@/lib/utils";

interface BorderBeamProps {
  className?: string;
  size?: number;
  duration?: number;
  borderWidth?: number;
  anchor?: number;
  colorFrom?: string;
  colorTo?: string;
  delay?: number;
}

export const BorderBeam = ({
  className,
  size = 250,
  duration = 8,
  anchor = 90,
  borderWidth = 1.5,
  colorFrom = "#f5c842", // Auction Amber
  colorTo = "#3dffa0",   // Walrus Green
  delay = 0,
}: BorderBeamProps) => {
  return (
    <>
      <style>{`
        @keyframes border-beam {
          100% {
            offset-distance: 100%;
          }
        }
        .animate-border-beam::after {
          animation: border-beam calc(var(--duration) * 1s) linear infinite;
          animation-delay: var(--delay);
        }
      `}</style>
      <div
        style={
          {
            "--size": size,
            "--duration": duration,
            "--anchor": anchor,
            "--border-width": borderWidth,
            "--color-from": colorFrom,
            "--color-to": colorTo,
            "--delay": `-${delay}s`,
          } as React.CSSProperties
        }
        className={cn(
          "pointer-events-none absolute inset-0 rounded-[inherit] [border:calc(var(--border-width)*1px)_solid_transparent]",
          "![mask-clip:padding-box,border-box] ![mask-composite:intersect] [mask-image:linear-gradient(transparent,transparent),linear-gradient(white,white)]",
          "after:absolute after:aspect-square after:w-[calc(var(--size)*1px)] after:animate-border-beam after:[background:linear-gradient(to_left,var(--color-from),var(--color-to),transparent)] after:[offset-anchor:calc(var(--anchor)*1%)_50%] after:[offset-path:rect(0_auto_auto_0_round_calc(var(--size)*1px))]",
          "animate-border-beam",
          className,
        )}
      />
    </>
  );
};
