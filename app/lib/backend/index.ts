/**
 * The staff app's data layer. `IS_DEMO` is a build-time constant, so each
 * build contains one adapter and every hook call order is fixed.
 */
import { IS_DEMO } from "~/lib/env";
import { demo } from "./demo";
import { live } from "./live";
import type { Backend } from "./types";

export const backend: Backend = IS_DEMO ? demo : live;

export const {
  useSchoolState,
  useSelectSchool,
  useCreateSchool,
  useInventory,
  useReadiness,
  usePack,
  useMembers,
  useActions,
  useConsent,
  usePurposes,
  useCampaigns,
  useCampaignStats,
  useLearner,
  useFailures,
  useConsentActions,
  useDocuments,
  useDocument,
  useDocumentActions,
  useIncidents,
  useIncidentActions,
  useVerifyAudit,
  useBilling,
  useBillingActions,
} = backend;

export { SchoolProvider } from "./live";
export * from "./types";

/** Plain-language message from a Convex or demo error. */
export function errorMessage(err: unknown): string {
  if (err && typeof err === "object" && "data" in err) {
    const data = (err as { data: unknown }).data;
    if (
      data &&
      typeof data === "object" &&
      "message" in data &&
      typeof data.message === "string"
    )
      return data.message;
    if (data && typeof data === "object" && "code" in data) {
      const code = String(data.code);
      if (code === "forbidden") return "Your role does not allow this.";
      if (code === "unauthenticated") return "Please sign in again.";
      if (code === "mfa_required")
        return "Turn on two-step verification to continue.";
      if (code === "not_found")
        return "That item no longer exists. It may have been removed.";
      if (code === "limit") return "This school has reached a limit.";
      return "Something went wrong. Please try again.";
    }
  }
  if (err instanceof Error && err.message && !err.message.includes("[CONVEX"))
    return err.message;
  return "Something went wrong. Please try again.";
}
