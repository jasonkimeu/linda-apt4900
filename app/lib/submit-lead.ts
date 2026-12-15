import type { FunctionArgs } from "convex/server";
import { api } from "../../convex/_generated/api";
import type { LeadErrorCode } from "../../convex/lib/leads";

export type LeadInput = FunctionArgs<typeof api.leads.submit>;
type SubmitError = LeadErrorCode | "network";
export type SubmitResult = { ok: true } | { ok: false; code: SubmitError };

const CODES = new Set<string>([
  "invalid_name",
  "invalid_school",
  "invalid_phone",
  "invalid_email",
  "invalid_message",
  "invalid_answers",
  "challenge_failed",
  "unavailable",
  "too_many",
  "busy",
] satisfies LeadErrorCode[]);

/**
 * Sends a marketing-form lead to Convex over HTTP (no WebSocket, no auth).
 * The Convex client is loaded on submit, so marketing pages do not pay for it
 * up front. Never throws: every failure becomes an error code.
 */
export async function submitLead(input: LeadInput): Promise<SubmitResult> {
  const url = import.meta.env.VITE_CONVEX_URL;
  if (!url) return { ok: false, code: "unavailable" };
  try {
    const [{ ConvexHttpClient }, { ConvexError }] = await Promise.all([
      import("convex/browser"),
      import("convex/values"),
    ]);
    try {
      await new ConvexHttpClient(url).action(api.leads.submit, input);
      return { ok: true };
    } catch (err) {
      const code: unknown =
        err instanceof ConvexError &&
        typeof err.data === "object" &&
        err.data !== null &&
        "code" in err.data
          ? err.data.code
          : undefined;
      return {
        ok: false,
        code:
          typeof code === "string" && CODES.has(code)
            ? (code as LeadErrorCode)
            : "network",
      };
    }
  } catch {
    // The client chunk failed to load (offline, or a stale page after a deploy).
    return { ok: false, code: "network" };
  }
}

/** Plain-language messages for every error code. */
export const LEAD_ERRORS: Record<SubmitError, string> = {
  invalid_name: "Please enter your name.",
  invalid_school: "Please enter your school's name.",
  invalid_phone: "Enter a Kenyan phone number, for example 0712 345 678.",
  invalid_email: "Check the email address, or leave it blank.",
  invalid_message: "Please keep your message under 1,000 characters.",
  invalid_answers:
    "Something went wrong with your Health Check answers. Please retake it.",
  challenge_failed:
    "We could not confirm this request came from a person. Please try again.",
  too_many:
    "We already have your details from today, and we will be in touch soon.",
  busy: "We are receiving a lot of requests. Please try again in a few minutes.",
  unavailable: "This form is not available right now. Please try again later.",
  network:
    "We could not send your details. Check your connection and try again.",
};
