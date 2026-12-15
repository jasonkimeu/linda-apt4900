import { describe, expect, it } from "vitest";
import { PLANS } from "../../app/lib/pricing";
import {
  addMonths,
  maskPhone,
  mpesaPhone,
  darajaPassword,
  darajaTimestamp,
  msisdn,
  nextTerm,
  parseStkCallback,
  PRICES,
  receiptMessage,
  SELF_SERVE_PLANS,
} from "./billing";
import { segments } from "./sms";

describe("prices", () => {
  it("match the published pricing table", () => {
    for (const plan of SELF_SERVE_PLANS) {
      const published = PLANS.find((p) => p.id === plan)!;
      expect(PRICES[plan]).toEqual({
        annual: published.annual,
        termly: published.termly,
      });
    }
  });
});

describe("M-Pesa phones", () => {
  it("accepts Safaricom mobiles only, and masks them", () => {
    expect(mpesaPhone("0712 345 678")).toBe("+254712345678");
    expect(mpesaPhone("+254 110 000 000")).toBe("+254110000000");
    expect(mpesaPhone("020 123 4567")).toBeNull();
    expect(mpesaPhone("0812345678")).toBeNull();
    expect(maskPhone("+254712345678")).toBe("+254 7•• ••• 678");
  });
});

describe("terms", () => {
  const jan31 = Date.parse("2027-01-31T09:00:00Z");
  it("adds calendar months, clamping to the month's end", () => {
    expect(new Date(addMonths(jan31, 1)).toISOString()).toBe(
      "2027-02-28T09:00:00.000Z",
    );
    expect(new Date(addMonths(jan31, 12)).toISOString()).toBe(
      "2028-01-31T09:00:00.000Z",
    );
  });
  it("extends an active term instead of overlapping it", () => {
    const now = Date.parse("2026-12-01T00:00:00Z");
    const active = { termEnd: Date.parse("2027-01-15T00:00:00Z") };
    expect(nextTerm(active, "termly", now)).toEqual({
      termStart: active.termEnd,
      termEnd: Date.parse("2027-05-15T00:00:00Z"),
    });
    expect(nextTerm({ termEnd: now - 1 }, "annual", now).termStart).toBe(now);
    expect(nextTerm(null, "annual", now).termEnd).toBe(
      Date.parse("2027-12-01T00:00:00Z"),
    );
  });
});

describe("Daraja", () => {
  it("formats the timestamp in East Africa Time and signs the password", () => {
    const ts = darajaTimestamp(Date.parse("2026-12-01T21:05:09Z"));
    expect(ts).toBe("20261202000509");
    expect(atob(darajaPassword("174379", "passkey", ts))).toBe(
      "174379passkey20261202000509",
    );
    expect(msisdn("+254712345678")).toBe("254712345678");
  });
  it("reads a successful and a cancelled callback, and rejects junk", () => {
    expect(
      parseStkCallback({
        Body: {
          stkCallback: {
            MerchantRequestID: "29115-34620561-1",
            CheckoutRequestID: "ws_CO_191220191020363925",
            ResultCode: 0,
            ResultDesc: "The service request is processed successfully.",
            CallbackMetadata: {
              Item: [
                { Name: "Amount", Value: 14900 },
                { Name: "MpesaReceiptNumber", Value: "NLJ7RT61SV" },
                { Name: "PhoneNumber", Value: 254700000000 },
              ],
            },
          },
        },
      }),
    ).toEqual({
      checkoutRequestId: "ws_CO_191220191020363925",
      ok: true,
      resultDesc: "The service request is processed successfully.",
      receipt: "NLJ7RT61SV",
      amount: 14900,
    });
    expect(
      parseStkCallback({
        Body: {
          stkCallback: {
            CheckoutRequestID: "ws_CO_1",
            ResultCode: 1032,
            ResultDesc: "Request cancelled by user",
          },
        },
      }),
    ).toMatchObject({ ok: false, receipt: undefined });
    expect(parseStkCallback({ hello: "world" })).toBeNull();
    expect(parseStkCallback(null)).toBeNull();
  });
  it("keeps the receipt SMS to one segment", () => {
    const sms = receiptMessage({
      school: "A".repeat(80),
      plan: "complete",
      amount: 94_900,
      receipt: "NLJ7RT61SV",
      until: "1 Dec 2027",
    });
    expect(segments(sms)).toBe(1);
  });
});
