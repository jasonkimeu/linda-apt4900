import { Plus } from "lucide-react";
import { type ReactNode } from "react";

export type FaqItem = { q: string; a: ReactNode };

/**
 * Objections answered (docs/OFFER.md, docs/DESIGN.md §7 item 8). Native
 * <details>: zero JavaScript, works before hydration, and `name` makes it an
 * exclusive accordion. Open/close animates where the browser supports
 * `::details-content` (styles/marketing.css) and is instant elsewhere.
 */
export function Faq({ items }: { items: readonly FaqItem[] }) {
  return (
    <div className="faq mt-10 divide-y divide-line border-y border-line">
      {items.map((item) => (
        <details key={item.q} name="faq" className="group">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-4 text-left text-[1.0625rem] font-medium text-ink [&::-webkit-details-marker]:hidden">
            {item.q}
            <Plus
              aria-hidden
              className="size-5 shrink-0 text-muted transition-transform duration-(--dur-3) ease-(--ease-out) group-open:rotate-45"
            />
          </summary>
          <div className="max-w-3xl pb-6 text-[0.9375rem] leading-relaxed text-pretty text-ink-2">
            {item.a}
          </div>
        </details>
      ))}
    </div>
  );
}
