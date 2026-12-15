/**
 * The Parent Trust page (docs/ARCHITECTURE.md §6.6, M7): a public page per
 * school with school-level information only. It names no learner, guardian
 * or staff member beyond what the school's own published privacy notice says,
 * and it reads nothing about any child or answer. Public by design: no sign-in.
 */
import { v } from "convex/values";
import { query } from "./_generated/server";
import { MAX_PURPOSES } from "./lib/purposes";

export const get = query({
  args: { schoolId: v.string() },
  handler: async (ctx, { schoolId }) => {
    const id = ctx.db.normalizeId("schools", schoolId);
    const school = id && (await ctx.db.get(id));
    // Public only once the school chooses to publish it, and until it withdraws it.
    if (!id || !school || !school.trustPublished) return null;
    const [doc, purposes] = await Promise.all([
      ctx.db
        .query("documents")
        .withIndex("by_school_kind", (q) =>
          q.eq("schoolId", id).eq("kind", "privacy_notice"),
        )
        .unique(),
      ctx.db
        .query("purposes")
        .withIndex("by_school", (q) => q.eq("schoolId", id))
        .take(MAX_PURPOSES),
    ]);
    const notice = doc?.publishedVersionId
      ? await ctx.db.get(doc.publishedVersionId)
      : null;
    return {
      name: school.name,
      county: school.county,
      phone: school.phone,
      email: school.email,
      registration: school.odpcCertificate
        ? {
            certificate: school.odpcCertificate,
            expiresAt: school.odpcExpiresAt,
          }
        : null,
      privacyNotice: notice
        ? {
            version: notice.version,
            publishedAt: notice.publishedAt,
            body: notice.body,
          }
        : null,
      purposes: purposes
        .filter((p) => p.active)
        .map((p) => ({ title: p.title, plainDescription: p.plainDescription })),
    };
  },
});
