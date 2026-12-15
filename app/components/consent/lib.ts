/** Non-component helpers for the consent screens (kept apart for fast refresh). */
import { useSchoolState, type Campaign } from "~/lib/backend";
import { ROLE_RANK } from "../../../convex/lib/inventory";

export type ConsentStatus = "granted" | "refused" | "pending";

export const STATUS_LABEL: Record<ConsentStatus, string> = {
  granted: "Yes",
  refused: "No",
  pending: "Waiting",
};

/** Staff and above may see guardians (family details, DPA s. 2). */
export function useCanSeeFamily() {
  const state = useSchoolState();
  return (
    state.status === "ready" && ROLE_RANK[state.info.me.role] >= ROLE_RANK.staff
  );
}

export function useCanManageConsent() {
  const state = useSchoolState();
  return (
    state.status === "ready" &&
    ROLE_RANK[state.info.me.role] >= ROLE_RANK.data_lead
  );
}

export const shortDate = (at: number) =>
  new Date(at).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    timeZone: "Africa/Nairobi",
  });

export function campaignStatus(c: Campaign) {
  if (c.status === "draft")
    return {
      label: c.auto ? "Renewal draft" : "Draft",
      tone: "amber" as const,
    };
  if (c.status === "sending")
    return { label: "Sending", tone: "neutral" as const };
  if (c.status === "closed")
    return { label: "Closed", tone: "neutral" as const };
  return { label: "Open", tone: "brand" as const };
}
