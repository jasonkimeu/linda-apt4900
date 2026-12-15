import { Slot } from "radix-ui";
import { Loader2 } from "lucide-react";
import { type ComponentProps } from "react";
import { cn } from "~/lib/cn";

const variants = {
  primary:
    "bg-brand text-white hover:bg-brand-ink active:bg-brand-ink disabled:bg-surface-2 disabled:text-muted",
  secondary:
    "bg-white text-ink ring-1 ring-inset ring-line-strong hover:bg-surface active:bg-surface-2 disabled:text-muted",
  ghost: "text-ink hover:bg-surface active:bg-surface-2 disabled:text-muted",
  destructive:
    "bg-red text-white hover:bg-red-strong active:bg-red-strong disabled:bg-surface-2 disabled:text-muted",
  /** White button for dark panels (marketing final call to action). */
  inverse:
    "bg-white text-ink hover:bg-white/90 active:bg-white/80 disabled:text-muted",
} as const;

/** `sm` (36 px) is for pointer-first, dense desktop contexts; touch UI uses md or lg (≥ 44 px). */
const sizes = {
  sm: "h-9 px-3 text-sm gap-1.5",
  md: "h-11 px-4 text-[0.9375rem] gap-2",
  lg: "h-12 px-5 text-base gap-2",
  /** Marketing hero and section calls to action. */
  xl: "h-13 px-6 text-[1.0625rem] gap-2",
} as const;

export type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
  /** Render the child element (for example a router Link) with button styles. */
  asChild?: boolean;
};

/**
 * Primary actions use brand green; there is one per screen (docs/DESIGN.md §1).
 * Press feedback is a 120 ms colour change only: buttons are used many times a
 * day, so they get no movement (docs/DESIGN.md §4 rule 2).
 */
export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  asChild = false,
  className,
  disabled,
  type,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-control font-medium whitespace-nowrap transition-colors duration-(--dur-1) select-none disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className,
      )}
      type={asChild ? undefined : (type ?? "button")}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {children}
        </>
      )}
    </Comp>
  );
}
