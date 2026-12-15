import { useSyncExternalStore } from "react";
import { readClock, subscribeToClock } from "~/lib/clock";
import { cn } from "~/lib/cn";
import { formatDateTime, formatRemaining } from "~/lib/format";
import { deadlineState } from "../../../convex/lib/deadlines";

/**
 * Legal-deadline clock (docs/DESIGN.md §4). Only the digits change: no motion.
 * Tone shifts to amber from 80% of the window (the same rule as every "due
 * soon" badge, `deadlineState`) and to red when overdue, always with a text
 * status beside the colour.
 *
 * The ticking digits are hidden from screen readers (a value announced every
 * second is noise); assistive tech gets the fixed deadline and the status
 * ("remaining", "act now", "overdue") instead. The clock
 * starts after mount so prerendered pages never hydrate with a stale time.
 */
export function Countdown({
  deadline,
  windowMs,
  className,
}: {
  /** Epoch ms when the deadline passes. */
  deadline: number;
  /** Full length of the legal window, for the amber threshold. */
  windowMs: number;
  className?: string;
}) {
  const now = useSyncExternalStore(subscribeToClock, readClock, () => null);

  const remaining = now === null ? null : deadline - now;
  const state =
    now === null
      ? "ok"
      : {
          on_track: "ok" as const,
          due_soon: "soon" as const,
          overdue: "overdue" as const,
          done: "ok" as const,
        }[deadlineState(deadline - windowMs, deadline, now)];
  const tone = { ok: "text-ink", soon: "text-amber", overdue: "text-red" }[
    state
  ];
  const status = {
    ok: "remaining",
    soon: "remaining, act now",
    overdue: "overdue",
  }[state];

  return (
    <span className={cn("inline-flex items-baseline gap-2", className)}>
      {/* Rendered after mount only: a prerendered page must not bake in a
          time the client would compute differently. */}
      {now !== null && (
        <span className="sr-only">
          Deadline {formatDateTime(deadline)} East Africa Time
        </span>
      )}
      <span
        aria-hidden
        className={cn("font-mono text-lg font-medium tabular-nums", tone)}
      >
        {remaining === null ? "--:--:--" : formatRemaining(Math.abs(remaining))}
      </span>
      {/* The status changes rarely, so it is announced; the digits are not. */}
      <span className={cn("text-sm", tone)}>{status}</span>
    </span>
  );
}
