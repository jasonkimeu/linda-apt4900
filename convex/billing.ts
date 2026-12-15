/**
 * Billing (docs/ARCHITECTURE.md §6.7, ADR-8). The owner chooses a plan; Linda
 * sends an STK Push to the owner's phone; Daraja's callback (secret path,
 * unsigned) only records what it says, and the plan is activated after STK
 * Push Query confirms. Everything is idempotent on `checkoutRequestId`. A
 * payment Linda cannot confirm is "unconfirmed", never "failed": the owner is
 * told not to pay again while Linda keeps checking. Without Daraja, payments
 * are simulated only where BILLING_SIMULATE=1 (development); elsewhere they
 * are refused.
 */
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  query,
  type QueryCtx,
} from "./_generated/server";
import { appendAudit } from "./lib/auditLog";
import { fail, requireMember } from "./lib/auth";
import {
  maskPhone,
  mpesaPhone,
  nextTerm,
  PLAN_NAMES,
  PRICES,
  PROMPTS_PER_PHONE_PER_DAY,
  PROMPTS_PER_SCHOOL_PER_DAY,
  receiptMessage,
} from "./lib/billing";
import {
  billingSimulated,
  darajaConfigured,
  stkPush,
  stkQuery,
} from "./lib/daraja";
import { sendSms } from "./lib/smsProvider";
import { billing, selfServePlan } from "./validators";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** After this, an unanswered request is failed, or unconfirmed if in doubt. */
const GIVE_UP = 30 * MINUTE;

export const status = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const { member } = await requireMember(ctx, schoolId, "viewer");
    const isOwner = member.role === "owner";
    const [subscription, payments] = await Promise.all([
      ctx.db
        .query("subscriptions")
        .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
        .unique(),
      isOwner
        ? ctx.db
            .query("payments")
            .withIndex("by_school_at", (q) => q.eq("schoolId", schoolId))
            .order("desc")
            .take(10)
        : [],
    ]);
    return {
      available: darajaConfigured() || billingSimulated(),
      simulated: billingSimulated(),
      subscription: subscription && {
        plan: subscription.plan,
        billing: subscription.billing,
        termStart: subscription.termStart,
        termEnd: subscription.termEnd,
      },
      // Payments and the owner's phone: the owner only.
      payments: payments.map((p) => ({
        id: p._id,
        plan: p.plan,
        billing: p.billing,
        amountKes: p.amountKes,
        phone: maskPhone(p.phoneE164),
        status: p.status,
        receipt: p.mpesaReceipt,
        resultDesc: p.resultDesc,
        simulated: p.simulated,
        at: p.at,
      })),
    };
  },
});

/** Records the request (owner only), with the rules that protect payers. */
export const request = internalMutation({
  args: {
    schoolId: v.id("schools"),
    plan: selfServePlan,
    billing,
    phone: v.string(),
  },
  handler: async (ctx, { schoolId, plan, billing, phone }) => {
    const { member, school } = await requireMember(ctx, schoolId, "owner");
    if (!darajaConfigured() && !billingSimulated())
      fail("conflict", "M-Pesa payments are not set up yet.");
    const phoneE164 =
      mpesaPhone(phone) ??
      fail(
        "invalid",
        "That is not an M-Pesa number. Enter a Safaricom mobile, for example 0712 345 678.",
      );
    const now = Date.now();
    const [recent, phoneRecent, current] = await Promise.all([
      ctx.db
        .query("payments")
        .withIndex("by_school_at", (q) =>
          q.eq("schoolId", schoolId).gt("at", now - DAY),
        )
        .take(PROMPTS_PER_SCHOOL_PER_DAY + 1),
      ctx.db
        .query("payments")
        .withIndex("by_phone_at", (q) =>
          q.eq("phoneE164", phoneE164).gt("at", now - DAY),
        )
        .take(PROMPTS_PER_PHONE_PER_DAY + 1),
      ctx.db
        .query("subscriptions")
        .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
        .unique(),
    ]);
    if (recent.some((p) => p.status === "requested"))
      fail(
        "conflict",
        "A payment request is already waiting on a phone. Answer it, or wait for it to expire.",
      );
    if (recent.some((p) => p.status === "unconfirmed"))
      fail(
        "conflict",
        "Linda is still confirming an earlier payment with M-Pesa. Please do not pay again yet.",
      );
    if (recent.length >= PROMPTS_PER_SCHOOL_PER_DAY)
      fail("limit", "Too many payment requests today. Please try tomorrow.");
    if (phoneRecent.length >= PROMPTS_PER_PHONE_PER_DAY)
      fail("limit", "Too many payment requests to this phone today.");
    // A paid term is never re-priced: the plan changes at renewal.
    if (current && current.termEnd > now && current.plan !== plan)
      fail(
        "conflict",
        `Your ${PLAN_NAMES[current.plan]} plan runs until the end of its term. Choose ${PLAN_NAMES[current.plan]} to renew now; you can change plan when the term ends.`,
      );
    const amountKes = PRICES[plan][billing];
    const paymentId = await ctx.db.insert("payments", {
      schoolId,
      plan,
      billing,
      amountKes,
      phoneE164,
      status: "requested",
      simulated: billingSimulated(),
      requestedBy: member._id,
      at: now,
    });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "billing.requested",
      entityType: "payment",
      entityId: paymentId,
      payload: { plan, billing, amountKes },
    });
    return { paymentId, amountKes, phoneE164, school: school.name };
  },
});

export const attach = internalMutation({
  args: { paymentId: v.id("payments"), checkoutRequestId: v.string() },
  handler: (ctx, { paymentId, checkoutRequestId }) =>
    ctx.db.patch(paymentId, { checkoutRequestId }),
});

/** Starts a payment: the owner's phone shows the M-Pesa prompt. */
export const pay = action({
  args: {
    schoolId: v.id("schools"),
    plan: selfServePlan,
    billing,
    phone: v.string(),
  },
  handler: async (ctx, a): Promise<Id<"payments">> => {
    const r = await ctx.runMutation(internal.billing.request, a);
    if (billingSimulated()) {
      const checkoutRequestId = `sim_${crypto.randomUUID()}`;
      await ctx.runMutation(internal.billing.attach, {
        paymentId: r.paymentId,
        checkoutRequestId,
      });
      // Simulated: the "payer" accepts a few seconds later.
      await ctx.scheduler.runAfter(4000, internal.billing.settleAndReceipt, {
        checkoutRequestId,
        ok: true,
        receipt: `SIM${crypto.randomUUID().replace(/-/g, "").slice(0, 7).toUpperCase()}`,
        resultDesc: "Simulated payment",
      });
      return r.paymentId;
    }
    try {
      const { checkoutRequestId } = await stkPush({
        phone: r.phoneE164,
        amount: r.amountKes,
        reference: "LINDA",
        description: `${PLAN_NAMES[a.plan]} ${a.billing}`,
      });
      await ctx.runMutation(internal.billing.attach, {
        paymentId: r.paymentId,
        checkoutRequestId,
      });
      // Confirm early even if the callback never comes (the prompt lasts about a minute).
      await ctx.scheduler.runAfter(90_000, internal.billing.confirm, {
        checkoutRequestId,
      });
    } catch (err) {
      await ctx.runMutation(internal.billing.failRequest, {
        paymentId: r.paymentId,
        resultDesc:
          err instanceof Error ? err.message : "M-Pesa request failed",
      });
      fail("conflict", "M-Pesa did not accept the request. Please try again.");
    }
    return r.paymentId;
  },
});

/** The request never reached the payer: failed, and audited. */
export const failRequest = internalMutation({
  args: { paymentId: v.id("payments"), resultDesc: v.string() },
  handler: async (ctx, { paymentId, resultDesc }) => {
    const p = await ctx.db.get(paymentId);
    if (p?.status !== "requested") return;
    await ctx.db.patch(paymentId, {
      status: "failed",
      resultDesc: resultDesc.slice(0, 200),
      settledAt: Date.now(),
    });
    await appendAudit(ctx, {
      schoolId: p.schoolId,
      actor: p.requestedBy,
      action: "billing.failed",
      entityType: "payment",
      entityId: paymentId,
      payload: { amountKes: p.amountKes, receipt: null },
    });
  },
});

const byCheckoutId = (ctx: Pick<QueryCtx, "db">, checkoutRequestId: string) =>
  ctx.db
    .query("payments")
    .withIndex("by_checkout", (q) =>
      q.eq("checkoutRequestId", checkoutRequestId),
    )
    .unique();

/**
 * What the unsigned callback said; nothing is activated until the query
 * confirms. Returns whether to confirm now.
 */
export const recordCallback = internalMutation({
  args: { checkoutRequestId: v.string(), receipt: v.optional(v.string()) },
  handler: async (ctx, { checkoutRequestId, receipt }) => {
    const p = await byCheckoutId(ctx, checkoutRequestId);
    if (!p) return false;
    const r = receipt?.slice(0, 20);
    // Confirmed first by the query: keep the receipt the callback brings.
    if (p.status === "paid") {
      if (r && !p.mpesaReceipt) await ctx.db.patch(p._id, { mpesaReceipt: r });
      return false;
    }
    if (p.status !== "requested" && p.status !== "unconfirmed") return false;
    if (r && !p.callbackReceipt)
      await ctx.db.patch(p._id, { callbackReceipt: r });
    return true;
  },
});

export const byCheckout = internalQuery({
  args: { checkoutRequestId: v.string() },
  handler: (ctx, { checkoutRequestId }) => byCheckoutId(ctx, checkoutRequestId),
});

export const markUnconfirmed = internalMutation({
  args: { paymentId: v.id("payments"), resultDesc: v.string() },
  handler: async (ctx, { paymentId, resultDesc }) => {
    const p = await ctx.db.get(paymentId);
    if (p?.status !== "requested") return;
    await ctx.db.patch(paymentId, {
      status: "unconfirmed",
      resultDesc: resultDesc.slice(0, 200),
    });
  },
});

/** Asks M-Pesa for the outcome and settles: after the callback, and by the cron. */
export const confirm = internalAction({
  args: { checkoutRequestId: v.string() },
  handler: async (ctx, { checkoutRequestId }) => {
    const p: Doc<"payments"> | null = await ctx.runQuery(
      internal.billing.byCheckout,
      { checkoutRequestId },
    );
    if (!p || p.simulated) return;
    if (p.status !== "requested" && p.status !== "unconfirmed") return;
    const q = await stkQuery(checkoutRequestId);
    if (q.state === "paid" || q.state === "failed") {
      await ctx.runAction(internal.billing.settleAndReceipt, {
        checkoutRequestId,
        ok: q.state === "paid",
        receipt: p.callbackReceipt,
        resultDesc: q.resultDesc,
      });
      return;
    }
    if (p.status !== "requested" || Date.now() - p.at <= GIVE_UP) return;
    // Still no answer after 30 minutes. Only a clean "still processing" with
    // no callback receipt is a failure; any doubt keeps the money safe.
    if (q.state === "pending" && !p.callbackReceipt)
      await ctx.runAction(internal.billing.settleAndReceipt, {
        checkoutRequestId,
        ok: false,
        resultDesc: "No answer from M-Pesa",
      });
    else
      await ctx.runMutation(internal.billing.markUnconfirmed, {
        paymentId: p._id,
        resultDesc: q.resultDesc,
      });
  },
});

/** Settles once (idempotent) and, when paid, activates the plan. */
export const settle = internalMutation({
  args: {
    checkoutRequestId: v.string(),
    ok: v.boolean(),
    receipt: v.optional(v.string()),
    resultDesc: v.string(),
  },
  handler: async (ctx, { checkoutRequestId, ok, receipt, resultDesc }) => {
    const p = await byCheckoutId(ctx, checkoutRequestId);
    if (!p || (p.status !== "requested" && p.status !== "unconfirmed"))
      return null;
    const now = Date.now();
    await ctx.db.patch(p._id, {
      status: ok ? "paid" : "failed",
      mpesaReceipt: ok ? receipt : undefined,
      resultDesc: resultDesc.slice(0, 200),
      settledAt: now,
    });
    await appendAudit(ctx, {
      schoolId: p.schoolId,
      actor: p.requestedBy,
      action: ok ? "billing.paid" : "billing.failed",
      entityType: "payment",
      entityId: p._id,
      payload: { amountKes: p.amountKes, receipt: receipt ?? null },
    });
    if (!ok) return null;
    const current = await ctx.db
      .query("subscriptions")
      .withIndex("by_school", (q) => q.eq("schoolId", p.schoolId))
      .unique();
    const term = nextTerm(current, p.billing, now);
    if (current)
      await ctx.db.patch(current._id, {
        plan: p.plan,
        billing: p.billing,
        termEnd: term.termEnd,
        // A lapsed subscription starts again today.
        termStart: current.termEnd > now ? current.termStart : term.termStart,
        simulated: p.simulated,
      });
    else
      await ctx.db.insert("subscriptions", {
        schoolId: p.schoolId,
        plan: p.plan,
        billing: p.billing,
        ...term,
        simulated: p.simulated,
      });
    const school = await ctx.db.get(p.schoolId);
    return {
      schoolId: p.schoolId,
      phone: p.phoneE164,
      body: receiptMessage({
        school: school?.name ?? "your school",
        plan: p.plan,
        amount: p.amountKes,
        receipt: receipt ?? "confirmed",
        until: new Date(term.termEnd).toLocaleDateString("en-KE", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Africa/Nairobi",
        }),
      }),
    };
  },
});

export const settleAndReceipt = internalAction({
  args: {
    checkoutRequestId: v.string(),
    ok: v.boolean(),
    receipt: v.optional(v.string()),
    resultDesc: v.string(),
  },
  handler: async (ctx, a) => {
    const r = await ctx.runMutation(internal.billing.settle, a);
    if (!r) return;
    const res = await sendSms(r.phone, r.body);
    await ctx.runMutation(internal.campaigns.recordOutbound, {
      schoolId: r.schoolId,
      phone: r.phone,
      body: r.body,
      status: res.status,
      providerMessageId:
        res.status === "failed" ? undefined : res.providerMessageId,
      costKes: res.status === "sent" ? res.costKes : undefined,
      kind: "receipt",
    });
  },
});

export const waiting = internalQuery({
  args: { before: v.number() },
  handler: async (ctx, { before }) => [
    ...(await ctx.db
      .query("payments")
      .withIndex("by_status_at", (q) =>
        q.eq("status", "requested").lt("at", before),
      )
      .take(50)),
    ...(await ctx.db
      .query("payments")
      .withIndex("by_status_at", (q) => q.eq("status", "unconfirmed"))
      .take(50)),
  ],
});

/** Every 5 minutes (crons.ts): confirms payments whose callback never came. */
export const reconcile = internalAction({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const stale = await ctx.runQuery(internal.billing.waiting, {
      before: now - 2 * MINUTE,
    });
    for (const p of stale) {
      if (p.checkoutRequestId && !p.simulated)
        await ctx.runAction(internal.billing.confirm, {
          checkoutRequestId: p.checkoutRequestId,
        });
      else if (now - p.at > GIVE_UP)
        await ctx.runMutation(internal.billing.failRequest, {
          paymentId: p._id,
          resultDesc: p.simulated
            ? "The simulated payment did not complete"
            : "The request never reached M-Pesa",
        });
    }
  },
});
