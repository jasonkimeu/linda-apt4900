import { Badge } from "~/components/ui/badge";
import { STATUS_LABEL, type ConsentStatus } from "./lib";

/** Colour never carries the meaning alone: the badge says it in words. */
export function StatusBadge({ status }: { status: ConsentStatus }) {
  return (
    <Badge
      tone={
        status === "granted"
          ? "brand"
          : status === "refused"
            ? "red"
            : "neutral"
      }
    >
      {STATUS_LABEL[status]}
    </Badge>
  );
}

/** Compact per-purpose dots for list rows, with the full answer for screen readers. */
export function StatusDots({
  purposes,
  consent,
}: {
  purposes: { id: string; title: string }[];
  consent: Record<string, ConsentStatus>;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {purposes.map((p) => {
        const s = consent[p.id] ?? "pending";
        return (
          <span
            key={p.id}
            title={`${p.title}: ${STATUS_LABEL[s]}`}
            className={
              s === "granted"
                ? "size-2.5 rounded-full bg-brand"
                : s === "refused"
                  ? "size-2.5 rounded-full bg-red"
                  : "size-2.5 rounded-full ring-1 ring-line-strong ring-inset"
            }
          >
            <span className="sr-only">
              {p.title}: {STATUS_LABEL[s]}.
            </span>
          </span>
        );
      })}
    </span>
  );
}
