// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { addMonths } from "./lib/billing";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts"]);

const key = btoa(
  String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i)),
);
const person = (subject: string, email: string) => ({
  subject,
  tokenIdentifier: `clerk|${subject}`,
  email,
  emailVerified: true,
  two_factor_enabled: true,
});
const owner = person("u-owner", "owner@school.example");
const lead = person("u-lead", "lead@school.example");
const SECRET = "m".repeat(40);
const NOW = Date.parse("2026-12-01T07:00:00Z");
const MINUTE = 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.stubEnv("AUDIT_KEY", key);
  vi.stubEnv("AUDIT_KEY_ID", "test-k1");
});
afterEach(() => vi.useRealTimers());

async function setup() {
  const t = convexTest(schema, modules);
  const asOwner = t.withIdentity(owner);
  const schoolId = await asOwner.mutation(api.schools.create, {
    name: "Mwangaza Academy",
    county: "Nairobi City",
    yourName: "Grace W.",
  });
  await asOwner.mutation(api.members.invite, {
    schoolId,
    email: lead.email,
    name: "Data Lead",
    role: "data_lead",
  });
  await t.withIdentity(lead).mutation(api.members.acceptInvites, {});
  return { t, asOwner, schoolId };
}
const args = (schoolId: Awaited<ReturnType<typeof setup>>["schoolId"]) => ({
  schoolId,
  plan: "essentials" as const,
  billing: "termly" as const,
  phone: "0712 345 678",
});

describe("without Daraja", () => {
  it("refuses payments unless simulation is switched on (never free plans)", async () => {
    const { asOwner, schoolId } = await setup();
    await expect(
      asOwner.action(api.billing.pay, args(schoolId)),
    ).rejects.toThrow(/not set up/);
    expect(
      (await asOwner.query(api.billing.status, { schoolId })).available,
    ).toBe(false);
  });

  it("simulates end to end where BILLING_SIMULATE=1, owner only", async () => {
    vi.stubEnv("BILLING_SIMULATE", "1");
    const { t, asOwner, schoolId } = await setup();
    await expect(
      t.withIdentity(lead).action(api.billing.pay, args(schoolId)),
    ).rejects.toThrow(/forbidden/);
    // A landline is not an M-Pesa number.
    await expect(
      asOwner.action(api.billing.pay, {
        ...args(schoolId),
        phone: "020 123 4567",
      }),
    ).rejects.toThrow(/not an M-Pesa number/);
    await asOwner.action(api.billing.pay, args(schoolId));
    await expect(
      asOwner.action(api.billing.pay, args(schoolId)),
    ).rejects.toThrow(/already waiting/);
    let s = await asOwner.query(api.billing.status, { schoolId });
    expect(s).toMatchObject({ available: true, simulated: true });
    expect(s.payments[0]).toMatchObject({
      status: "requested",
      phone: "+254 7•• ••• 678",
    });
    // Others see the plan, not the owner's payments.
    expect(
      (await t.withIdentity(lead).query(api.billing.status, { schoolId }))
        .payments,
    ).toEqual([]);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    s = await asOwner.query(api.billing.status, { schoolId });
    expect(s.payments[0]!.receipt).toMatch(/^SIM[0-9A-F]{7}$/);
    expect(s.subscription).toMatchObject({
      plan: "essentials",
      billing: "termly",
    });
    expect(s.subscription!.termEnd).toBe(
      addMonths(s.subscription!.termStart, 4),
    );
    // A paid term is not re-priced: another plan waits for renewal.
    await expect(
      asOwner.action(api.billing.pay, { ...args(schoolId), plan: "complete" }),
    ).rejects.toThrow(/change plan when the term ends/);
    const sms = await t.run((ctx) => ctx.db.query("smsMessages").collect());
    expect(sms.map((m) => m.kind)).toEqual(["receipt"]);
    expect((await asOwner.action(api.audit.verify, { schoolId })).intact).toBe(
      true,
    );
  });

  it("limits prompts per phone per day", async () => {
    vi.stubEnv("BILLING_SIMULATE", "1");
    const { t, asOwner, schoolId } = await setup();
    const member = await t.run(
      async (ctx) => (await ctx.db.query("memberships").first())!._id,
    );
    for (let i = 0; i < 5; i++) {
      await t.run((ctx) =>
        ctx.db.insert("payments", {
          schoolId,
          plan: "essentials",
          billing: "termly",
          amountKes: 14_900,
          phoneE164: "+254712345678",
          status: "failed",
          simulated: true,
          requestedBy: member,
          at: NOW - (i + 1) * MINUTE,
        }),
      );
    }
    await expect(
      asOwner.action(api.billing.pay, args(schoolId)),
    ).rejects.toThrow(/Too many payment requests to this phone/);
  });
});

describe("Daraja (credentials set, network stubbed)", () => {
  type Query = "paid" | "cancelled" | "processing" | "down";
  function daraja(query: () => Query) {
    vi.stubEnv("DARAJA_CONSUMER_KEY", "k");
    vi.stubEnv("DARAJA_CONSUMER_SECRET", "s");
    vi.stubEnv("DARAJA_SHORTCODE", "174379");
    vi.stubEnv("DARAJA_PASSKEY", "pk");
    vi.stubEnv("DARAJA_CALLBACK_SECRET", SECRET);
    const calls: string[] = [];
    let pushes = 0;
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(new URL(url).pathname);
      if (url.includes("/oauth/"))
        return new Response(JSON.stringify({ access_token: "token" }));
      if (url.includes("/stkpush/"))
        return new Response(
          JSON.stringify({
            ResponseCode: "0",
            CheckoutRequestID:
              ++pushes === 1 ? "ws_CO_TEST" : `ws_CO_TEST${pushes}`,
          }),
        );
      const q = query();
      if (q === "down") throw new Error("ECONNRESET");
      if (q === "processing")
        return new Response(
          JSON.stringify({
            errorCode: "500.001.1001",
            errorMessage: "The transaction is being processed",
          }),
          { status: 500 },
        );
      return new Response(
        JSON.stringify({
          ResultCode: q === "paid" ? "0" : "1032",
          ResultDesc: q === "paid" ? "Processed" : "Cancelled by user",
        }),
      );
    });
    return calls;
  }
  const callback = (ok: boolean) =>
    JSON.stringify({
      Body: {
        stkCallback: {
          CheckoutRequestID: "ws_CO_TEST",
          ResultCode: ok ? 0 : 1032,
          ResultDesc: ok ? "Processed" : "Cancelled",
          CallbackMetadata: ok
            ? { Item: [{ Name: "MpesaReceiptNumber", Value: "NLJ7RT61SV" }] }
            : undefined,
        },
      },
    });
  const pay = (s: Awaited<ReturnType<typeof setup>>) =>
    s.asOwner.action(api.billing.pay, {
      ...args(s.schoolId),
      plan: "complete",
      billing: "annual",
    });

  it("activates only after STK Push Query confirms, once", async () => {
    const s = await setup();
    const calls = daraja(() => "paid");
    await pay(s);
    expect(calls).toContain("/mpesa/stkpush/v1/processrequest");
    expect(
      (
        await s.t.fetch("/pay/callback/wrong", {
          method: "POST",
          body: callback(true),
        })
      ).status,
    ).toBe(404);
    for (let i = 0; i < 2; i++) {
      const res = await s.t.fetch(`/pay/callback/${SECRET}`, {
        method: "POST",
        body: callback(true),
      });
      expect(await res.json()).toEqual({
        ResultCode: 0,
        ResultDesc: "Accepted",
      });
      await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    }
    const st = await s.asOwner.query(api.billing.status, {
      schoolId: s.schoolId,
    });
    expect(st.payments).toHaveLength(1);
    expect(st.payments[0]).toMatchObject({
      status: "paid",
      receipt: "NLJ7RT61SV",
      amountKes: 94_900,
    });
    expect(st.subscription!.termEnd).toBe(
      addMonths(st.subscription!.termStart, 12),
    );
    expect(
      await s.t.run((ctx) => ctx.db.query("smsMessages").collect()),
    ).toHaveLength(1);
  });

  it("never trusts a callback the query contradicts (ADR-8)", async () => {
    const s = await setup();
    daraja(() => "cancelled");
    await pay(s);
    await s.t.fetch(`/pay/callback/${SECRET}`, {
      method: "POST",
      body: callback(true),
    });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    const st = await s.asOwner.query(api.billing.status, {
      schoolId: s.schoolId,
    });
    expect(st.payments[0]!.status).toBe("failed");
    expect(st.subscription).toBeNull();
  });

  it("fails a request still processing after 30 minutes, and never fails one it cannot check", async () => {
    const s = await setup();
    let answer: Query = "processing";
    daraja(() => answer);
    await pay(s);
    await s.t.finishAllScheduledFunctions(vi.runAllTimers); // the 90-second check: still processing
    let st = await s.asOwner.query(api.billing.status, {
      schoolId: s.schoolId,
    });
    expect(st.payments[0]!.status).toBe("requested");
    vi.setSystemTime(new Date(NOW + 31 * MINUTE));
    await s.t.action(internal.billing.reconcile, {});
    st = await s.asOwner.query(api.billing.status, { schoolId: s.schoolId });
    expect(st.payments[0]).toMatchObject({
      status: "failed",
      resultDesc: "No answer from M-Pesa",
    });

    // Daraja unreachable past 30 minutes: unconfirmed, never failed.
    vi.setSystemTime(new Date(NOW + 2 * 24 * 60 * MINUTE));
    answer = "down";
    await pay(s);
    vi.setSystemTime(new Date(Date.now() + 31 * MINUTE));
    await s.t.action(internal.billing.reconcile, {});
    st = await s.asOwner.query(api.billing.status, { schoolId: s.schoolId });
    expect(st.payments[0]!.status).toBe("unconfirmed");
    await expect(pay(s)).rejects.toThrow(/do not pay again/);
    // Daraja back: the cron confirms it and the plan activates.
    answer = "paid";
    await s.t.action(internal.billing.reconcile, {});
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    st = await s.asOwner.query(api.billing.status, { schoolId: s.schoolId });
    expect(st.payments[0]!.status).toBe("paid");
    expect(st.subscription).not.toBeNull();
  });
});
