import { cn } from "~/lib/cn";

/**
 * Linda mark: a shield whose inner stroke reads as a check, beside the
 * lowercase wordmark. Placeholder until the M2 brand pass (docs/DESIGN.md §2).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("size-6", className)}
      aria-hidden
      fill="none"
    >
      <path
        d="M12 2.5 4.5 5.3v6.1c0 4.6 3.1 8.6 7.5 10.1 4.4-1.5 7.5-5.5 7.5-10.1V5.3L12 2.5Z"
        fill="var(--brand)"
      />
      <path
        d="m8.6 12.2 2.4 2.4 4.6-4.9"
        stroke="#fff"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-[1.0625rem] font-semibold tracking-tight text-ink",
        className,
      )}
    >
      <LogoMark />
      linda
    </span>
  );
}
