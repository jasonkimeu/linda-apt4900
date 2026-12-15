/**
 * Recording consent (docs/ARCHITECTURE.md §6.2) from the three channels:
 * SMS replies (`receiveSms`), the consent page (`pageContext`, `answerByLink`)
 * and staff entering a signed paper slip (`recordOnPaper`). Every path ends
 * in `recordDecisions`, which writes records, status and the audit event
 * together.
 */
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  type MutationCtx,
} from "./_generated/server";
import { appendAudit } from "./lib/auditLog";
import { fail, own, requireMember } from "./lib/auth";
import {
  currentStatus,
  needsReconsent,
  outsideQuietHours,
} from "./lib/consent";
import {
  recordDecisions,
  setRequestStatus,
  summarise,
  type DecisionInput,
} from "./lib/consentWrite";
import { normaliseKenyanPhone } from "./lib/leads";
import { consentHubEnabled, requireConsentHub } from "./lib/residency";
import { displayName } from "./lib/roster";
import {
  confirmationMessage,
  helpMessage,
  parseReply,
  refOf,
  segments,
} from "./lib/sms";
import { MAX_CAMPAIGNS } from "./campaigns";
import { learnersOf, MAX_LEARNERS } from "./learners";
import { consentDecision } from "./validators";

const DAY = 86_400_000;

/** The newest request with this code whose guardian owns the sending phone. */
async function requestFor(ctx: MutationCtx, ref: string, phone: string) {
  const rows = await ctx.db
    .query("consentRequests")
    .withIndex("by_refCode", (q) => q.eq("refCode", ref))
    .order("desc")
    .take(20);
  for (const r of rows) {
    const g = await ctx.db.get(r.guardianId);
    if (g?.phoneE164 === phone) return r;
  }
  return null;
}

/** Closed for granting: past its date, closed, or the learner has left. */
async function closedForGrants(ctx: MutationCtx, r: Doc<"consentRequests">) {
  if (r.status === "closed" || r.expiresAt <= Date.now()) return true;
  const learner = await ctx.db.get(r.learnerId);
  return learner?.status !== "active";
}

type Reply = {
  schoolId: Id<"schools">;
  requestId: Id<"consentRequests">;
  phone: string;
  body: string;
};

/**
 * One inbound SMS. Idempotent on the provider's message id. Returns the reply
 * to send, or null. Messages that match no guardian get no reply, so the
 * shortcode cannot be used to probe reference codes.
 */
export const receiveSms = internalMutation({
  args: { from: v.string(), text: v.string(), providerMessageId: v.string() },
  handler: async (ctx, a): Promise<Reply | null> => {
    if (!consentHubEnabled()) return null;
    const seen = await ctx.db
      .query("smsMessages")
      .withIndex("by_provider_id", (q) =>
        q.eq("providerMessageId", a.providerMessageId),
      )
      .first();
    if (seen) return null;

    const phone = normaliseKenyanPhone(a.from) ?? a.from.slice(0, 20);
    const body = a.text.slice(0, 480);
    const ref = refOf(body);
    const request = ref ? await requestFor(ctx, ref, phone) : null;
    const smsId = await ctx.db.insert("smsMessages", {
      schoolId: request?.schoolId,
      direction: "in",
      phoneE164: phone,
      body,
      providerMessageId: a.providerMessageId,
      status: "received",
      segments: segments(body),
      requestId: request?._id,
      kind: "inbound",
      at: Date.now(),
    });
    if (!request) return null;
    const reply = (text: string): Reply => ({
      schoolId: request.schoolId,
      requestId: request._id,
      phone,
      body: text,
    });

    const n = request.purposeIds.length;
    const parsed = parseReply(body, n);
    if (!parsed.ok) return reply(helpMessage(request.refCode, n));

    const decisions: DecisionInput[] =
      parsed.kind === "withdraw"
        ? request.purposeIds.map((purposeId) => ({
            purposeId,
            decision: "withdrawn",
          }))
        : parsed.kind === "all"
          ? request.purposeIds.map((purposeId) => ({
              purposeId,
              decision: parsed.answer,
            }))
          : parsed.answers.map((x) => ({
              purposeId: request.purposeIds[x.item - 1]!,
              decision: x.answer,
            }));
    // After closing, refusals and withdrawals still count (DPA s. 32(2)); grants need a new request.
    const closed = await closedForGrants(ctx, request);
    const allowed = closed
      ? decisions.filter((d) => d.decision !== "granted")
      : decisions;
    const dropped = allowed.length < decisions.length;

    const learner = await ctx.db.get(request.learnerId);
    const written = await recordDecisions(ctx, {
      schoolId: request.schoolId,
      learnerId: request.learnerId,
      guardianId: request.guardianId,
      decisions: allowed,
      channel: "sms",
      request,
      phoneE164: phone,
      smsMessageId: smsId,
    });
    const child = learner
      ? displayName(learner.firstName, learner.lastInitial)
      : "your child";
    const closedNote = `This request has closed, so a YES cannot be recorded. Please contact the school to give consent.`;
    if (allowed.length === 0 && dropped)
      return reply(
        `${closedNote} To withdraw reply LINDA ${request.refCode} ONDOA.`,
      );
    if (parsed.kind === "withdraw" && written.length === 0)
      return reply(`There was no consent to withdraw for ${child}.`);
    const confirmation = confirmationMessage({
      child,
      ref: request.refCode,
      summary: summarise(request.purposeIds, allowed),
    });
    return reply(dropped ? `${confirmation} ${closedNote}` : confirmation);
  },
});

const FAILED = new Set(["Failed", "Rejected", "AbsentSubscriber", "Expired"]);

/** Delivery reports. Only a failed *request* SMS leads to a retry, then a paper slip. */
export const deliveryReport = internalMutation({
  args: { providerMessageId: v.string(), status: v.string() },
  handler: async (ctx, { providerMessageId, status }) => {
    const msg = await ctx.db
      .query("smsMessages")
      .withIndex("by_provider_id", (q) =>
        q.eq("providerMessageId", providerMessageId),
      )
      .first();
    if (!msg || msg.direction !== "out" || msg.status === "failed") return;
    if (status === "Success")
      return void (await ctx.db.patch(msg._id, { status: "delivered" }));
    if (!FAILED.has(status)) return;
    await ctx.db.patch(msg._id, { status: "failed" });
    if (msg.kind !== "request" || !msg.requestId) return;
    const r = await ctx.db.get(msg.requestId);
    if (!r || r.status !== "sent") return;
    if (r.sendAttempts >= 2)
      await setRequestStatus(ctx, r, "failed", { nextReminderAt: undefined });
    else
      await setRequestStatus(ctx, r, "queued", {
        nextReminderAt: outsideQuietHours(Date.now() + 15 * 60_000),
      });
  },
});

// ----------------------------------------------------------- Consent page

export const pageContext = internalQuery({
  args: { tokenHash: v.string() },
  handler: async (ctx, { tokenHash }) => {
    if (!consentHubEnabled()) return null;
    const r = await ctx.db
      .query("consentRequests")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
      .unique();
    if (!r) return null;
    const [school, learner, statusRows] = await Promise.all([
      ctx.db.get(r.schoolId),
      ctx.db.get(r.learnerId),
      ctx.db
        .query("consentRecords")
        .withIndex("by_school_learner", (q) =>
          q.eq("schoolId", r.schoolId).eq("learnerId", r.learnerId),
        )
        .take(500),
    ]);
    if (!school || !learner) return null;
    // This guardian's own latest answers (the page is theirs, not the household's).
    const mine = statusRows.filter((x) => x.guardianId === r.guardianId);
    const purposes = await Promise.all(
      r.purposeIds.map((id) => ctx.db.get(id)),
    );
    const now = Date.now();
    return {
      school: school.name,
      child: displayName(learner.firstName, learner.lastInitial),
      // A learner who left can still be withdrawn from everything, nothing else.
      expired:
        r.status === "closed" ||
        r.expiresAt <= now ||
        learner.status !== "active",
      purposes: purposes.flatMap((p) => {
        if (!p) return [];
        const last = mine
          .filter((x) => x.purposeId === p._id)
          .sort((a, b) => b.at - a.at)[0];
        const row = last && {
          status:
            last.decision === "granted"
              ? ("granted" as const)
              : ("refused" as const),
          grantedAt: last.at,
        };
        return [
          {
            id: p._id,
            title: p.title,
            description: p.plainDescription,
            current: currentStatus(row, p.validMonths, now),
          },
        ];
      }),
    };
  },
});

export const answerByLink = internalMutation({
  args: {
    tokenHash: v.string(),
    answers: v.array(
      v.object({ purposeId: v.id("purposes"), decision: consentDecision }),
    ),
  },
  handler: async (ctx, { tokenHash, answers }) => {
    if (!consentHubEnabled()) return { ok: false as const };
    const r = await ctx.db
      .query("consentRequests")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
      .unique();
    if (!r) return { ok: false as const };
    const closed = await closedForGrants(ctx, r);
    const allowed = answers.filter(
      (x) =>
        r.purposeIds.includes(x.purposeId) &&
        // The link keeps working for withdrawal and refusal after it closes.
        (!closed || x.decision !== "granted"),
    );
    const written = await recordDecisions(ctx, {
      schoolId: r.schoolId,
      learnerId: r.learnerId,
      guardianId: r.guardianId,
      decisions: allowed,
      channel: "link",
      request: r,
    });
    return { ok: true as const, written: written.length, closed };
  },
});

// ------------------------------------------------------------ Paper slips

export const generateUploadUrl = mutation({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    await requireMember(ctx, schoolId, "data_lead");
    requireConsentHub();
    return await ctx.storage.generateUploadUrl();
  },
});

/** Staff record a decision from a signed paper slip; the scan is required evidence. */
export const recordOnPaper = mutation({
  args: {
    schoolId: v.id("schools"),
    learnerId: v.id("learners"),
    guardianId: v.id("guardians"),
    decisions: v.array(
      v.object({ purposeId: v.id("purposes"), decision: consentDecision }),
    ),
    evidenceFileId: v.id("_storage"),
  },
  handler: async (ctx, a) => {
    const { member } = await requireMember(ctx, a.schoolId, "data_lead");
    requireConsentHub();
    await own(ctx, a.schoolId, a.learnerId);
    await own(ctx, a.schoolId, a.guardianId);
    const link = (
      await ctx.db
        .query("guardianships")
        .withIndex("by_school_learner", (q) =>
          q.eq("schoolId", a.schoolId).eq("learnerId", a.learnerId),
        )
        .take(10)
    ).some((l) => l.guardianId === a.guardianId);
    if (!link) fail("invalid", "This guardian is not linked to this learner.");
    const file = await ctx.db.system.get(a.evidenceFileId);
    if (!file) fail("invalid", "Upload the signed slip first.");
    if (file.size > 10 * 1024 * 1024)
      fail("invalid", "The scan must be under 10 MB.");
    if (!/^(image\/|application\/pdf$)/.test(file.contentType ?? ""))
      fail("invalid", "The scan must be a photo (JPEG or PNG) or a PDF.");
    // A slip is evidence for one entry only.
    const used = await ctx.db
      .query("consentRecords")
      .withIndex("by_evidence", (q) => q.eq("evidenceFileId", a.evidenceFileId))
      .first();
    if (used) fail("conflict", "This scan is already recorded.");
    if (a.decisions.length === 0)
      fail("invalid", "Choose an answer for at least one purpose.");
    for (const d of a.decisions) await own(ctx, a.schoolId, d.purposeId);
    // Answer any open request for this guardian and child, so reminders stop.
    const open = (
      await ctx.db
        .query("consentRequests")
        .withIndex("by_school_learner", (q) =>
          q.eq("schoolId", a.schoolId).eq("learnerId", a.learnerId),
        )
        .take(200)
    ).find(
      (r) =>
        r.guardianId === a.guardianId &&
        (r.status === "sent" || r.status === "failed" || r.status === "queued"),
    );
    return await recordDecisions(ctx, {
      schoolId: a.schoolId,
      learnerId: a.learnerId,
      guardianId: a.guardianId,
      decisions: a.decisions,
      channel: "staff",
      actor: member._id,
      request: open,
      evidenceFileId: a.evidenceFileId,
    });
  },
});

// ------------------------------------------------- Re-consent autopilot

/** Daily (crons.ts): one mutation per school, so no transaction reads every school's records. */
export const draftReconsentAll = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (!consentHubEnabled()) return;
    const schools = await ctx.db.query("schools").take(5000);
    for (const s of schools)
      await ctx.scheduler.runAfter(0, internal.consent.draftReconsent, {
        schoolId: s._id,
      });
  },
});

/**
 * Drafts a renewal campaign for purposes where a learner's *current* grant
 * lapses within 30 days or agreed to older wording. Only those learners'
 * classes are asked, never parents who refused. Skips a purpose that already
 * has an automatic draft or was sent in the last 30 days, so drafts never
 * repeat while parents are still answering. Staff send it; nothing is
 * automatic towards parents.
 */
export const draftReconsent = internalMutation({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const now = Date.now();
    const [purposes, campaigns, learners] = await Promise.all([
      ctx.db
        .query("purposes")
        .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
        .take(30),
      ctx.db
        .query("consentCampaigns")
        .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
        .take(MAX_CAMPAIGNS * 2),
      learnersOf(ctx, schoolId),
    ]);
    const active = new Map(
      learners.filter((l) => l.status === "active").map((l) => [l._id, l]),
    );
    const busy = new Set(
      campaigns
        .filter(
          (c) =>
            (c.status === "draft" && c.auto) ||
            (c.status === "dismissed" && c._creationTime > now - 90 * DAY) ||
            (c.sentAt ?? 0) > now - 30 * DAY,
        )
        .flatMap((c) => c.purposeIds),
    );
    const due: {
      purpose: Doc<"purposes">;
      classes: Set<string>;
      learners: Set<Id<"learners">>;
    }[] = [];
    for (const p of purposes.filter((x) => x.active && !busy.has(x._id))) {
      const rows = await ctx.db
        .query("consentStatus")
        .withIndex("by_school_purpose", (q) =>
          q.eq("schoolId", schoolId).eq("purposeId", p._id),
        )
        .take(MAX_LEARNERS);
      const classes = new Set<string>();
      const learnerIds = new Set<Id<"learners">>();
      for (const r of rows) {
        const l = active.get(r.learnerId);
        if (!l || r.status !== "granted" || r.grantedAt === undefined) continue;
        if (
          needsReconsent(r.grantedAt, p.validMonths, now) ||
          (r.noticeVersion ?? 0) < p.noticeVersion
        ) {
          classes.add(l.className);
          learnerIds.add(l._id);
        }
      }
      if (classes.size > 0)
        due.push({ purpose: p, classes, learners: learnerIds });
    }
    // Dismissed drafts do not use up room, as in roomForCampaign.
    let room =
      MAX_CAMPAIGNS - campaigns.filter((c) => c.status !== "dismissed").length;
    for (let i = 0; i < due.length && room > 0; i += 3, room--) {
      const group = due.slice(i, i + 3);
      const id = await ctx.db.insert("consentCampaigns", {
        schoolId,
        title:
          `Renew consent: ${group.map((g) => g.purpose.title).join(", ")}`.slice(
            0,
            80,
          ),
        purposeIds: group.map((g) => g.purpose._id),
        classes: [...new Set(group.flatMap((g) => [...g.classes]))].sort(),
        // Only the learners whose grant is due, never parents who refused.
        learnerIds: [...new Set(group.flatMap((g) => [...g.learners]))],
        status: "draft",
        auto: true,
        createdBy: "system",
      });
      await appendAudit(ctx, {
        schoolId,
        actor: "system",
        action: "campaign.drafted",
        entityType: "campaign",
        entityId: id,
        payload: { purposeIds: group.map((g) => g.purpose._id) },
      });
    }
  },
});

// --------------------------------------------------------- SMS retention

const PURGE_PAGE = 500;

/**
 * Daily: SMS from numbers that matched no guardian go after 30 days; every
 * other message after 13 months (consent records keep the phone and time as
 * evidence; docs/ARCHITECTURE.md §6.8).
 */
export const purgeSms = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const [expired, unmatched] = await Promise.all([
      ctx.db
        .query("smsMessages")
        .withIndex("by_at", (q) => q.lte("at", now - 395 * DAY))
        .take(PURGE_PAGE),
      ctx.db
        .query("smsMessages")
        .withIndex("by_school_at", (q) =>
          q.eq("schoolId", undefined).lte("at", now - 30 * DAY),
        )
        .take(PURGE_PAGE),
    ]);
    // Both pages hold only rows due for deletion, so a full page means more.
    const gone = [...expired, ...unmatched];
    for (const m of new Map(gone.map((x) => [x._id, x])).values())
      await ctx.db.delete(m._id);
    if (expired.length === PURGE_PAGE || unmatched.length === PURGE_PAGE)
      await ctx.scheduler.runAfter(0, internal.consent.purgeSms, {});
  },
});
