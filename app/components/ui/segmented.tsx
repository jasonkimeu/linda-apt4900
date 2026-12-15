import { useRef, type KeyboardEvent } from "react";
import { cn } from "~/lib/cn";

/**
 * iOS segmented control; the selected pill slides (240 ms, transform only).
 *
 * - `kind="tabs"` switches the content below: a WAI-ARIA tab list whose tabs
 *   control `panelId`. Each tab's id is `${panelId}-${value}`, for the
 *   panel's `aria-labelledby`.
 * - `kind="radio"` (default) is a form value: a radio group.
 *
 * Both use a roving tab stop with arrow, Home and End keys, as the
 * WAI-ARIA Authoring Practices describe for each pattern.
 */
export function Segmented<T extends string>({
  label,
  labelledBy,
  options,
  value,
  onChange,
  kind = "radio",
  panelId,
  className,
}: {
  /** Accessible name, unless `labelledBy` points at a visible label. */
  label?: string;
  labelledBy?: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  kind?: "tabs" | "radio";
  panelId?: string;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const tabs = kind === "tabs";

  const onKeyDown = (e: KeyboardEvent) => {
    const last = options.length - 1;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? index === last
          ? 0
          : index + 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? index === 0
            ? last
            : index - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role={tabs ? "tablist" : "radiogroup"}
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      className={cn("relative grid rounded-full bg-surface-2 p-0.5", className)}
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.12)] transition-transform duration-(--dur-3) ease-(--ease-out)"
        style={{
          width: `calc((100% - 4px) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role={tabs ? "tab" : "radio"}
            {...(tabs
              ? {
                  id: panelId && `${panelId}-${o.value}`,
                  "aria-selected": selected,
                  "aria-controls": panelId,
                }
              : { "aria-checked": selected })}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative z-10 min-h-11 rounded-full px-3 text-sm font-medium transition-colors duration-(--dur-1) focus-visible:outline-offset-0 tablet:min-h-9",
              selected ? "text-ink" : "text-ink-2 hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
