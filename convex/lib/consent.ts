/**
 * Consent state (docs/ARCHITECTURE.md §6.2). Records are append-only; the
 * current decision for a learner and purpose is derived from each guardian's
 * latest record, and any refusal or withdrawal wins (most protective, DPA
 * s.33). Pure functions, shared by Convex functions, screens and tests.
 */
import { mostProtective } from "./sms";

export type Decision = "granted" | "refused" | "withdrawn";
export type ConsentRecord = {
  guardianId: string;
  purposeId: string;
  decision: Decision;
  at: number;
};
export type Status = "granted" | "refused" | "pending";

/** Each guardian's latest decision on one purpose. */
function latestByGuardian(
  records: ConsentRecord[],
): Map<string, ConsentRecord> {
  const latest = new Map<string, ConsentRecord>();
  for (const r of records) {
    const prev = latest.get(r.guardianId);
    if (!prev || r.at >= prev.at) latest.set(r.guardianId, r);
  }
  return latest;
}

/** The status of one learner for one purpose. */
export function statusOf(records: ConsentRecord[], purposeId: string): Status {
  const latest = latestByGuardian(
    records.filter((r) => r.purposeId === purposeId),
  );
  return (
    mostProtective([...latest.values()].map((r) => r.decision)) ?? "pending"
  );
}

export type Tally = {
  granted: number;
  refused: number;
  pending: number;
  total: number;
};

/** Counts for a campaign: one status per learner per purpose. */
export function tally(
  learnerIds: string[],
  purposeId: string,
  recordsByLearner: Map<string, ConsentRecord[]>,
): Tally {
  const t: Tally = {
    granted: 0,
    refused: 0,
    pending: 0,
    total: learnerIds.length,
  };
  for (const id of learnerIds)
    t[statusOf(recordsByLearner.get(id) ?? [], purposeId)]++;
  return t;
}

/* ---------- Reminders ---------- */

export const REMINDER_DAYS = [3, 7] as const;
const DAY = 86_400_000;
const EAT_OFFSET = 3 * 3_600_000; // Kenya is UTC+3 all year.
const QUIET_FROM = 20; // 20:00 EAT
const QUIET_UNTIL = 8; // 08:00 EAT

/** Moves a time out of quiet hours (20:00–08:00 East Africa Time) to the next 08:00. */
export function outsideQuietHours(at: number): number {
  const local = new Date(at + EAT_OFFSET);
  const hour = local.getUTCHours();
  if (hour >= QUIET_UNTIL && hour < QUIET_FROM) return at;
  const next = new Date(local);
  next.setUTCHours(QUIET_UNTIL, 0, 0, 0);
  if (hour >= QUIET_FROM) next.setUTCDate(next.getUTCDate() + 1);
  return next.getTime() - EAT_OFFSET;
}

/** When to send the next reminder for an unanswered request, or null when no more are due. */
export function nextReminderAt(
  sentAt: number,
  remindersSent: number,
): number | null {
  const days = REMINDER_DAYS[remindersSent];
  return days === undefined ? null : outsideQuietHours(sentAt + days * DAY);
}

/* ---------- Re-consent ---------- */

/** A grant lapses `validMonths` after it was given (each purpose sets its own period) unless renewed. */
export function expiresAt(grantedAt: number, validMonths: number): number {
  const d = new Date(grantedAt + EAT_OFFSET);
  d.setUTCMonth(d.getUTCMonth() + validMonths);
  return d.getTime() - EAT_OFFSET;
}

/** Re-consent is requested 30 days before a grant lapses. */
export const RECONSENT_LEAD_DAYS = 30;
export const needsReconsent = (
  grantedAt: number,
  validMonths: number,
  now: number,
) => expiresAt(grantedAt, validMonths) - RECONSENT_LEAD_DAYS * DAY <= now;

/**
 * A learner's answer today from their consentStatus row: no row is pending,
 * and a grant older than the purpose's validity has lapsed (pending again).
 */
export function currentStatus(
  row: { status: "granted" | "refused"; grantedAt?: number } | undefined,
  validMonths: number,
  now: number,
): Status {
  if (!row) return "pending";
  if (row.status === "refused") return "refused";
  return row.grantedAt !== undefined &&
    expiresAt(row.grantedAt, validMonths) <= now
    ? "pending"
    : "granted";
}
