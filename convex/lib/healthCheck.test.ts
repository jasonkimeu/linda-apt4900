import { describe, expect, it } from "vitest";
import { QUESTIONS, scoreHealthCheck, type Answers } from "./healthCheck";

const all = (a: "yes" | "no" | "partly" | "unsure"): Answers =>
  Object.fromEntries(QUESTIONS.map((q) => [q.id, a]));

describe("scoreHealthCheck", () => {
  it("weights sum to 100 and ids are unique", () => {
    expect(QUESTIONS.reduce((s, q) => s + q.weight, 0)).toBe(100);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
  });

  it("scores all-yes as 100 / Strong with no fixes", () => {
    const r = scoreHealthCheck(all("yes"));
    expect(r.score).toBe(100);
    expect(r.band.label).toBe("Strong");
    expect(r.topFixes).toHaveLength(0);
    expect(r.answered).toBe(QUESTIONS.length);
    expect(r.areas.every((a) => a.score === 100)).toBe(true);
  });

  it("treats 'not sure' like 'no' and 'partly' as half", () => {
    expect(scoreHealthCheck(all("unsure")).score).toBe(0);
    expect(scoreHealthCheck(all("partly")).score).toBe(50);
    expect(scoreHealthCheck(all("no")).band.label).toBe("Exposed");
  });

  it("puts the heaviest unmet items first, ties in question order", () => {
    const r = scoreHealthCheck(all("no"));
    expect(r.topFixes.map((q) => q.id)).toEqual([
      "registered",
      "photo_consent",
      "prove_consent",
    ]);
  });

  it("counts unanswered questions as zero and ignores unknown ids", () => {
    const r = scoreHealthCheck({ photo_consent: "yes", bogus: "yes" });
    expect(r.score).toBe(12);
    expect(r.answered).toBe(1);
  });
});
