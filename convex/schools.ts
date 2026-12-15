import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { appendAudit } from "./lib/auditLog";
import {
  checkMfa,
  fail,
  normaliseEmail,
  requireIdentity,
  requireMember,
} from "./lib/auth";
import { cleanNewSchool, cleanRegistration, profileChanges } from "./lib/clean";
import { legalEstablishment, turnoverBand } from "./validators";

/** A person may own a handful of schools (a group), not hundreds. */
const MAX_OWNED = 5;

/** The profile fields any member may see (never `createdBy`). */
function profile(s: Doc<"schools">) {
  return {
    _id: s._id,
    name: s.name,
    county: s.county,
    postalAddress: s.postalAddress,
    phone: s.phone,
    email: s.email,
    legalEstablishment: s.legalEstablishment,
    learnerCount: s.learnerCount,
    staffCount: s.staffCount,
    turnoverBand: s.turnoverBand,
    dataLeadId: s.dataLeadId,
    odpcCertificate: s.odpcCertificate,
    odpcExpiresAt: s.odpcExpiresAt,
    trustPublished: s.trustPublished ?? false,
  };
}

/** The schools the signed-in user belongs to, for the school switcher. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    checkMfa(identity);
    const members = await ctx.db
      .query("memberships")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .take(MAX_OWNED * 10);
    const active = members.filter((m) => m.status === "active");
    const schools = await Promise.all(
      active.map((m) => ctx.db.get(m.schoolId)),
    );
    return active
      .flatMap((m, i) => {
        const school = schools[i];
        return school
          ? [{ schoolId: school._id, name: school.name, role: m.role }]
          : [];
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

/** Creates a school with the caller as its owner (onboarding step 1). */
export const create = mutation({
  args: { name: v.string(), county: v.string(), yourName: v.string() },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    if (!identity.email) fail("invalid", "Your account has no email address.");
    const clean = cleanNewSchool(args);
    const owned = (
      await ctx.db
        .query("memberships")
        .withIndex("by_token", (q) =>
          q.eq("tokenIdentifier", identity.tokenIdentifier),
        )
        .take(MAX_OWNED * 10)
    ).filter((m) => m.role === "owner" && m.status === "active");
    if (owned.length >= MAX_OWNED)
      fail("limit", `You can own up to ${MAX_OWNED} schools.`);

    const schoolId = await ctx.db.insert("schools", {
      name: clean.name,
      county: clean.county,
      createdBy: identity.tokenIdentifier,
    });
    const memberId = await ctx.db.insert("memberships", {
      schoolId,
      email: normaliseEmail(identity.email),
      name: clean.yourName,
      role: "owner",
      status: "active",
      tokenIdentifier: identity.tokenIdentifier,
    });
    // The founder is the data lead until the owner names someone else.
    await ctx.db.patch(schoolId, { dataLeadId: memberId });
    await appendAudit(ctx, {
      schoolId,
      actor: memberId,
      action: "school.created",
      entityType: "school",
      entityId: schoolId,
    });
    return schoolId;
  },
});

export const get = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const { school, member } = await requireMember(ctx, schoolId, "viewer");
    return {
      school: profile(school),
      me: { id: member._id, role: member.role, name: member.name },
    };
  },
});

/**
 * Profile fields for Form DPR 1, Sections 1, 6 and 7. Only the fields sent
 * are changed; an empty string clears an optional text field.
 */
export const updateProfile = mutation({
  args: {
    schoolId: v.id("schools"),
    name: v.optional(v.string()),
    county: v.optional(v.string()),
    postalAddress: v.optional(v.string()),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    legalEstablishment: v.optional(legalEstablishment),
    learnerCount: v.optional(v.number()),
    staffCount: v.optional(v.number()),
    turnoverBand: v.optional(turnoverBand),
  },
  handler: async (ctx, { schoolId, ...f }) => {
    const { member, school } = await requireMember(ctx, schoolId, "data_lead");
    const changed = profileChanges(f, school);
    if (Object.keys(changed).length === 0) return;
    await ctx.db.patch(schoolId, changed);
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "school.updated",
      entityType: "school",
      entityId: schoolId,
      // A cleared field is recorded as null, so clearing different fields never digests the same.
      payload: Object.fromEntries(
        Object.entries(changed).map(([k, val]) => [k, val ?? null]),
      ),
    });
  },
});

/**
 * The ODPC registration certificate: its number and expiry date, so Linda can
 * remind the school to renew (FR19). Empty values clear it.
 */
export const setRegistration = mutation({
  args: {
    schoolId: v.id("schools"),
    certificate: v.string(),
    expiresAt: v.optional(v.number()),
  },
  handler: async (ctx, { schoolId, certificate, expiresAt }) => {
    const { member, school } = await requireMember(ctx, schoolId, "data_lead");
    const r = cleanRegistration(certificate, expiresAt, Date.now());
    if (
      r.certificate === school.odpcCertificate &&
      r.expiresAt === school.odpcExpiresAt
    )
      return;
    await ctx.db.patch(schoolId, {
      odpcCertificate: r.certificate,
      odpcExpiresAt: r.expiresAt,
    });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "school.registration",
      entityType: "school",
      entityId: schoolId,
      payload: {
        certificate: r.certificate ?? null,
        expiresAt: r.expiresAt ?? null,
      },
    });
  },
});

/** Publishes or withdraws the school's public Parent Trust page. */
export const setTrustPublished = mutation({
  args: { schoolId: v.id("schools"), published: v.boolean() },
  handler: async (ctx, { schoolId, published }) => {
    const { member, school } = await requireMember(ctx, schoolId, "data_lead");
    if ((school.trustPublished ?? false) === published) return;
    await ctx.db.patch(schoolId, { trustPublished: published });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: published ? "school.trust_published" : "school.trust_withdrawn",
      entityType: "school",
      entityId: schoolId,
    });
  },
});

export const setDataLead = mutation({
  args: { schoolId: v.id("schools"), memberId: v.id("memberships") },
  handler: async (ctx, { schoolId, memberId }) => {
    const { member, school } = await requireMember(ctx, schoolId, "owner");
    const lead = await ctx.db.get(memberId);
    if (!lead || lead.schoolId !== schoolId || lead.status !== "active")
      fail("not_found");
    if (lead.role === "staff" || lead.role === "viewer")
      fail("invalid", "The data lead needs the data lead or owner role.");
    if (school.dataLeadId === memberId) return;
    await ctx.db.patch(schoolId, { dataLeadId: memberId });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "school.data_lead_set",
      entityType: "membership",
      entityId: memberId,
    });
  },
});
