import { Check } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { cn } from "~/lib/cn";

/**
 * Multi-select as toggle chips (44 px tall on touch). Each chip is a checkbox
 * to assistive tech, inside a labelled fieldset. When an error appears,
 * focus moves to the first chip so the person lands where the fix is.
 */
export function Chips<T extends string>({
  legend,
  hint,
  options,
  value,
  onChange,
  error,
}: {
  legend: string;
  hint?: string;
  options: readonly { value: T; label: string }[];
  value: readonly T[];
  onChange: (value: T[]) => void;
  error?: string;
}) {
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!error) return;
    group.current?.scrollIntoView({ block: "center" });
    group.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [error]);
  const toggle = (v: T) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  const describedBy =
    [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") ||
    undefined;
  return (
    <fieldset className="space-y-2" aria-describedby={describedBy}>
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      {hint && (
        <p id={`${id}-hint`} className="text-[0.8125rem] text-muted">
          {hint}
        </p>
      )}
      <div ref={group} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <label
              key={o.value}
              className={cn(
                "relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[0.9375rem] ring-1 transition-colors duration-(--dur-1) ring-inset has-focus-visible:ring-2 has-focus-visible:ring-brand tablet:min-h-9",
                on
                  ? "bg-brand-tint font-medium text-brand-ink ring-brand"
                  : "bg-white text-ink-2 ring-line-strong hover:bg-surface",
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={on}
                onChange={() => toggle(o.value)}
              />
              {on && <Check aria-hidden className="size-4" strokeWidth={2.5} />}
              {o.label}
            </label>
          );
        })}
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-[0.8125rem] text-red"
        >
          {error}
        </p>
      )}
    </fieldset>
  );
}
