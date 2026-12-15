/**
 * Consent campaigns (docs/ARCHITECTURE.md §6.2): staff choose purposes and
 * classes; Linda sends each guardian one SMS per child with a reference code
 * and a private link, reminds on days 3 and 7, and closes after 30 days.
 *
 * Request status machine (setRequestStatus keeps campaign counters):
 *   queued ─send ok→ sent ─answer→ answered
 *   queued ─send failed→ queued (one retry in 15 min) ─failed again→ failed
 *   sent ─delivery report failed→ queued (retry) or failed (after 2 attempts)
 *   failed ─paper slip→ answered;  queued|sent ─30 days or learner left→ closed
 */
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { appendAudit } from "./lib/auditLog";
import { fail, own, requireMember, text } from "./lib/auth";
import {
  currentStatus,
  nextReminderAt,
  outsideQuietHours,
} from "./lib/consent";
import { setRequestStatus } from "./lib/consentWrite";
import { MAX_PURPOSES_PER_CAMPAIGN } from "./lib/purposes";
import { requireConsentHub } from "./lib/residency";
import { displayName } from "./lib/roster";
import {
  hashToken,
  newRefCode,
  newToken,
  reminderMessage,
  requestMessage,
  segments,
} from "./lib/sms";
import { sendSms } from "./lib/smsProvider";
import {
  capped,
  groupBy,
  guardiansOf,
  learnersOf,
  linksOf,
  MAX_LEARNERS,
} from "./learners";

const CAMPAIGN_DAYS = 30;
const DAY = 86_400_000;
const RETRY_MS = 15 * 60_000;
export const MAX_CAMPAIGNS = 200;
const MAX_REQUESTS = MAX_LEARNERS * 3;

const consentBaseUrl = () =>
  (
    process.env.CONSENT_BASE_URL ?? "https://linda.jasonkimeu.workers.dev/c/"
  ).replace(/\/?$/, "/");

const requestsOf = (
  ctx: QueryCtx,
  schoolId: Id<"schools">,
  campaignId: Id<"consentCampaigns">,
) =>
  ctx.db
    .query("consentRequests")
    .withIndex("by_school_campaign", (q) =>
      q.eq("schoolId", schoolId).eq("campaignId", campaignId),
    )
    .take(MAX_REQUESTS);

// ------------------------------------------------------------------ Reads

/** Campaigns, newest first, with their stored counters (no per-request reads). */
export const list = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    await requireMember(ctx, schoolId, "viewer");
    return await ctx.db
      .query("consentCampaigns")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .order("desc")
      .take(60)
      .then((rows) =>
        rows.filter((c) => c.status !== "dismissed").slice(0, 50),
      );
  },
});

/** One campaign's answers per purpose, among the learners it reached. */
export const stats = query({
  args: { schoolId: v.id("schools"), campaignId: v.id("consentCampaigns") },
  handler: async (ctx, { schoolId, campaignId }) => {
    await requireMember(ctx, schoolId, "viewer");
    const c = await own(ctx, schoolId, campaignId);
    const requests = await requestsOf(ctx, schoolId, campaignId);
    const learnerIds = new Set(requests.map((r) => r.learnerId));
    const now = Date.now();
    return await Promise.all(
      c.purposeIds.map(async (purposeId) => {
        const p = await ctx.db.get(purposeId);
        const rows = await ctx.db
          .query("consentStatus")
          .withIndex("by_school_purpose", (q) =>
            q.eq("schoolId", schoolId).eq("purposeId", purposeId),
          )
          .take(MAX_LEARNERS);
        const byLearner = new Map(rows.map((r) => [r.learnerId, r]));
        const t = {
          purposeId,
          granted: 0,
          refused: 0,
          pending: 0,
          total: learnerIds.size,
        };
        for (const id of learnerIds)
          t[currentStatus(byLearner.get(id), p?.validMonths ?? 12, now)]++;
        return t;
      }),
    );
  },
});

/** Requests whose SMS could not be delivered: collect a paper slip. */
export const failures = query({
  args: { schoolId: v.id("schools"), campaignId: v.id("consentCampaigns") },
  handler: async (ctx, { schoolId, campaignId }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    await own(ctx, schoolId, campaignId);
    const failed = (await requestsOf(ctx, schoolId, campaignId))
      .filter((r) => r.status === "failed")
      .slice(0, 200);
    const seePhones = member.role === "owner" || member.role === "data_lead";
    return await Promise.all(
      failed.map(async (r) => {
        const [l, g] = await Promise.all([
          ctx.db.get(r.learnerId),
          ctx.db.get(r.guardianId),
        ]);
        return {
          requestId: r._id,
          learnerId: r.learnerId,
          guardianId: r.guardianId,
          child: l ? displayName(l.firstName, l.lastInitial) : "",
          className: l?.className ?? "",
          guardian: g?.name ?? "",
          phone: seePhones ? (g?.phoneE164 ?? "") : "",
        };
      }),
    );
  },
});

// ----------------------------------------------------------------- Writes

async function activePurposes(
  ctx: MutationCtx,
  schoolId: Id<"schools">,
  ids: Id<"purposes">[],
) {
  const purposes: Doc<"purposes">[] = [];
  for (const id of ids) {
    const p = await own(ctx, schoolId, id);
    if (!p.active) fail("invalid", `"${p.title}" is archived.`);
    purposes.push(p);
  }
  return purposes;
}

export async function roomForCampaign(
  ctx: MutationCtx,
  schoolId: Id<"schools">,
) {
  const existing = await ctx.db
    .query("consentCampaigns")
    .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
    .take(MAX_CAMPAIGNS * 2);
  // Dismissed renewal drafts do not use up the school's campaign room.
  if (existing.filter((c) => c.status !== "dismissed").length >= MAX_CAMPAIGNS)
    fail("limit", `A school can keep up to ${MAX_CAMPAIGNS} campaigns.`);
  return existing;
}

export const create = mutation({
  args: {
    schoolId: v.id("schools"),
    title: v.string(),
    purposeIds: v.array(v.id("purposes")),
    classes: v.array(v.string()),
  },
  handler: async (ctx, { schoolId, ...a }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const purposeIds = [...new Set(a.purposeIds)];
    if (
      purposeIds.length === 0 ||
      purposeIds.length > MAX_PURPOSES_PER_CAMPAIGN
    )
      fail(
        "invalid",
        `Choose 1 to ${MAX_PURPOSES_PER_CAMPAIGN} purposes, so the SMS stays short.`,
      );
    if (a.classes.length > 100) fail("invalid", "Choose at most 100 classes.");
    await activePurposes(ctx, schoolId, purposeIds);
    await roomForCampaign(ctx, schoolId);
    const row = {
      title: text(a.title, 80, 3),
      purposeIds,
      classes: [...new Set(a.classes.map((c) => text(c, 30)))],
    };
    const id = await ctx.db.insert("consentCampaigns", {
      schoolId,
      ...row,
      status: "draft",
      createdBy: member._id,
    });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "campaign.created",
      entityType: "campaign",
      entityId: id,
      payload: row,
    });
    return id;
  },
});

export const discard = mutation({
  args: { schoolId: v.id("schools"), campaignId: v.id("consentCampaigns") },
  handler: async (ctx, { schoolId, campaignId }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const c = await own(ctx, schoolId, campaignId);
    if (c.status !== "draft")
      fail("conflict", "Only a draft can be discarded.");
    // A dismissed renewal draft is kept, so the autopilot waits before asking again.
    if (c.auto) await ctx.db.patch(campaignId, { status: "dismissed" });
    else await ctx.db.delete(campaignId);
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "campaign.discarded",
      entityType: "campaign",
      entityId: campaignId,
    });
  },
});

/** Who a campaign reaches: each active learner in its classes, once per linked guardian. */
async function audience(
  ctx: QueryCtx,
  schoolId: Id<"schools">,
  classes: string[],
  onlyIds?: Id<"learners">[],
) {
  const only = onlyIds && new Set(onlyIds);
  const [learners, links] = await Promise.all([
    learnersOf(ctx, schoolId),
    linksOf(ctx, schoolId),
  ]);
  const reached = learners.filter(
    (l) =>
      l.status === "active" &&
      (classes.length === 0 || classes.includes(l.className)) &&
      (!only || only.has(l._id)),
  );
  const byLearner = groupBy(links, (l) => l.learnerId);
  return {
    learners: new Map(reached.map((l) => [l._id, l])),
    pairs: reached.flatMap((l) =>
      (byLearner.get(l._id) ?? []).map((g) => ({
        learnerId: l._id,
        guardianId: g.guardianId,
      })),
    ),
  };
}

export const launch = mutation({
  args: { schoolId: v.id("schools"), campaignId: v.id("consentCampaigns") },
  handler: async (ctx, { schoolId, campaignId }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    requireConsentHub();
    const c = await own(ctx, schoolId, campaignId);
    if (c.status !== "draft")
      fail("conflict", "This campaign was already sent.");
    await activePurposes(ctx, schoolId, c.purposeIds);
    const { pairs } = await audience(ctx, schoolId, c.classes, c.learnerIds);
    if (pairs.length === 0)
      fail(
        "invalid",
        "No learners with a guardian's phone number in these classes. Import your class list first.",
      );
    const now = Date.now();
    await ctx.db.patch(campaignId, {
      status: "sending",
      // When the first SMS actually goes (08:00 if launched in quiet hours).
      sentAt: outsideQuietHours(now),
      closesAt: now + CAMPAIGN_DAYS * DAY,
      counts: { requests: 0, answered: 0, failed: 0 },
    });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "campaign.launched",
      entityType: "campaign",
      entityId: campaignId,
      payload: { requests: pairs.length },
    });
    // The first SMS waits for 08:00 if the campaign is sent in quiet hours.
    await ctx.scheduler.runAt(outsideQuietHours(now), internal.campaigns.send, {
      campaignId,
    });
    return pairs.length;
  },
});

// ------------------------------------------------------- Sending (internal)

export const sendContext = internalQuery({
  args: { campaignId: v.id("consentCampaigns") },
  handler: async (ctx, { campaignId }) => {
    const c = await ctx.db.get(campaignId);
    if (!c || c.status !== "sending") return null;
    const school = await ctx.db.get(c.schoolId);
    const purposes = await Promise.all(
      c.purposeIds.map((id) => ctx.db.get(id)),
    );
    const [{ learners, pairs }, guardians, existing] = await Promise.all([
      audience(ctx, c.schoolId, c.classes, c.learnerIds),
      guardiansOf(ctx, c.schoolId),
      requestsOf(ctx, c.schoolId, campaignId).then((r) =>
        capped(r, MAX_REQUESTS, "requests"),
      ),
    ]);
    const phone = new Map(guardians.map((g) => [g._id, g.phoneE164]));
    const child = (id: Id<"learners">) => {
      const l = learners.get(id);
      return l ? displayName(l.firstName, l.lastInitial) : null;
    };
    const done = new Set(existing.map((r) => `${r.learnerId}|${r.guardianId}`));
    const people = pairs.flatMap((p) => {
      const name = child(p.learnerId);
      const to = phone.get(p.guardianId);
      return !done.has(`${p.learnerId}|${p.guardianId}`) && name && to
        ? [{ ...p, child: name, phone: to }]
        : [];
    });
    // Created but never sent (the action stopped between the two): send with a new link.
    const orphans = existing.flatMap((r) => {
      const name = child(r.learnerId);
      const to = phone.get(r.guardianId);
      // Older than one action's 10-minute limit, so no running send still owns it.
      return r.status === "queued" &&
        r.sendAttempts === 0 &&
        r.nextReminderAt === undefined &&
        r._creationTime < Date.now() - 11 * 60_000 &&
        name &&
        to
        ? [{ requestId: r._id, refCode: r.refCode, child: name, phone: to }]
        : [];
    });
    return {
      schoolId: c.schoolId,
      school: school?.name ?? "Your school",
      titles: purposes.map((p) => p?.title ?? ""),
      people,
      orphans,
    };
  },
});

/** Inserts requests; a row whose reference code is already open comes back null. */
export const insertRequests = internalMutation({
  args: {
    campaignId: v.id("consentCampaigns"),
    rows: v.array(
      v.object({
        learnerId: v.id("learners"),
        guardianId: v.id("guardians"),
        refCode: v.string(),
        tokenHash: v.string(),
      }),
    ),
  },
  handler: async (ctx, { campaignId, rows }) => {
    const c = await ctx.db.get(campaignId);
    if (!c || c.status !== "sending")
      return { ids: rows.map(() => null), duplicate: rows.map(() => true) };
    const purposes = await Promise.all(
      c.purposeIds.map((id) => ctx.db.get(id)),
    );
    const ids: (Id<"consentRequests"> | null)[] = [];
    /** Pairs another run already created: neither retried nor sent again. */
    const duplicate: boolean[] = [];
    for (const r of rows) {
      const exists = (
        await ctx.db
          .query("consentRequests")
          .withIndex("by_school_learner", (q) =>
            q.eq("schoolId", c.schoolId).eq("learnerId", r.learnerId),
          )
          .take(200)
      ).some(
        (x) => x.campaignId === campaignId && x.guardianId === r.guardianId,
      );
      duplicate.push(exists);
      if (exists) {
        ids.push(null);
        continue;
      }
      const clash = (
        await ctx.db
          .query("consentRequests")
          .withIndex("by_refCode", (q) => q.eq("refCode", r.refCode))
          .take(50)
      ).some((x) => x.status !== "closed");
      if (clash) {
        ids.push(null);
        continue;
      }
      ids.push(
        await ctx.db.insert("consentRequests", {
          schoolId: c.schoolId,
          campaignId,
          learnerId: r.learnerId,
          guardianId: r.guardianId,
          purposeIds: c.purposeIds,
          noticeVersions: purposes.map((p) => p?.noticeVersion ?? 1),
          refCode: r.refCode,
          tokenHash: r.tokenHash,
          status: "queued",
          expiresAt: c.closesAt ?? Date.now() + CAMPAIGN_DAYS * DAY,
          sendAttempts: 0,
          remindersSent: 0,
        }),
      );
    }
    const counts = c.counts ?? { requests: 0, answered: 0, failed: 0 };
    await ctx.db.patch(campaignId, {
      counts: {
        ...counts,
        requests: counts.requests + ids.filter(Boolean).length,
      },
    });
    return { ids, duplicate };
  },
});

export const rotateToken = internalMutation({
  args: { requestId: v.id("consentRequests"), tokenHash: v.string() },
  handler: async (ctx, { requestId, tokenHash }) => {
    await ctx.db.patch(requestId, { tokenHash });
  },
});

const sendKind = v.union(
  v.literal("request"),
  v.literal("reminder"),
  v.literal("reply"),
  v.literal("receipt"),
);

/** Records an outbound SMS and moves its request on. */
export const recordOutbound = internalMutation({
  args: {
    schoolId: v.id("schools"),
    requestId: v.optional(v.id("consentRequests")),
    phone: v.string(),
    body: v.string(),
    status: v.union(
      v.literal("sent"),
      v.literal("simulated"),
      v.literal("failed"),
    ),
    providerMessageId: v.optional(v.string()),
    costKes: v.optional(v.number()),
    kind: sendKind,
  },
  handler: async (ctx, a) => {
    const at = Date.now();
    await ctx.db.insert("smsMessages", {
      schoolId: a.schoolId,
      direction: "out",
      phoneE164: a.phone,
      body: a.body,
      providerMessageId: a.providerMessageId,
      status: a.status,
      segments: segments(a.body),
      costKes: a.costKes,
      requestId: a.requestId,
      kind: a.kind,
      at,
    });
    if (!a.requestId || a.kind === "reply") return;
    const r = await ctx.db.get(a.requestId);
    if (
      !r ||
      r.status === "answered" ||
      r.status === "closed" ||
      r.status === "failed"
    )
      return;
    if (a.kind === "request") {
      const attempts = r.sendAttempts + 1;
      if (a.status !== "failed")
        await setRequestStatus(ctx, r, "sent", {
          sendAttempts: attempts,
          nextReminderAt: nextReminderAt(r._creationTime, 0) ?? undefined,
        });
      else if (attempts >= 2)
        await setRequestStatus(ctx, r, "failed", {
          sendAttempts: attempts,
          nextReminderAt: undefined,
        });
      else
        await ctx.db.patch(r._id, {
          sendAttempts: attempts,
          nextReminderAt: outsideQuietHours(at + RETRY_MS),
        });
    } else {
      // A reminder that could not be sent still uses its slot, so it never repeats hourly.
      const sent = r.remindersSent + 1;
      await ctx.db.patch(r._id, {
        remindersSent: sent,
        nextReminderAt: nextReminderAt(r._creationTime, sent) ?? undefined,
      });
    }
  },
});

export const finishSending = internalMutation({
  args: { campaignId: v.id("consentCampaigns") },
  handler: async (ctx, { campaignId }) => {
    const c = await ctx.db.get(campaignId);
    if (c?.status === "sending")
      await ctx.db.patch(campaignId, { status: "open" });
  },
});

const BATCH = 100;

/** Creates the requests and sends each SMS. Re-runnable: done requests are skipped, orphans resent. */
export const send = internalAction({
  args: { campaignId: v.id("consentCampaigns") },
  handler: async (ctx, { campaignId }) => {
    const c = await ctx.runQuery(internal.campaigns.sendContext, {
      campaignId,
    });
    if (!c) return;
    const deliver = async (
      requestId: Id<"consentRequests">,
      ref: string,
      child: string,
      phone: string,
      token: string,
    ) => {
      const body = requestMessage({
        school: c.school,
        child,
        ref,
        purposes: c.titles,
        link: consentBaseUrl() + token,
      });
      const res = await sendSms(phone, body);
      await ctx.runMutation(internal.campaigns.recordOutbound, {
        schoolId: c.schoolId,
        requestId,
        phone,
        // The link token is never stored.
        body: body.replace(token, "<link>"),
        status: res.status,
        providerMessageId:
          res.status === "failed" ? undefined : res.providerMessageId,
        costKes: res.status === "sent" ? res.costKes : undefined,
        kind: "request",
      });
    };

    for (const o of c.orphans) {
      const token = newToken();
      await ctx.runMutation(internal.campaigns.rotateToken, {
        requestId: o.requestId,
        tokenHash: await hashToken(token),
      });
      await deliver(o.requestId, o.refCode, o.child, o.phone, token);
    }
    for (let start = 0; start < c.people.length; start += BATCH) {
      let pending = c.people
        .slice(start, start + BATCH)
        .map((p) => ({ ...p, token: newToken(), ref: newRefCode() }));
      const created: {
        p: (typeof pending)[number];
        id: Id<"consentRequests">;
      }[] = [];
      for (let attempt = 0; pending.length > 0 && attempt < 5; attempt++) {
        const rows = await Promise.all(
          pending.map(async (p) => ({
            learnerId: p.learnerId,
            guardianId: p.guardianId,
            refCode: p.ref,
            tokenHash: await hashToken(p.token),
          })),
        );
        const { ids, duplicate } = await ctx.runMutation(
          internal.campaigns.insertRequests,
          { campaignId, rows },
        );
        const retry: typeof pending = [];
        ids.forEach((id, i) => {
          if (id) created.push({ p: pending[i]!, id });
          else if (!duplicate[i])
            retry.push({ ...pending[i]!, ref: newRefCode() });
        });
        pending = retry;
      }
      // Ten at a time: quick, and gentle on the provider's rate limit.
      for (let i = 0; i < created.length; i += 10)
        await Promise.all(
          created
            .slice(i, i + 10)
            .map(({ p, id }) => deliver(id, p.ref, p.child, p.phone, p.token)),
        );
    }
    await ctx.runMutation(internal.campaigns.finishSending, { campaignId });
  },
});

/** Every 15 minutes: a campaign still "sending" after 10 minutes is sent again (safe to re-run). */
export const resumeStuck = internalMutation({
  args: {},
  handler: async (ctx) => {
    const stuck = await ctx.db
      .query("consentCampaigns")
      .withIndex("by_status_closes", (q) => q.eq("status", "sending"))
      .take(20);
    const now = Date.now();
    if (outsideQuietHours(now) !== now) return;
    for (const c of stuck) {
      if ((c.closesAt ?? 0) <= now) {
        await ctx.db.patch(c._id, { status: "closed" });
        continue;
      }
      if ((c.sentAt ?? 0) >= now - 10 * 60_000) continue;
      // Bumping sentAt is the lease: the next check waits another 10 minutes.
      await ctx.db.patch(c._id, { sentAt: now });
      await ctx.scheduler.runAfter(0, internal.campaigns.send, {
        campaignId: c._id,
      });
    }
  },
});

// ------------------------------------------------- Reminders and retries

const REMINDER_PAGE = 200;

/**
 * Claims due reminders and retries: each returned row's nextReminderAt moves
 * an hour ahead (a lease), so overlapping runs never send the same SMS twice.
 * recordOutbound then sets the real next time.
 */
export const claimReminders = internalMutation({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    // Bounded below: rows without nextReminderAt sort first and must not fill the page.
    const due = (
      await Promise.all(
        (["sent", "queued"] as const).map((status) =>
          ctx.db
            .query("consentRequests")
            .withIndex("by_status_reminder", (q) =>
              q
                .eq("status", status)
                .gte("nextReminderAt", 0)
                .lte("nextReminderAt", now),
            )
            .take(REMINDER_PAGE),
        ),
      )
    ).flat();
    const out = [];
    for (const r of due) {
      if (r.expiresAt <= now) {
        await setRequestStatus(ctx, r, "closed", { nextReminderAt: undefined });
        continue;
      }
      const [school, learner, guardian, purposes] = await Promise.all([
        ctx.db.get(r.schoolId),
        ctx.db.get(r.learnerId),
        ctx.db.get(r.guardianId),
        Promise.all(r.purposeIds.map((id) => ctx.db.get(id))),
      ]);
      if (!guardian || learner?.status !== "active") {
        await ctx.db.patch(r._id, { nextReminderAt: undefined });
        continue;
      }
      await ctx.db.patch(r._id, { nextReminderAt: now + 60 * 60_000 });
      out.push({
        requestId: r._id,
        schoolId: r.schoolId,
        retry: r.status === "queued",
        phone: guardian.phoneE164,
        school: school?.name ?? "Your school",
        child: displayName(learner.firstName, learner.lastInitial),
        ref: r.refCode,
        titles: purposes.map((p) => p?.title ?? ""),
      });
    }
    return { claimed: out, full: due.length >= REMINDER_PAGE };
  },
});

/** Hourly (crons.ts): day-3 and day-7 reminders and the one retry, never in quiet hours. */
export const remind = internalAction({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    if (outsideQuietHours(now) !== now) return;
    const { claimed, full } = await ctx.runMutation(
      internal.campaigns.claimReminders,
      { now },
    );
    for (const d of claimed) {
      let body: string;
      if (d.retry) {
        // The first SMS never arrived: send it again with a new link.
        const token = newToken();
        await ctx.runMutation(internal.campaigns.rotateToken, {
          requestId: d.requestId,
          tokenHash: await hashToken(token),
        });
        body = requestMessage({
          school: d.school,
          child: d.child,
          ref: d.ref,
          purposes: d.titles,
          link: consentBaseUrl() + token,
        });
        const res = await sendSms(d.phone, body);
        await ctx.runMutation(internal.campaigns.recordOutbound, {
          schoolId: d.schoolId,
          requestId: d.requestId,
          phone: d.phone,
          body: body.replace(token, "<link>"),
          status: res.status,
          providerMessageId:
            res.status === "failed" ? undefined : res.providerMessageId,
          costKes: res.status === "sent" ? res.costKes : undefined,
          kind: "request",
        });
        continue;
      }
      body = reminderMessage({
        school: d.school,
        child: d.child,
        ref: d.ref,
        purposes: d.titles,
      });
      const res = await sendSms(d.phone, body);
      await ctx.runMutation(internal.campaigns.recordOutbound, {
        schoolId: d.schoolId,
        requestId: d.requestId,
        phone: d.phone,
        body,
        status: res.status,
        providerMessageId:
          res.status === "failed" ? undefined : res.providerMessageId,
        costKes: res.status === "sent" ? res.costKes : undefined,
        kind: "reminder",
      });
    }
    // A full page means more are waiting: carry on now rather than in an hour.
    if (full) await ctx.scheduler.runAfter(0, internal.campaigns.remind, {});
  },
});

const CLOSE_PAGE = 500;

/** Daily: open requests past 30 days stop taking grants; campaigns past their date close. */
export const closeExpired = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let more = false;
    for (const status of ["sent", "queued"] as const) {
      const rows = await ctx.db
        .query("consentRequests")
        .withIndex("by_status_expires", (q) =>
          q.eq("status", status).lte("expiresAt", now),
        )
        .take(CLOSE_PAGE);
      for (const r of rows)
        await setRequestStatus(ctx, r, "closed", { nextReminderAt: undefined });
      more ||= rows.length === CLOSE_PAGE;
    }
    const campaigns = await ctx.db
      .query("consentCampaigns")
      .withIndex("by_status_closes", (q) =>
        q.eq("status", "open").lte("closesAt", now),
      )
      .take(100);
    for (const c of campaigns) await ctx.db.patch(c._id, { status: "closed" });
    if (more || campaigns.length === 100)
      await ctx.scheduler.runAfter(0, internal.campaigns.closeExpired, {});
  },
});
