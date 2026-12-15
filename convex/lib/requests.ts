/**
 * Data rights requests (docs/ARCHITECTURE.md §6.5): the shared cleaning for
 * Convex functions and the demo. Deadlines live in ./deadlines.
 */
import { fail, text } from "./auth";

export const REQUEST_CHANNELS = [
  "in_person",
  "phone",
  "sms",
  "email",
  "letter",
] as const;
export type RequestChannel = (typeof REQUEST_CHANNELS)[number];

export const REQUEST_CHANNEL_LABELS: Record<RequestChannel, string> = {
  in_person: "In person",
  phone: "Phone call",
  sms: "SMS",
  email: "Email",
  letter: "Letter",
};

export const REQUEST_STATUSES = ["open", "completed", "refused"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** Lists are bounded; a school logs a handful a term. */
export const MAX_INCIDENTS = 500;

const MINUTE = 60_000;
const YEAR = 366 * 86_400_000;

/** A time staff entered: not in the future (5 minutes' grace), not over a year back. */
export function pastTime(at: number, now: number, what: string): number {
  if (!Number.isFinite(at))
    fail("invalid", `${what}: enter a valid date and time.`);
  if (at > now + 5 * MINUTE)
    fail("invalid", `${what} cannot be in the future.`);
  if (at < now - YEAR) fail("invalid", `${what} must be within the last year.`);
  return Math.round(at);
}

export type RequestInput = {
  requesterName: string;
  contact: string;
  details: string;
  receivedAt: number;
};

export function cleanRequest(r: RequestInput, now: number): RequestInput {
  const contact = text(r.contact, 120, 5, false, "The phone or email");
  const email = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(contact);
  const phone =
    /^[+\d\s().-]+$/.test(contact) && contact.replace(/\D/g, "").length >= 9;
  if (!email && !phone)
    fail("invalid", "Add a phone number or email to reply to.");
  return {
    requesterName: text(r.requesterName, 80, 2, false, "The name"),
    contact,
    details: text(r.details, 1000, 0, true, "The details"),
    receivedAt: pastTime(r.receivedAt, now, "The date received"),
  };
}

export const cleanOutcome = (outcome: string) =>
  text(outcome, 1000, 3, true, "The outcome");
