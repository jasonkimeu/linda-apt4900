import { describe, expect, it } from "vitest";
import { cleanRegistration } from "./clean";
import {
  consentCoverage,
  deadlinesMet,
  incidentStats,
  registrationStatus,
} from "./evidence";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const now = Date.parse("2026-12-01T07:00:00Z");

describe("registration", () => {
  it("reminds from 60 days before expiry and expects renewal 30 days before (FR19)", () => {
    expect(registrationStatus(undefined, now)).toEqual({ state: "none" });
    expect(registrationStatus(now + 90 * DAY, now).state).toBe("current");
    expect(registrationStatus(now + 60 * DAY + 1, now).state).toBe("current");
    expect(registrationStatus(now + 60 * DAY, now).state).toBe("renew_soon");
    expect(registrationStatus(now + 30 * DAY, now)).toEqual({
      state: "renew_soon",
      expiresAt: now + 30 * DAY,
      renewBy: now,
    });
    expect(registrationStatus(now + 30 * DAY - 1, now).state).toBe(
      "renew_overdue",
    );
    expect(registrationStatus(now, now).state).toBe("renew_overdue");
    expect(registrationStatus(now - 1, now).state).toBe("expired");
  });
  it("needs both the certificate number and the expiry date", () => {
    expect(cleanRegistration("", undefined, now)).toEqual({});
    expect(() => cleanRegistration("ODPC/DC/123", undefined, now)).toThrow();
    expect(() => cleanRegistration("", now + DAY, now)).toThrow();
    expect(() =>
      cleanRegistration("ODPC/DC/123", now + 20 * 366 * DAY, now),
    ).toThrow();
    expect(cleanRegistration("  ODPC/DC/123 ", now + DAY, now)).toEqual({
      certificate: "ODPC/DC/123",
      expiresAt: now + DAY,
    });
  });
});

describe("evidence figures", () => {
  it("counts consent coverage per purpose", () => {
    expect(
      consentCoverage(
        [
          { id: "p1", title: "Photos" },
          { id: "p2", title: "Trips" },
        ],
        [
          { consent: { p1: "granted", p2: "refused" } },
          { consent: { p1: "granted" } },
          { consent: {} },
        ],
      ),
    ).toEqual([
      { purpose: "Photos", granted: 2, total: 3 },
      { purpose: "Trips", granted: 0, total: 3 },
    ]);
  });
  it("separates deadlines met from missed", () => {
    const found = now - 100 * HOUR;
    const s = incidentStats(
      [
        // Reported on time.
        {
          status: "closed",
          discoveredAt: found,
          realRiskOfHarm: true,
          notifiedOdpcAt: found + 10 * HOUR,
          subjectsNotifiedAt: found + 20 * HOUR,
        },
        // Reported late.
        {
          status: "closed",
          discoveredAt: found,
          realRiskOfHarm: true,
          notifiedOdpcAt: found + 80 * HOUR,
        },
        // Never reported and past 72 hours.
        { status: "open", discoveredAt: found, realRiskOfHarm: true },
        // No real risk: not reportable.
        { status: "open", discoveredAt: found, realRiskOfHarm: false },
      ],
      [
        { status: "completed", dueAt: now - DAY, closedAt: now - 2 * DAY },
        { status: "refused", dueAt: now - 2 * DAY, closedAt: now - DAY },
        { status: "open", dueAt: now - HOUR },
        { status: "open", dueAt: now + DAY },
      ],
      now,
    );
    expect(s.breaches).toEqual({
      total: 4,
      open: 2,
      reportable: 3,
      reportedOnTime: 1,
      reportedLate: 1,
      overdue: 1,
      peopleTold: 1,
    });
    expect(s.requests).toEqual({
      total: 4,
      open: 2,
      closedOnTime: 1,
      closedLate: 1,
      overdue: 1,
    });
    expect(deadlinesMet(s)).toBeCloseTo(2 / 6);
    expect(deadlinesMet(incidentStats([], [], now))).toBeNull();
  });
});
