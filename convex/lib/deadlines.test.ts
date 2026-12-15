import { describe, expect, it } from "vitest";
import {
  PUBLIC_HOLIDAYS,
  breachDue,
  deadlineState,
  dueAfterDays,
  eatDate,
  requestDue,
} from "./deadlines";

// 10:00 East Africa Time on a given date, as UTC.
const eat10 = (date: string) => Date.parse(`${date}T07:00:00Z`);
const endEat = (date: string) => Date.parse(`${date}T20:59:59.999Z`);

describe("Cap. 2 s. 57 day counting", () => {
  it("excludes the day of receipt", () => {
    // Received Monday 9 Nov 2026: 7 days → Monday 16 Nov.
    expect(dueAfterDays(eat10("2026-11-09"), 7)).toBe(endEat("2026-11-16"));
  });
  it("moves a period ending on a Sunday to Monday", () => {
    // Received Sunday 8 Nov: +7 → Sunday 15 Nov → Monday 16 Nov.
    expect(dueAfterDays(eat10("2026-11-08"), 7)).toBe(endEat("2026-11-16"));
  });
  it("moves past public holidays, chaining over Christmas and Boxing Day", () => {
    // Received Friday 18 Dec 2026: +7 → Friday 25 Dec (holiday) → Sat 26 (holiday) → Sun 27 → Mon 28.
    expect(dueAfterDays(eat10("2026-12-18"), 7)).toBe(endEat("2026-12-28"));
  });
  it("uses the East Africa Time date, not UTC", () => {
    // 23:30 EAT on 9 Nov is 20:30 UTC the same day; 01:30 EAT on 10 Nov is 22:30 UTC on the 9th.
    expect(eatDate(Date.parse("2026-11-09T22:30:00Z"))).toBe("2026-11-10");
    expect(dueAfterDays(Date.parse("2026-11-09T22:30:00Z"), 7)).toBe(
      endEat("2026-11-17"),
    );
  });
});

describe("request and breach deadlines", () => {
  it("applies the Regulations' periods", () => {
    const received = eat10("2026-11-02"); // Monday
    expect(requestDue("access", received)).toBe(endEat("2026-11-09"));
    expect(requestDue("erasure", received)).toBe(endEat("2026-11-16"));
    expect(requestDue("portability", received)).toBe(endEat("2026-12-02"));
  });
  it("counts a breach's 72 hours continuously, weekends included", () => {
    const found = Date.parse("2026-12-24T12:00:00Z");
    expect(breachDue(found)).toBe(Date.parse("2026-12-27T12:00:00Z"));
  });
  it("marks due soon from 80% of the window, and overdue after it", () => {
    const start = 0;
    const due = 100;
    expect(deadlineState(start, due, 50)).toBe("on_track");
    expect(deadlineState(start, due, 80)).toBe("due_soon");
    expect(deadlineState(start, due, 101)).toBe("overdue");
    expect(deadlineState(start, due, 101, 90)).toBe("done");
  });
});

describe("holiday table", () => {
  it("covers next year, so deadlines never silently lose holidays", () => {
    // Looks a month ahead, so the table is extended every December.
    const next = new Date(Date.now() + 31 * 86_400_000).getUTCFullYear() + 1;
    expect(
      PUBLIC_HOLIDAYS[next],
      `add ${next} to PUBLIC_HOLIDAYS`,
    ).toBeDefined();
  });
  it("includes gazetted Idd-ul-Azha 2026", () => {
    // Received Wednesday 20 May 2026: +7 → Wednesday 27 May (holiday) → Thursday 28 May.
    expect(dueAfterDays(eat10("2026-05-20"), 7)).toBe(endEat("2026-05-28"));
  });
});
