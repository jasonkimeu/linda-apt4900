/**
 * Lead-form rules shared by the marketing forms and `leads.submit`, so the
 * browser and the server accept exactly the same input.
 */

export const LIMITS = {
  name: 80,
  school: 120,
  email: 254,
  message: 1000,
} as const;

export const LEAD_KINDS = [
  "founding",
  "walkthrough",
  "question",
  "health_check",
] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

export const PLANS = ["concierge", "complete", "essentials"] as const;
export type Plan = (typeof PLANS)[number];

export const LEARNER_BANDS = [
  "under_300",
  "300_1000",
  "over_1000",
  "group",
] as const;
export type LearnerBand = (typeof LEARNER_BANDS)[number];

/** Error codes `leads.submit` can return; the forms map each to plain words. */
export type LeadErrorCode =
  | "invalid_name"
  | "invalid_school"
  | "invalid_phone"
  | "invalid_email"
  | "invalid_message"
  | "invalid_answers"
  | "challenge_failed"
  | "unavailable"
  | "too_many"
  | "busy";

/**
 * Version of the website privacy notice shown beside the form. Stored with
 * each lead, so the notice a person saw when they gave marketing consent is provable
 * (Data Protection Act 2019, s. 32(1)). Bump when /privacy changes.
 */
export const PRIVACY_NOTICE_VERSION = "2026-10-23.2";

/** Leads are deleted after 12 months unless they became customers (docs/ARCHITECTURE.md §9). */
export const LEAD_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Normalises a Kenyan mobile or landline-style mobile number to E.164
 * (`+2547XXXXXXXX` or `+2541XXXXXXXX`). Accepts spaces, dashes, a leading 0,
 * 254 or +254. Returns null for anything else.
 */
export function normaliseKenyanPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  const m = /^(?:\+?254|0)?([17]\d{8})$/.exec(digits);
  return m ? `+254${m[1]}` : null;
}

/**
 * Any Kenyan number, landlines included (for example a school's 020 line),
 * normalised to E.164. Use normaliseKenyanPhone where an SMS must reach it.
 */
export function normaliseKenyanNumber(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  const m = /^(?:\+?254|0)?([1-9]\d{8})$/.exec(digits);
  return m ? `+254${m[1]}` : null;
}

/** Deliberately simple: one @, a dot in the domain, no spaces. */
export function isEmail(input: string): boolean {
  return (
    input.length <= LIMITS.email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input)
  );
}

/** Collapses internal whitespace and trims. */
export function clean(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}
