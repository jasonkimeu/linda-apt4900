/**
 * Legal deadlines (docs/ARCHITECTURE.md §9). Day-counted periods follow the
 * Interpretation and General Provisions Act (Cap. 2), s. 57: the day of
 * receipt is excluded (s. 57(a)), and a period ending on a Sunday or public
 * holiday ends on the next day that is neither (s. 57(b)). Saturdays count:
 * reading s. 57(b)'s "official non-working days" to include them could only
 * move a deadline later, so Linda takes the earlier, safer date. Section
 * 57(d) (periods of six days or less) never applies: every period here is
 * longer. Hour-counted periods (72 h, 48 h) run continuously. Times are UTC;
 * days are East Africa Time (UTC+3, no DST). A request's `dueAt` is stored
 * when it is logged, so a later change to the table does not move it.
 * Pure functions, shared by Convex functions, screens and tests.
 */

const EAT = 3 * 3_600_000;
const DAY = 86_400_000;
const HOUR = 3_600_000;

/**
 * Kenyan public holidays (Public Holidays Act, Cap. 110), dated. A holiday on
 * a Sunday is observed on the Monday; one on a Saturday is not moved.
 * Holidays set by gazette notice each year (Idd-ul-Fitr, Idd-ul-Azha, and
 * special days such as a general election) are added only once gazetted:
 * until then a deadline can only fall earlier than the true one, never later.
 * Review this table every December and whenever a holiday is gazetted (a test
 * fails when next year is missing).
 */
export const PUBLIC_HOLIDAYS: Record<number, string[]> = {
  2026: [
    "2026-01-01", // New Year's Day
    "2026-03-20", // Idd-ul-Fitr (Gazette Notice 3955 of 2026)
    "2026-04-03", // Good Friday
    "2026-04-06", // Easter Monday
    "2026-05-01", // Labour Day
    "2026-05-27", // Idd-ul-Azha (Gazette Notice 7653 of 2026)
    "2026-06-01", // Madaraka Day
    "2026-10-10", // Mazingira Day
    "2026-10-20", // Mashujaa Day
    "2026-12-12", // Jamhuri Day
    "2026-12-25", // Christmas Day
    "2026-12-26", // Boxing Day
  ],
  // To add when gazetted: Idd-ul-Fitr (about 10 March), Idd-ul-Azha (about
  // 17 May) and general election day (Tuesday 10 August, Constitution
  // Art. 101(1), declared a holiday in 2017 and 2022).
  2027: [
    "2027-01-01",
    "2027-03-26", // Good Friday
    "2027-03-29", // Easter Monday
    "2027-05-01",
    "2027-06-01",
    "2027-10-11", // Mazingira Day (10th is a Sunday)
    "2027-10-20",
    "2027-12-13", // Jamhuri Day (12th is a Sunday)
    "2027-12-25",
    "2027-12-27", // Boxing Day (26th is a Sunday)
  ],
  // Fixed and Easter dates only (Easter Sunday is 16 April); none falls on
  // a Sunday. Gazetted holidays are added when declared.
  2028: [
    "2028-01-01",
    "2028-04-14", // Good Friday
    "2028-04-17", // Easter Monday
    "2028-05-01",
    "2028-06-01",
    "2028-10-10",
    "2028-10-20",
    "2028-12-12",
    "2028-12-25",
    "2028-12-26",
  ],
};
const HOLIDAYS = new Set(Object.values(PUBLIC_HOLIDAYS).flat());

/** The East Africa Time calendar date of an instant, as YYYY-MM-DD. */
export const eatDate = (at: number) =>
  new Date(at + EAT).toISOString().slice(0, 10);

const isClosed = (date: string) =>
  new Date(`${date}T00:00:00Z`).getUTCDay() === 0 || HOLIDAYS.has(date);

/** The end of a calendar day in East Africa Time (23:59:59.999 EAT), as UTC. */
const endOfDay = (date: string) =>
  Date.parse(`${date}T00:00:00Z`) - EAT + DAY - 1;

/** `days` after `receivedAt`, the day of receipt excluded, moved past Sundays and holidays (Cap. 2 s. 57). */
export function dueAfterDays(receivedAt: number, days: number): number {
  let date = eatDate(
    Date.parse(`${eatDate(receivedAt)}T00:00:00Z`) + days * DAY,
  );
  while (isClosed(date)) date = eatDate(Date.parse(`${date}T00:00:00Z`) + DAY);
  return endOfDay(date);
}

export const dueAfterHours = (from: number, hours: number) =>
  from + hours * HOUR;

// ------------------------------------------------------------ Requests

export const REQUEST_TYPES = [
  "access",
  "rectification",
  "erasure",
  "objection",
  "restriction",
  "portability",
] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

/** Response periods under the Data Protection (General) Regulations, 2021. */
export const REQUEST_RULES: Record<
  RequestType,
  { label: string; days: number; source: string }
> = {
  access: { label: "See their data (access)", days: 7, source: "reg. 9(4)" },
  rectification: {
    label: "Correct their data",
    days: 14,
    source: "reg. 10(4)",
  },
  erasure: { label: "Delete their data", days: 14, source: "reg. 12(3)" },
  objection: { label: "Object to a use", days: 14, source: "reg. 8(3)" },
  restriction: { label: "Restrict a use", days: 14, source: "reg. 7(3)" },
  portability: {
    label: "Receive a copy to move (portability)",
    days: 30,
    source: "reg. 11(3)",
  },
};

export const requestDue = (type: RequestType, receivedAt: number) =>
  dueAfterDays(receivedAt, REQUEST_RULES[type].days);

// ------------------------------------------------------------- Breaches

/** Notify the ODPC within 72 hours of becoming aware, where there is a real risk of harm (DPA s. 43(1)(a)). */
export const BREACH_HOURS = 72;
export const BREACH_REMINDER_HOURS = [24, 48, 66] as const;
export const breachDue = (discoveredAt: number) =>
  dueAfterHours(discoveredAt, BREACH_HOURS);

// --------------------------------------------------------------- Status

export type DeadlineState = "done" | "overdue" | "due_soon" | "on_track";

/** "Due soon" from 80% of the window (the second reminder), as §6.5 sets. */
export function deadlineState(
  start: number,
  due: number,
  now: number,
  doneAt?: number,
): DeadlineState {
  if (doneAt !== undefined) return "done";
  if (now > due) return "overdue";
  return now >= start + 0.8 * (due - start) ? "due_soon" : "on_track";
}
