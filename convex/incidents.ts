/**
 * Breaches and parents' requests (docs/ARCHITECTURE.md §6.4, §6.5). Staff
 * log them; data leads and owners record the ODPC notification and the
 * notice to the people affected, each once, and close them. A logged breach
 * is not edited: its times and risk assessment are evidence. Deadlines come
 * from ./lib/deadlines and reminders are shown in the app from them. The
 * rules live in ./lib/breach, shared with the demo. Personal data: residency
 * gate (ADR-12).
 */
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { appendAudit } from "./lib/auditLog";
import { fail, optionalText, own, requireMember } from "./lib/auth";
import {
  checkClosable,
  checkOdpcNotice,
  checkSubjectsNotified,
  cleanBreach,
  cleanSubjects,
} from "./lib/breach";
import { requestDue } from "./lib/deadlines";
import { ROLE_RANK } from "./lib/inventory";
import { cleanOutcome, cleanRequest, MAX_INCIDENTS } from "./lib/requests";
import { consentHubEnabled, requireConsentHub } from "./lib/residency";
import {
  breachKind,
  dataSubject,
  requestChannel,
  requestType,
} from "./validators";

const GATE = "Breach and request logging";

export const list = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const { school, member } = await requireMember(ctx, schoolId, "viewer");
    const [breaches, requests, lead] = await Promise.all([
      ctx.db
        .query("breaches")
        .withIndex("by_school_discovered", (q) => q.eq("schoolId", schoolId))
        .order("desc")
        .take(MAX_INCIDENTS),
      ctx.db
        .query("requests")
        .withIndex("by_school_received", (q) => q.eq("schoolId", schoolId))
        .order("desc")
        .take(MAX_INCIDENTS),
      school.dataLeadId ? ctx.db.get(school.dataLeadId) : null,
    ]);
    // Viewers (for example board members) see the log, not how to reach people.
    const canContact = ROLE_RANK[member.role] >= ROLE_RANK.staff;
    return {
      enabled: consentHubEnabled(),
      contacts: {
        name: school.name,
        phone: school.phone,
        email: school.email,
        dataLead: lead?.name,
      },
      breaches,
      requests: canContact
        ? requests
        : requests.map((r) => ({ ...r, contact: "" })),
    };
  },
});

// -------------------------------------------------------------- Breaches

export const logBreach = mutation({
  args: {
    schoolId: v.id("schools"),
    title: v.string(),
    kind: breachKind,
    description: v.string(),
    discoveredAt: v.number(),
    occurredAt: v.optional(v.number()),
    dataTypes: v.array(v.string()),
    subjects: v.array(dataSubject),
    affectedCount: v.number(),
    realRiskOfHarm: v.boolean(),
    containment: v.string(),
    potentialHarm: v.optional(v.string()),
    remedy: v.optional(v.string()),
    recipient: v.optional(v.string()),
  },
  handler: async (ctx, { schoolId, kind, subjects, ...f }) => {
    requireConsentHub(GATE);
    const { member } = await requireMember(ctx, schoolId, "staff");
    const clean = cleanBreach(f, Date.now());
    const id = await ctx.db.insert("breaches", {
      schoolId,
      kind,
      subjects: cleanSubjects(subjects),
      ...clean,
      status: "open",
      loggedBy: member._id,
    });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "breach.logged",
      entityType: "breach",
      entityId: id,
      payload: {
        kind,
        discoveredAt: clean.discoveredAt,
        realRiskOfHarm: clean.realRiskOfHarm,
      },
    });
    return id;
  },
});

/** The school submitted to the ODPC: when, the reference, and reasons if late (s. 43(2)). */
export const recordOdpcNotice = mutation({
  args: {
    schoolId: v.id("schools"),
    id: v.id("breaches"),
    at: v.number(),
    reference: v.optional(v.string()),
    lateReasons: v.optional(v.string()),
  },
  handler: async (ctx, { schoolId, id, at, reference, lateReasons }) => {
    requireConsentHub(GATE);
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const row = await own(ctx, schoolId, id);
    const r = checkOdpcNotice(row, at, lateReasons, Date.now());
    const ref = optionalText(reference, 80);
    await ctx.db.patch(id, {
      notifiedOdpcAt: r.notifiedOdpcAt,
      odpcReference: ref,
      lateReasons: r.lateReasons,
    });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "breach.odpc_notified",
      entityType: "breach",
      entityId: id,
      payload: { at: r.notifiedOdpcAt, late: r.late },
    });
  },
});

/** The written notice went to the people affected (s. 43(1)(b)). */
export const recordSubjectsNotified = mutation({
  args: { schoolId: v.id("schools"), id: v.id("breaches"), at: v.number() },
  handler: async (ctx, { schoolId, id, at }) => {
    requireConsentHub(GATE);
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const row = await own(ctx, schoolId, id);
    const subjectsNotifiedAt = checkSubjectsNotified(row, at, Date.now());
    await ctx.db.patch(id, { subjectsNotifiedAt });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "breach.subjects_notified",
      entityType: "breach",
      entityId: id,
      payload: { at: subjectsNotifiedAt },
    });
  },
});

export const closeBreach = mutation({
  args: { schoolId: v.id("schools"), id: v.id("breaches") },
  handler: async (ctx, { schoolId, id }) => {
    requireConsentHub(GATE);
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const row = await own(ctx, schoolId, id);
    if (!checkClosable(row)) return;
    await ctx.db.patch(id, { status: "closed", closedAt: Date.now() });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "breach.closed",
      entityType: "breach",
      entityId: id,
      payload: { subjectsNotified: row.subjectsNotifiedAt !== undefined },
    });
  },
});

// -------------------------------------------------------------- Requests

export const logRequest = mutation({
  args: {
    schoolId: v.id("schools"),
    type: requestType,
    subject: dataSubject,
    channel: requestChannel,
    requesterName: v.string(),
    contact: v.string(),
    details: v.string(),
    receivedAt: v.number(),
  },
  handler: async (ctx, { schoolId, type, subject, channel, ...f }) => {
    requireConsentHub(GATE);
    const { member } = await requireMember(ctx, schoolId, "staff");
    const clean = cleanRequest(f, Date.now());
    const id = await ctx.db.insert("requests", {
      schoolId,
      type,
      subject,
      channel,
      ...clean,
      dueAt: requestDue(type, clean.receivedAt),
      status: "open",
      loggedBy: member._id,
    });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "request.logged",
      entityType: "request",
      entityId: id,
      payload: { type, channel, receivedAt: clean.receivedAt },
    });
    return id;
  },
});

export const closeRequest = mutation({
  args: {
    schoolId: v.id("schools"),
    id: v.id("requests"),
    status: v.union(v.literal("completed"), v.literal("refused")),
    outcome: v.string(),
  },
  handler: async (ctx, { schoolId, id, status, outcome }) => {
    requireConsentHub(GATE);
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const row = await own(ctx, schoolId, id);
    if (row.status !== "open") fail("conflict", "This request is closed.");
    await ctx.db.patch(id, {
      status,
      outcome: cleanOutcome(outcome),
      closedAt: Date.now(),
    });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: `request.${status}`,
      entityType: "request",
      entityId: id,
    });
  },
});
