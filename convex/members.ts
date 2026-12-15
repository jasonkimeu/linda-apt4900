import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { appendAudit } from "./lib/auditLog";
import {
  fail,
  normaliseEmail,
  own,
  requireIdentity,
  requireMember,
  text,
} from "./lib/auth";
import { LIMITS } from "./lib/inventory";
import { MAX_MEMBERS } from "./lib/clean";
import { role } from "./validators";

/** An invitation not accepted within 14 days lapses; the owner can send another. */
export const INVITE_TTL_MS = 14 * 24 * 60 * 60 * 1000;

const isLapsed = (m: Doc<"memberships">, now: number) =>
  m.status === "invited" && m.expiresAt !== undefined && m.expiresAt < now;

/** People in the school. Email addresses are shown to owners only. */
export const list = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const { member } = await requireMember(ctx, schoolId, "viewer");
    const rows = await ctx.db
      .query("memberships")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .take(MAX_MEMBERS + 1);
    const now = Date.now();
    return rows
      .map((m) => ({
        id: m._id,
        name: m.name,
        email: member.role === "owner" ? m.email : undefined,
        role: m.role,
        status: isLapsed(m, now) ? ("expired" as const) : m.status,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

/** Owners invite by email; the person joins on first sign-in with that verified email. */
export const invite = mutation({
  args: {
    schoolId: v.id("schools"),
    email: v.string(),
    name: v.string(),
    role,
  },
  handler: async (ctx, args) => {
    const { member } = await requireMember(ctx, args.schoolId, "owner");
    const email = normaliseEmail(args.email);
    const now = Date.now();
    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_school_email", (q) =>
        q.eq("schoolId", args.schoolId).eq("email", email),
      )
      .unique();
    if (existing && !isLapsed(existing, now))
      fail(
        "conflict",
        "This person already belongs to the school or has an invitation.",
      );
    if (existing) await ctx.db.delete(existing._id); // a lapsed invitation is replaced
    const count = (
      await ctx.db
        .query("memberships")
        .withIndex("by_school", (q) => q.eq("schoolId", args.schoolId))
        .take(MAX_MEMBERS)
    ).length;
    if (count >= MAX_MEMBERS)
      fail("limit", `A school can have up to ${MAX_MEMBERS} people.`);
    const id = await ctx.db.insert("memberships", {
      schoolId: args.schoolId,
      email,
      name: text(args.name, LIMITS.short, 2),
      role: args.role,
      status: "invited",
      invitedBy: member._id,
      expiresAt: now + INVITE_TTL_MS,
    });
    await appendAudit(ctx, {
      schoolId: args.schoolId,
      actor: member._id,
      action: "member.invited",
      entityType: "membership",
      entityId: id,
      payload: { role: args.role },
    });
    return id;
  },
});

async function activeOwners(ctx: MutationCtx, schoolId: Id<"schools">) {
  return (
    await ctx.db
      .query("memberships")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .take(MAX_MEMBERS + 1)
  ).filter((m) => m.role === "owner" && m.status === "active");
}

/** True when `target` is the only active owner left. */
async function isLastOwner(ctx: MutationCtx, target: Doc<"memberships">) {
  return (
    target.role === "owner" &&
    target.status === "active" &&
    (await activeOwners(ctx, target.schoolId)).length <= 1
  );
}

export const updateRole = mutation({
  args: { schoolId: v.id("schools"), memberId: v.id("memberships"), role },
  handler: async (ctx, args) => {
    const { member, school } = await requireMember(ctx, args.schoolId, "owner");
    const target = await own(ctx, args.schoolId, args.memberId);
    if (target.role === args.role) return;
    if (args.role !== "owner" && (await isLastOwner(ctx, target)))
      fail("conflict", "A school needs at least one owner.");
    if (
      school.dataLeadId === target._id &&
      (args.role === "staff" || args.role === "viewer")
    )
      await ctx.db.patch(args.schoolId, { dataLeadId: undefined });
    await ctx.db.patch(target._id, { role: args.role });
    await appendAudit(ctx, {
      schoolId: args.schoolId,
      actor: member._id,
      action: "member.role_changed",
      entityType: "membership",
      entityId: target._id,
      payload: { from: target.role, to: args.role },
    });
  },
});

export const remove = mutation({
  args: { schoolId: v.id("schools"), memberId: v.id("memberships") },
  handler: async (ctx, args) => {
    const { member, school } = await requireMember(ctx, args.schoolId, "owner");
    const target = await own(ctx, args.schoolId, args.memberId);
    if (await isLastOwner(ctx, target))
      fail("conflict", "A school needs at least one owner.");
    if (school.dataLeadId === target._id)
      await ctx.db.patch(args.schoolId, { dataLeadId: undefined });
    await ctx.db.delete(target._id);
    await appendAudit(ctx, {
      schoolId: args.schoolId,
      actor: member._id,
      action: "member.removed",
      entityType: "membership",
      entityId: target._id,
    });
  },
});

/**
 * Called after sign-in: turns every unexpired invitation sent to the user's
 * verified email into an active membership. Returns how many were accepted.
 */
export const acceptInvites = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    if (!identity.email || identity.emailVerified !== true) return 0;
    const email = identity.email.trim().toLowerCase();
    const invites = await ctx.db
      .query("memberships")
      .withIndex("by_email_status", (q) =>
        q.eq("email", email).eq("status", "invited"),
      )
      .take(20);
    const now = Date.now();
    let accepted = 0;
    for (const m of invites) {
      if (isLapsed(m, now)) continue;
      const already = await ctx.db
        .query("memberships")
        .withIndex("by_school_token", (q) =>
          q
            .eq("schoolId", m.schoolId)
            .eq("tokenIdentifier", identity.tokenIdentifier),
        )
        .unique();
      if (already) {
        // Already a member under another email: the invitation is redundant.
        await ctx.db.delete(m._id);
        await appendAudit(ctx, {
          schoolId: m.schoolId,
          actor: already._id,
          action: "member.invite_discarded",
          entityType: "membership",
          entityId: m._id,
        });
        continue;
      }
      await ctx.db.patch(m._id, {
        status: "active",
        tokenIdentifier: identity.tokenIdentifier,
        expiresAt: undefined,
      });
      await appendAudit(ctx, {
        schoolId: m.schoolId,
        actor: m._id,
        action: "member.joined",
        entityType: "membership",
        entityId: m._id,
      });
      accepted += 1;
    }
    return accepted;
  },
});
