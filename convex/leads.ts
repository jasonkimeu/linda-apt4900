import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation } from "./_generated/server";
import { QUESTIONS, scoreHealthCheck, type Answer } from "./lib/healthCheck";
import {
  clean,
  isEmail,
  LEAD_RETENTION_MS,
  LIMITS,
  normaliseKenyanPhone,
  PRIVACY_NOTICE_VERSION,
  type LeadErrorCode,
} from "./lib/leads";
import { answer, leadKind, learnerBand, plan } from "./validators";

const HOUR = 60 * 60 * 1000;
/** Whole-site ceiling behind Turnstile; caps the cost of anything that gets through. */
const GLOBAL_PER_HOUR = 60;
/** One school rarely needs more than a couple of enquiries a day. */
const PER_PHONE_PER_DAY = 3;

function fail(code: LeadErrorCode): never {
  throw new ConvexError({ code });
}

function text(value: string, max: number, code: LeadErrorCode): string {
  const s = clean(value);
  if (s.length < 2 || s.length > max) fail(code);
  return s;
}

const leadArgs = v.object({
  kind: leadKind,
  name: v.string(),
  school: v.string(),
  phone: v.string(),
  email: v.optional(v.string()),
  learners: v.optional(learnerBand),
  plan: v.optional(plan),
  message: v.optional(v.string()),
  answers: v.optional(v.record(v.string(), answer)),
  marketingConsent: v.boolean(),
});

/**
 * Public, unauthenticated: the marketing forms call this. It checks the
 * Cloudflare Turnstile token, then `record` validates and stores the lead.
 */
export const submit = action({
  args: {
    lead: leadArgs,
    turnstileToken: v.string(),
    /** Honeypot. Hidden from people; bots fill it in. */
    website: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    // Pretend success so bots learn nothing.
    if (args.website) return null;

    const secret = process.env.TURNSTILE_SECRET;
    if (!secret) fail("unavailable");
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret,
          response: args.turnstileToken,
        }),
      },
    );
    if (!res.ok) fail("unavailable");
    const outcome = (await res.json()) as { success?: boolean };
    if (!outcome.success) fail("challenge_failed");

    await ctx.runMutation(internal.leads.record, args.lead);
    return null;
  },
});

/**
 * Validates, normalises, rate-limits and stores one lead. Internal: only
 * reachable through `submit`, after the Turnstile check.
 */
export const record = internalMutation({
  args: leadArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    const name = text(args.name, LIMITS.name, "invalid_name");
    const school = text(args.school, LIMITS.school, "invalid_school");
    const phone = normaliseKenyanPhone(args.phone) ?? fail("invalid_phone");

    const email = clean(args.email ?? "").toLowerCase() || undefined;
    if (email && !isEmail(email)) fail("invalid_email");

    const message = args.message?.trim() || undefined;
    if (message && message.length > LIMITS.message) fail("invalid_message");

    // Answers belong only to Health Check reports, and must be complete. The
    // score is recomputed here, so a stored score always matches its answers.
    let healthCheck:
      { score: number; answers: Record<string, Answer> } | undefined;
    if ((args.kind === "health_check") !== (args.answers !== undefined))
      fail("invalid_answers");
    if (args.answers) {
      const { score, answered } = scoreHealthCheck(args.answers);
      if (
        answered !== QUESTIONS.length ||
        Object.keys(args.answers).length !== answered
      )
        fail("invalid_answers");
      healthCheck = { score, answers: args.answers };
    }

    const now = Date.now();
    const recent = await ctx.db
      .query("leads")
      .withIndex("by_creation_time", (q) => q.gt("_creationTime", now - HOUR))
      .take(GLOBAL_PER_HOUR);
    if (recent.length >= GLOBAL_PER_HOUR) fail("busy");

    const samePhone = await ctx.db
      .query("leads")
      .withIndex("by_phone", (q) =>
        q.eq("phone", phone).gt("_creationTime", now - 24 * HOUR),
      )
      .take(PER_PHONE_PER_DAY);
    if (samePhone.length >= PER_PHONE_PER_DAY) fail("too_many");

    await ctx.db.insert("leads", {
      kind: args.kind,
      name,
      school,
      phone,
      email,
      learners: args.learners,
      plan: args.plan,
      message,
      healthCheck,
      marketingConsent: args.marketingConsent,
      privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    });
    return null;
  },
});

const PURGE_BATCH = 200;

/**
 * Daily (convex/crons.ts): deletes unconverted leads older than 12 months.
 * Walks the expired range in creation order, so converted leads that are kept
 * never stall the next page.
 */
export const purgeExpired = internalMutation({
  args: { after: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { after }) => {
    const cutoff = Date.now() - LEAD_RETENTION_MS;
    const page = await ctx.db
      .query("leads")
      .withIndex("by_creation_time", (q) =>
        q.gt("_creationTime", after ?? 0).lt("_creationTime", cutoff),
      )
      .take(PURGE_BATCH);
    for (const lead of page) {
      if (lead.convertedAt === undefined) await ctx.db.delete(lead._id);
    }
    const last = page.at(-1);
    if (page.length === PURGE_BATCH && last) {
      await ctx.scheduler.runAfter(0, internal.leads.purgeExpired, {
        after: last._creationTime,
      });
    }
    return null;
  },
});

/**
 * Erasure on request (Data Protection Act 2019, s. 40; /privacy §6). Internal
 * only: run from the Convex dashboard or
 * `bunx convex run --prod leads:eraseByPhone '{"phone":"0712345678"}'`.
 * Returns how many enquiries were deleted.
 */
export const eraseByPhone = internalMutation({
  args: { phone: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const phone = normaliseKenyanPhone(args.phone) ?? fail("invalid_phone");
    const rows = await ctx.db
      .query("leads")
      .withIndex("by_phone", (q) => q.eq("phone", phone))
      .collect();
    for (const row of rows) await ctx.db.delete(row._id);
    return rows.length;
  },
});
