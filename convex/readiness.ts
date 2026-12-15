import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { requireMember } from "./lib/auth";
import { readiness, registrationPack } from "./lib/readiness";

async function load(ctx: QueryCtx, schoolId: Id<"schools">) {
  const [activities, suppliers, measures] = await Promise.all([
    ctx.db
      .query("processingActivities")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .collect(),
    ctx.db
      .query("suppliers")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .collect(),
    ctx.db
      .query("securityMeasures")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .collect(),
  ]);
  return { activities, suppliers, measures };
}

/** An approved or published privacy notice (the policy studio, M5). */
async function privacyNoticeApproved(ctx: QueryCtx, schoolId: Id<"schools">) {
  const doc = await ctx.db
    .query("documents")
    .withIndex("by_school_kind", (q) =>
      q.eq("schoolId", schoolId).eq("kind", "privacy_notice"),
    )
    .unique();
  return !!(doc?.approvedVersionId || doc?.publishedVersionId);
}

/** Readiness checklist and score for the Home screen. */
export const get = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const { school } = await requireMember(ctx, schoolId, "viewer");
    const { activities, suppliers, measures } = await load(ctx, schoolId);
    return readiness({
      school,
      activities,
      suppliers,
      measures: measures.length,
      privacyNoticeApproved: await privacyNoticeApproved(ctx, schoolId),
    });
  },
});

/** The Registration Pack (Form DPR 1, by section). */
export const pack = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const { school } = await requireMember(ctx, schoolId, "viewer");
    return registrationPack({ school, ...(await load(ctx, schoolId)) });
  },
});
