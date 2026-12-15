import { describe, expect, it } from "vitest";
import {
  confirmationMessage,
  CROCKFORD,
  hashToken,
  mostProtective,
  newRefCode,
  newToken,
  normaliseRef,
  parseReply,
  refOf,
  reminderMessage,
  requestMessage,
  segments,
} from "./sms";

describe("reference codes and tokens", () => {
  it("makes 6-character Crockford codes", () => {
    for (let i = 0; i < 50; i++) {
      const ref = newRefCode();
      expect(ref).toHaveLength(6);
      expect([...ref].every((c) => CROCKFORD.includes(c))).toBe(true);
    }
  });
  it("reads look-alike characters people type", () => {
    expect(normaliseRef("7kq4mx")).toBe("7KQ4MX");
    expect(normaliseRef("O1IL2Z")).toBe("01112Z");
    expect(normaliseRef("7KQ4M")).toBeNull();
    expect(normaliseRef("7KQ4MU")).toBeNull();
  });
  it("makes unguessable tokens and stores only their hash", async () => {
    const t = newToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(newToken()).not.toBe(t);
    const h = await hashToken(t);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashToken(t)).toBe(h);
  });
});

describe("parseReply", () => {
  it("reads numbered answers in English and Kiswahili", () => {
    expect(parseReply("LINDA 7KQ4MX 1 YES 2 NO", 2)).toEqual({
      ok: true,
      ref: "7KQ4MX",
      kind: "answers",
      answers: [
        { item: 1, answer: "granted" },
        { item: 2, answer: "refused" },
      ],
    });
    expect(parseReply("linda 7kq4mx 2 hapana 1 ndio", 2)).toMatchObject({
      answers: [
        { item: 1, answer: "granted" },
        { item: 2, answer: "refused" },
      ],
    });
  });
  it("tolerates missing spaces, punctuation and a missing keyword", () => {
    expect(parseReply("7KQ4MX 1YES, 2NO.", 2)).toMatchObject({
      ok: true,
      kind: "answers",
    });
    expect(parseReply("  LINDA   7KQ4MX   1 y  2 n ", 2)).toMatchObject({
      ok: true,
      kind: "answers",
    });
  });
  it("accepts ALL and a bare answer on a one-purpose request", () => {
    expect(parseReply("LINDA 7KQ4MX ALL YES", 3)).toEqual({
      ok: true,
      ref: "7KQ4MX",
      kind: "all",
      answer: "granted",
    });
    expect(parseReply("LINDA 7KQ4MX NO", 1)).toEqual({
      ok: true,
      ref: "7KQ4MX",
      kind: "all",
      answer: "refused",
    });
  });
  it("reads withdrawal in Kiswahili and English", () => {
    expect(parseReply("LINDA 7KQ4MX ONDOA", 2)).toEqual({
      ok: true,
      ref: "7KQ4MX",
      kind: "withdraw",
    });
    expect(parseReply("linda 7kq4mx withdraw", 2)).toMatchObject({
      kind: "withdraw",
    });
  });
  it("rejects what it cannot read safely", () => {
    expect(parseReply("Hello", 2)).toEqual({ ok: false, reason: "no_ref" });
    expect(parseReply("LINDA 7KQ4MX", 2)).toEqual({
      ok: false,
      reason: "no_answer",
    });
    expect(parseReply("LINDA 7KQ4MX YES", 2)).toEqual({
      ok: false,
      reason: "no_answer",
    });
    expect(parseReply("LINDA 7KQ4MX 3 YES", 2)).toEqual({
      ok: false,
      reason: "bad_item",
    });
    expect(parseReply("LINDA 7KQ4MX 1 YES 1 NO", 2)).toEqual({
      ok: false,
      reason: "conflicting",
    });
    expect(parseReply("LINDA 7KQ4MX 1 MAYBE", 2)).toEqual({
      ok: false,
      reason: "no_answer",
    });
    expect(parseReply("STOP", 2)).toEqual({ ok: false, reason: "no_ref" });
  });
});

describe("mostProtective", () => {
  it("lets any refusal or withdrawal win", () => {
    expect(mostProtective(["granted", "granted"])).toBe("granted");
    expect(mostProtective(["granted", "refused"])).toBe("refused");
    expect(mostProtective(["granted", "withdrawn"])).toBe("refused");
    expect(mostProtective([])).toBeNull();
  });
});

describe("messages", () => {
  it("fits a two-purpose request in two segments", () => {
    const text = requestMessage({
      school: "Mwangaza Academy",
      child: "Amani W.",
      ref: "7KQ4MX",
      purposes: ["Photos on the school website", "School trips"],
      link: "https://linda.example/c/AbCdEfGhIjKlMnOpQrStUv",
    });
    expect(text).toContain("Reply e.g. LINDA 7KQ4MX 1 YES 2 NO");
    expect(segments(text)).toBeLessThanOrEqual(2);
    expect(/^[\x20-\x7E]*$/.test(text)).toBe(true);
  });
  it("tells parents how to withdraw", () => {
    expect(
      confirmationMessage({
        child: "Amani W.",
        ref: "7KQ4MX",
        summary: "1 YES, 2 NO",
      }),
    ).toContain("LINDA 7KQ4MX ONDOA");
  });
  it("counts GSM segments", () => {
    expect(segments("a".repeat(160))).toBe(1);
    expect(segments("a".repeat(161))).toBe(2);
    expect(segments("a".repeat(307))).toBe(3);
  });
});

describe("refOf and reminders", () => {
  it("finds the code with or without the keyword and spaces", () => {
    expect(refOf("LINDA 7kq4mx 1 YES")).toBe("7KQ4MX");
    expect(refOf("7KQ4MX1YES")).toBe("7KQ4MX");
    expect(refOf("Hello there")).toBeNull();
  });
  it("keeps reminders within two segments and plain ASCII", () => {
    const text = reminderMessage({
      school: "Mwangaza Academy Nairobi",
      child: "Amani W.",
      ref: "7KQ4MX",
      purposes: [
        "Photos on school website",
        "Photos on social media",
        "Details for school trips",
      ],
    });
    expect(segments(text)).toBeLessThanOrEqual(2);
    expect(/^[ -~]*$/.test(text)).toBe(true);
  });
});

describe("replies that mix two intentions", () => {
  it("asks again rather than guessing", () => {
    expect(parseReply("LINDA 7KQ4MX ALL YES 1 NO", 2)).toEqual({
      ok: false,
      reason: "conflicting",
    });
    expect(parseReply("LINDA 7KQ4MX ALL NO 2 YES", 2)).toEqual({
      ok: false,
      reason: "conflicting",
    });
    expect(parseReply("LINDA 7KQ4MX ONDOA 1 YES", 2)).toEqual({
      ok: false,
      reason: "conflicting",
    });
    expect(parseReply("LINDA 7KQ4MX 1 YES ALL NO", 2)).toMatchObject({
      ok: false,
    });
  });
  it("keeps every request within two segments at the maximum lengths", () => {
    const text = requestMessage({
      school:
        "St. Mary's Junior and Senior Academy for Girls and Boys, Kitengela and Athi River Campus",
      child: "Christabel-Wanjiru-Nyambura Achieng-Odhiambo N.",
      ref: "7KQ4MX",
      purposes: ["A".repeat(28), "B".repeat(28), "C".repeat(28)],
      link: "https://linda.jasonkimeu.workers.dev/c/AbCdEfGhIjKlMnOpQrStUv",
    });
    expect(segments(text)).toBeLessThanOrEqual(2);
    expect(/^[\x20-\x7E]*$/.test(text)).toBe(true);
    expect(/[`{}[\]\\^|~]/.test(text)).toBe(false);
  });
});
