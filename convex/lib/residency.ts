/**
 * Launch gate for learner and guardian data (docs/ARCHITECTURE.md §8, §13,
 * ADR-7, ADR-12). Personal data about children may be processed only on a
 * deployment that has passed the residency gate. Until the Nairobi
 * deployment exists, only the development deployment (synthetic data) sets
 * CONSENT_HUB=1; the US production deployment refuses consent-hub writes.
 */
import { fail } from "./auth";

export const consentHubEnabled = () => process.env.CONSENT_HUB === "1";

/** Learner, guardian and incident data stay off non-Kenyan deployments. */
export function requireConsentHub(what = "The consent hub") {
  if (!consentHubEnabled())
    fail(
      "forbidden",
      `${what} opens once Linda's Kenyan hosting is live. Until then, try it in the demo.`,
    );
}
