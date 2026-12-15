import { type ComponentProps } from "react";
import { cn } from "~/lib/cn";

const tones = {
  neutral: "bg-surface text-ink-2",
  brand: "bg-brand-tint text-brand-ink",
  amber: "bg-amber-tint text-amber",
  red: "bg-red-tint text-red",
} as const;

export type BadgeTone = keyof typeof tones;

/**
 * Status pill. Colour never carries meaning alone (docs/DESIGN.md §3.1): the
 * label always states the status in words.
 */
export function Badge({
  tone = "neutral",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
