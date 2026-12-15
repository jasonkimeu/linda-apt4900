import { ChevronRight } from "lucide-react";
import { type ComponentProps, type ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "~/lib/cn";

/**
 * iOS Settings-style inset grouped list (docs/DESIGN.md §5.1): a rounded group
 * on the warm surface with hairline separators between rows.
 */
export function InsetGroup({
  header,
  headerLevel: Heading = "h3",
  footer,
  className,
  children,
}: {
  header?: ReactNode;
  /** h2 where the group is a top-level section of the screen. */
  headerLevel?: "h2" | "h3";
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {header && (
        <Heading className="px-4 text-xs font-medium tracking-wide text-muted uppercase">
          {header}
        </Heading>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-group bg-surface">
        {children}
      </ul>
      {footer && <p className="px-4 text-xs text-muted">{footer}</p>}
    </div>
  );
}

type RowProps = {
  icon?: ReactNode;
  label: ReactNode;
  /** Secondary line under the label (iOS subtitle style). */
  subtitle?: ReactNode;
  detail?: ReactNode;
  /** Trailing content, for example a badge. */
  accessory?: ReactNode;
  to?: string;
  /** Makes the whole row a button (opens an editor). Shows a chevron. */
  onPress?: () => void;
} & Omit<ComponentProps<"li">, "children" | "onClick">;

export function InsetRow({
  icon,
  label,
  subtitle,
  detail,
  accessory,
  to,
  onPress,
  className,
  ...props
}: RowProps) {
  const pressable = !!to || !!onPress;
  const content = (
    <>
      {icon && (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-white text-ink-2 ring-1 ring-line">
          {icon}
        </span>
      )}
      {subtitle ? (
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] text-pretty [overflow-wrap:anywhere] text-ink">
            {label}
          </span>
          <span className="block text-[0.8125rem] text-pretty [overflow-wrap:anywhere] whitespace-pre-line text-muted">
            {subtitle}
          </span>
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate text-[0.9375rem] text-ink">
          {label}
        </span>
      )}
      {detail && (
        <span className="shrink-0 text-[0.9375rem] text-muted tabular-nums">
          {detail}
        </span>
      )}
      {accessory}
      {pressable && (
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-line-strong"
        />
      )}
    </>
  );
  const rowClass =
    "flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left";
  const pressClass = cn(
    rowClass,
    "hover:bg-surface-2 active:bg-surface-2 focus-visible:-outline-offset-2",
  );
  return (
    <li className={className} {...props}>
      {to ? (
        <Link to={to} className={pressClass}>
          {content}
        </Link>
      ) : onPress ? (
        <button type="button" onClick={onPress} className={pressClass}>
          {content}
        </button>
      ) : (
        <div className={rowClass}>{content}</div>
      )}
    </li>
  );
}
