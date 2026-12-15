/** Non-component helpers for the document screens (kept apart for fast refresh). */
import type { BadgeTone } from "~/components/ui/badge";
import type { DocumentDetail } from "~/lib/backend";

type Summary = NonNullable<DocumentDetail["latest"]>;

export function documentStatus(d: {
  latest: Pick<Summary, "status" | "version"> | null;
  published: Pick<Summary, "version"> | null;
}): { label: string; tone: BadgeTone } {
  const l = d.latest;
  if (!l) return { label: "Not drafted", tone: "neutral" };
  if (l.status === "published")
    return { label: `Published, v${l.version}`, tone: "brand" };
  if (l.status === "approved")
    return { label: "Approved, not published", tone: "brand" };
  if (d.published)
    return {
      label: `Draft v${l.version} · v${d.published.version} is live`,
      tone: "amber",
    };
  return { label: `Draft v${l.version}`, tone: "amber" };
}

export const SOURCE_LABEL = {
  ai: "Drafted with Claude",
  template: "Drafted from your records",
  human: "Edited by the school",
} as const;

export const STATUS_LABEL = {
  draft: "Draft",
  approved: "Approved",
  published: "Published",
  superseded: "Replaced",
} as const;
