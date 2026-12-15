/**
 * The evidence pack and board report (docs/ARCHITECTURE.md §6.6, FR17): the
 * figures an inspector or a board asks for, computed from records the app
 * already holds. Pure functions, shared by the live app, the demo and tests.
 */
import { breachDue } from "./deadlines";

const DAY = 86_400_000;

/** Renewal reminders start 60 days before the certificate expires (FR19). */
export const RENEW_WARNING_DAYS = 60;
/** The ODPC expects the renewal application at least 30 days before expiry. */
export const RENEW_BY_DAYS = 30;

export type RegistrationStatus =
  | { state: "none" }
  | {
      state: "current" | "renew_soon" | "renew_overdue" | "expired";
      expiresAt: number;
      /** The last day to apply for renewal. */
      renewBy: number;
    };

export function registrationStatus(
  expiresAt: number | undefined,
  now: number,
): RegistrationStatus {
  if (expiresAt === undefined) return { state: "none" };
  const renewBy = expiresAt - RENEW_BY_DAYS * DAY;
  const state =
    now > expiresAt
      ? "expired"
      : now > renewBy
        ? "renew_overdue"
        : expiresAt - now <= RENEW_WARNING_DAYS * DAY
          ? "renew_soon"
          : "current";
  return { state, expiresAt, renewBy };
}

/** Learners with a parent's yes on record, per active purpose. */
export function consentCoverage(
  purposes: { id: string; title: string }[],
  learners: { consent: Record<string, string | undefined> }[],
): { purpose: string; granted: number; total: number }[] {
  return purposes.map((p) => ({
    purpose: p.title,
    granted: learners.filter((l) => l.consent[p.id] === "granted").length,
    total: learners.length,
  }));
}

type BreachRow = {
  status: "open" | "closed";
  discoveredAt: number;
  realRiskOfHarm: boolean;
  notifiedOdpcAt?: number;
  subjectsNotifiedAt?: number;
};
type RequestRow = {
  status: "open" | "completed" | "refused";
  dueAt: number;
  closedAt?: number;
};

/**
 * Deadline figures. They count what `incidents.list` returns: the 500 most
 * recent of each, far more than a school logs in years.
 */
export function incidentStats(
  breaches: BreachRow[],
  requests: RequestRow[],
  now: number,
) {
  const reportable = breaches.filter((b) => b.realRiskOfHarm);
  const reported = reportable.filter((b) => b.notifiedOdpcAt !== undefined);
  const onTime = reported.filter(
    (b) => b.notifiedOdpcAt! <= breachDue(b.discoveredAt),
  );
  const closed = requests.filter((r) => r.status !== "open");
  return {
    breaches: {
      total: breaches.length,
      open: breaches.filter((b) => b.status === "open").length,
      reportable: reportable.length,
      reportedOnTime: onTime.length,
      reportedLate: reported.length - onTime.length,
      /** Reportable, not yet reported, and past 72 hours. */
      overdue: reportable.filter(
        (b) =>
          b.notifiedOdpcAt === undefined && now > breachDue(b.discoveredAt),
      ).length,
      peopleTold: reportable.filter((b) => b.subjectsNotifiedAt !== undefined)
        .length,
    },
    requests: {
      total: requests.length,
      open: requests.length - closed.length,
      closedOnTime: closed.filter((r) => (r.closedAt ?? 0) <= r.dueAt).length,
      closedLate: closed.filter((r) => (r.closedAt ?? 0) > r.dueAt).length,
      overdue: requests.filter((r) => r.status === "open" && now > r.dueAt)
        .length,
    },
  };
}

/** Share of deadlines met, or null when there were none to meet. */
export function deadlinesMet(s: ReturnType<typeof incidentStats>) {
  const met = s.breaches.reportedOnTime + s.requests.closedOnTime;
  const missed =
    s.breaches.reportedLate +
    s.breaches.overdue +
    s.requests.closedLate +
    s.requests.overdue;
  return met + missed === 0 ? null : met / (met + missed);
}
