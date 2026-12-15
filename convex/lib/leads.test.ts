import { describe, expect, it } from "vitest";
import { clean, isEmail, normaliseKenyanPhone } from "./leads";

describe("normaliseKenyanPhone", () => {
  it.each([
    ["0712 345 678", "+254712345678"],
    ["+254 712-345-678", "+254712345678"],
    ["254712345678", "+254712345678"],
    ["712345678", "+254712345678"],
    ["0110 123 456", "+254110123456"],
  ])("%s → %s", (input, out) => {
    expect(normaliseKenyanPhone(input)).toBe(out);
  });

  it.each(["", "0212345678", "+255712345678", "07123456789", "abc"])(
    "rejects %s",
    (input) => {
      expect(normaliseKenyanPhone(input)).toBeNull();
    },
  );
});

describe("isEmail / clean", () => {
  it("accepts ordinary addresses and rejects obvious junk", () => {
    expect(isEmail("director@school.ac.ke")).toBe(true);
    expect(isEmail("a@b")).toBe(false);
    expect(isEmail("a b@c.ke")).toBe(false);
  });
  it("collapses whitespace", () => {
    expect(clean("  Mwangaza   Academy ")).toBe("Mwangaza Academy");
  });
});
