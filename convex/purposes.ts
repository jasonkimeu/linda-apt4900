/** Consent purposes: what the school asks parents to agree to. */
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { appendAudit } from "./lib/auditLog";
import { fail, own, requireMember, text } from "./lib/auth";
import {
  MAX_ACTIVE_PURPOSES,
  MAX_PURPOSES,
  PURPOSE_TEMPLATES,
  TITLE_MAX,
} from "./lib/purposes";

const tooManyActive = () =>
  fail(
    "limit",
    `Up to ${MAX_ACTIVE_PURPOSES} purposes can be active at once. Archive one first.`,
  );

export const list = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    await requireMember(ctx, schoolId, "viewer");
    return await ctx.db
      .query("purposes")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .take(MAX_PURPOSES);
  },
});

export const addTemplates = mutation({
  args: { schoolId: v.id("schools"), keys: v.array(v.string()) },
  handler: async (ctx, { schoolId, keys }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const have = await ctx.db
      .query("purposes")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .take(MAX_PURPOSES + 1);
    const taken = new Set(have.map((p) => p.templateKey));
    const add = PURPOSE_TEMPLATES.filter(
      (t) => keys.includes(t.key) && !taken.has(t.key),
    );
    if (have.length + add.length > MAX_PURPOSES)
      fail("limit", `A school can have up to ${MAX_PURPOSES} purposes.`);
    if (have.filter((x) => x.active).length + add.length > MAX_ACTIVE_PURPOSES)
      tooManyActive();
    const ids = [];
    for (const t of add)
      ids.push(
        await ctx.db.insert("purposes", {
          schoolId,
          templateKey: t.key,
          title: t.title,
          plainDescription: t.plainDescription,
          validMonths: t.validMonths,
          noticeVersion: 1,
          active: true,
        }),
      );
    if (ids.length > 0)
      await appendAudit(ctx, {
        schoolId,
        actor: member._id,
        action: "purposes.added",
        entityType: "school",
        entityId: schoolId,
        payload: { keys: add.map((t) => t.key), ids },
      });
    return ids;
  },
});

/**
 * Creates or edits a purpose. Changing what parents read bumps the notice
 * version, so the evidence shows which wording each parent agreed to.
 */
export const save = mutation({
  args: {
    schoolId: v.id("schools"),
    id: v.optional(v.id("purposes")),
    title: v.string(),
    plainDescription: v.string(),
    validMonths: v.number(),
  },
  handler: async (ctx, { schoolId, id, ...f }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const row = {
      title: text(f.title, TITLE_MAX, 3),
      plainDescription: text(f.plainDescription, 400, 10, true),
      validMonths: f.validMonths,
    };
    if (!/^[\x20-\x7E]+$/.test(row.title))
      fail("invalid", "Use plain letters in the title: it is sent by SMS.");
    if (![6, 12, 24].includes(row.validMonths))
      fail("invalid", "Choose 6, 12 or 24 months.");
    let purposeId = id;
    if (purposeId) {
      const old = await own(ctx, schoolId, purposeId);
      const reworded =
        old.title !== row.title ||
        old.plainDescription !== row.plainDescription;
      await ctx.db.patch(purposeId, {
        ...row,
        noticeVersion: old.noticeVersion + (reworded ? 1 : 0),
      });
    } else {
      const have = await ctx.db
        .query("purposes")
        .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
        .take(MAX_PURPOSES + 1);
      if (have.length >= MAX_PURPOSES)
        fail("limit", `A school can have up to ${MAX_PURPOSES} purposes.`);
      if (have.filter((x) => x.active).length >= MAX_ACTIVE_PURPOSES)
        tooManyActive();
      purposeId = await ctx.db.insert("purposes", {
        schoolId,
        ...row,
        noticeVersion: 1,
        active: true,
      });
    }
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "purpose.saved",
      entityType: "purpose",
      entityId: purposeId,
      payload: row,
    });
    return purposeId;
  },
});

/** Stops asking about a purpose. Its records stay as evidence. */
export const setActive = mutation({
  args: {
    schoolId: v.id("schools"),
    id: v.id("purposes"),
    active: v.boolean(),
  },
  handler: async (ctx, { schoolId, id, active }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const p = await own(ctx, schoolId, id);
    if (p.active === active) return;
    if (active) {
      const have = await ctx.db
        .query("purposes")
        .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
        .take(MAX_PURPOSES + 1);
      if (have.filter((x) => x.active).length >= MAX_ACTIVE_PURPOSES)
        tooManyActive();
    }
    await ctx.db.patch(id, { active });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: active ? "purpose.activated" : "purpose.archived",
      entityType: "purpose",
      entityId: id,
    });
  },
});
