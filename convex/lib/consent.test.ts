import { describe, expect, it } from "vitest";
import {
  nextReminderAt,
  needsReconsent,
  outsideQuietHours,
  statusOf,
  tally,
  type ConsentRecord,
} from "./consent";

const r = (
  guardianId: string,
  decision: ConsentRecord["decision"],
  at: number,
  purposeId = "photos",
): ConsentRecord => ({
  guardianId,
  purposeId,
  decision,
  at,
});

describe("statusOf", () => {
  it("is pending with no answers", () => {
    expect(statusOf([], "photos")).toBe("pending");
    expect(statusOf([r("mum", "granted", 1, "trips")], "photos")).toBe(
      "pending",
    );
  });
  it("uses each guardian's latest answer", () => {
    expect(
      statusOf([r("mum", "refused", 1), r("mum", "granted", 2)], "photos"),
    ).toBe("granted");
    expect(
      statusOf([r("mum", "granted", 1), r("mum", "withdrawn", 2)], "photos"),
    ).toBe("refused");
  });
  it("lets any guardian's refusal win", () => {
    expect(
      statusOf([r("mum", "granted", 1), r("dad", "refused", 2)], "photos"),
    ).toBe("refused");
    expect(
      statusOf([r("mum", "granted", 1), r("dad", "granted", 2)], "photos"),
    ).toBe("granted");
  });
});

describe("tally", () => {
  it("counts one status per learner", () => {
    const records = new Map([
      ["a", [r("m1", "granted", 1)]],
      ["b", [r("m2", "refused", 1)]],
    ]);
    expect(tally(["a", "b", "c"], "photos", records)).toEqual({
      granted: 1,
      refused: 1,
      pending: 1,
      total: 3,
    });
  });
});

describe("reminders", () => {
  // 2026-01-12 09:00 EAT = 06:00 UTC
  const sent = Date.UTC(2026, 0, 12, 6, 0);
  it("sends on day 3 and day 7, then stops", () => {
    expect(nextReminderAt(sent, 0)).toBe(Date.UTC(2026, 0, 15, 6, 0));
    expect(nextReminderAt(sent, 1)).toBe(Date.UTC(2026, 0, 19, 6, 0));
    expect(nextReminderAt(sent, 2)).toBeNull();
  });
  it("never texts parents between 20:00 and 08:00 East Africa Time", () => {
    // 21:30 EAT → next day 08:00 EAT (05:00 UTC)
    expect(outsideQuietHours(Date.UTC(2026, 0, 12, 18, 30))).toBe(
      Date.UTC(2026, 0, 13, 5, 0),
    );
    // 06:00 EAT → same day 08:00 EAT
    expect(outsideQuietHours(Date.UTC(2026, 0, 12, 3, 0))).toBe(
      Date.UTC(2026, 0, 12, 5, 0),
    );
    // 19:59 EAT stays
    expect(outsideQuietHours(Date.UTC(2026, 0, 12, 16, 59))).toBe(
      Date.UTC(2026, 0, 12, 16, 59),
    );
  });
});

describe("re-consent", () => {
  it("asks 30 days before a 12-month grant lapses", () => {
    const granted = Date.UTC(2026, 0, 12);
    expect(needsReconsent(granted, 12, Date.UTC(2026, 11, 1))).toBe(false);
    expect(needsReconsent(granted, 12, Date.UTC(2026, 11, 14))).toBe(true);
  });
});
