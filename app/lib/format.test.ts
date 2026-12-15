import { describe, expect, it } from "vitest";
import {
  formatCountdown,
  formatDate,
  formatDateTime,
  formatKes,
  formatRemaining,
} from "./format";

describe("formatKes", () => {
  it("formats whole shillings with the ISO code", () => {
    expect(formatKes(94900)).toBe("KES 94,900");
    expect(formatKes(0)).toBe("KES 0");
  });

  it("rounds to whole shillings", () => {
    expect(formatKes(14899.6)).toBe("KES 14,900");
  });

  it("rejects non-finite amounts", () => {
    expect(() => formatKes(Number.NaN)).toThrow(RangeError);
  });
});

describe("Nairobi dates", () => {
  // 2026-10-22T21:30:00Z is 23 Oct 00:30 in Nairobi (UTC+3).
  const lateUtc = Date.UTC(2026, 9, 22, 21, 30);

  it("uses Nairobi time, not UTC", () => {
    expect(formatDate(lateUtc)).toBe("23 Oct 2026");
    expect(formatDateTime(lateUtc)).toBe("23 Oct, 00:30");
  });
});

describe("formatRemaining", () => {
  const H = 3_600_000;
  it("shows whole days beyond 72 hours", () => {
    expect(formatRemaining(96 * H - 56_000)).toBe("3 days 23 h");
    expect(formatRemaining(72 * H + 1000)).toBe("3 days 0 h");
  });

  it("shows the clock at 72 hours and below", () => {
    expect(formatRemaining(72 * H)).toBe("72:00:00");
    expect(formatRemaining(5 * H)).toBe("05:00:00");
  });
});

describe("formatCountdown", () => {
  it("shows hours beyond 24 for the 72-hour clock", () => {
    expect(formatCountdown(72 * 3600 * 1000 - 1000)).toBe("71:59:59");
  });

  it("clamps overdue to zero", () => {
    expect(formatCountdown(-5000)).toBe("00:00:00");
  });
});
