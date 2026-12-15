import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { appendAudit } from "./lib/auditLog";
import { fail, own, requireMember } from "./lib/auth";
import {
  cleanActivity,
  cleanMeasure,
  cleanSupplier,
  MAX_ROWS,
  type SupplierInput,
} from "./lib/clean";
import {
  ACTIVITY_TEMPLATES,
  MEASURE_TEMPLATES,
  SUPPLIER_TEMPLATES,
} from "./lib/inventory";
import {
  dataSubject,
  lawfulBasis,
  learnerScope,
  sensitive,
} from "./validators";

type Table = "processingActivities" | "suppliers" | "securityMeasures";

const bySchool = (ctx: MutationCtx, table: Table, schoolId: Id<"schools">) =>
  ctx.db
    .query(table)
    .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
    .take(MAX_ROWS + 1);

const suppliersOf = (ctx: MutationCtx, schoolId: Id<"schools">) =>
  ctx.db
    .query("suppliers")
    .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
    .take(MAX_ROWS + 1);

async function roomFor(
  ctx: MutationCtx,
  table: Table,
  schoolId: Id<"schools">,
  adding = 1,
) {
  if ((await bySchool(ctx, table, schoolId)).length + adding > MAX_ROWS)
    fail("limit", `A school can record up to ${MAX_ROWS} of these.`);
}

/** Everything on the Inventory screen in one round trip. */
export const all = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    await requireMember(ctx, schoolId, "viewer");
    const [activities, suppliers, measures] = await Promise.all([
      ctx.db
        .query("processingActivities")
        .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
        .take(MAX_ROWS),
      ctx.db
        .query("suppliers")
        .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
        .take(MAX_ROWS),
      ctx.db
        .query("securityMeasures")
        .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
        .take(MAX_ROWS),
    ]);
    return { activities, suppliers, measures };
  },
});

// ------------------------------------------------------------- Activities

const activityFields = {
  name: v.string(),
  purpose: v.string(),
  dataSubjects: v.array(dataSubject),
  dataCategories: v.array(v.string()),
  sensitive: v.array(sensitive),
  lawfulBasis,
  retention: v.string(),
  storage: v.array(v.string()),
};

export const createActivity = mutation({
  args: { schoolId: v.id("schools"), ...activityFields },
  handler: async (ctx, { schoolId, ...a }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    await roomFor(ctx, "processingActivities", schoolId);
    const row = cleanActivity(a);
    const id = await ctx.db.insert("processingActivities", {
      schoolId,
      ...row,
    });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "activity.created",
      entityType: "processingActivity",
      entityId: id,
      payload: row,
    });
    return id;
  },
});

export const updateActivity = mutation({
  args: {
    schoolId: v.id("schools"),
    id: v.id("processingActivities"),
    ...activityFields,
  },
  handler: async (ctx, { schoolId, id, ...a }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    await own(ctx, schoolId, id);
    const row = cleanActivity(a);
    await ctx.db.patch(id, row);
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "activity.updated",
      entityType: "processingActivity",
      entityId: id,
      payload: row,
    });
  },
});

export const removeActivity = mutation({
  args: { schoolId: v.id("schools"), id: v.id("processingActivities") },
  handler: async (ctx, { schoolId, id }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    await own(ctx, schoolId, id);
    // Unlink from suppliers so no dangling references remain.
    for (const s of await suppliersOf(ctx, schoolId)) {
      if (s.activityIds.includes(id))
        await ctx.db.patch(s._id, {
          activityIds: s.activityIds.filter((x) => x !== id),
        });
    }
    await ctx.db.delete(id);
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "activity.removed",
      entityType: "processingActivity",
      entityId: id,
    });
  },
});

// -------------------------------------------------------------- Suppliers

const supplierFields = {
  name: v.string(),
  service: v.string(),
  country: v.string(),
  activityIds: v.array(v.id("processingActivities")),
  learnerScope,
  hasDpa: v.boolean(),
};

/** The stored form of a supplier; every linked activity must belong to the school. */
async function ownedSupplier(
  ctx: MutationCtx,
  schoolId: Id<"schools">,
  s: SupplierInput<Id<"processingActivities">>,
) {
  const row = cleanSupplier(s);
  for (const id of row.activityIds) await own(ctx, schoolId, id);
  return row;
}

export const createSupplier = mutation({
  args: { schoolId: v.id("schools"), ...supplierFields },
  handler: async (ctx, { schoolId, ...s }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    await roomFor(ctx, "suppliers", schoolId);
    const row = await ownedSupplier(ctx, schoolId, s);
    const id = await ctx.db.insert("suppliers", { schoolId, ...row });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "supplier.created",
      entityType: "supplier",
      entityId: id,
      payload: row,
    });
    return id;
  },
});

export const updateSupplier = mutation({
  args: { schoolId: v.id("schools"), id: v.id("suppliers"), ...supplierFields },
  handler: async (ctx, { schoolId, id, ...s }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    await own(ctx, schoolId, id);
    const row = await ownedSupplier(ctx, schoolId, s);
    await ctx.db.patch(id, row);
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "supplier.updated",
      entityType: "supplier",
      entityId: id,
      payload: row,
    });
  },
});

export const removeSupplier = mutation({
  args: { schoolId: v.id("schools"), id: v.id("suppliers") },
  handler: async (ctx, { schoolId, id }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    await own(ctx, schoolId, id);
    await ctx.db.delete(id);
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "supplier.removed",
      entityType: "supplier",
      entityId: id,
    });
  },
});

// ------------------------------------------------------- Security measures

export const saveMeasure = mutation({
  args: {
    schoolId: v.id("schools"),
    id: v.optional(v.id("securityMeasures")),
    risk: v.string(),
    safeguard: v.string(),
  },
  handler: async (ctx, { schoolId, id, ...m }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const row = cleanMeasure(m);
    let measureId = id;
    if (measureId) {
      await own(ctx, schoolId, measureId);
      await ctx.db.patch(measureId, row);
    } else {
      await roomFor(ctx, "securityMeasures", schoolId);
      measureId = await ctx.db.insert("securityMeasures", { schoolId, ...row });
    }
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "measure.saved",
      entityType: "securityMeasure",
      entityId: measureId,
      payload: row,
    });
    return measureId;
  },
});

export const removeMeasure = mutation({
  args: { schoolId: v.id("schools"), id: v.id("securityMeasures") },
  handler: async (ctx, { schoolId, id }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    await own(ctx, schoolId, id);
    await ctx.db.delete(id);
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "measure.removed",
      entityType: "securityMeasure",
      entityId: id,
    });
  },
});

// -------------------------------------------------------------- Templates

/**
 * Guided setup: adds the chosen Kenyan school templates, skipping any the
 * school already has. Template suppliers are linked to the template
 * activities they serve in both directions, so the order in which a school
 * adds them does not matter.
 */
export const addTemplates = mutation({
  args: {
    schoolId: v.id("schools"),
    activityKeys: v.array(v.string()),
    supplierKeys: v.array(v.string()),
    measureKeys: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const { member } = await requireMember(ctx, args.schoolId, "data_lead");
    const schoolId = args.schoolId;
    const pick = <T extends { key: string }>(
      list: readonly T[],
      keys: string[],
    ) =>
      [...new Set(keys)].map(
        (k) =>
          list.find((t) => t.key === k) ??
          fail("invalid", `Unknown template ${k}.`),
      );

    const activities = await bySchool(ctx, "processingActivities", schoolId);
    const byKey = new Map(
      activities.flatMap((a) =>
        a.templateKey ? [[a.templateKey, a._id] as const] : [],
      ),
    );
    const newActivities = pick(ACTIVITY_TEMPLATES, args.activityKeys).filter(
      (t) => !byKey.has(t.key),
    );
    await roomFor(ctx, "processingActivities", schoolId, newActivities.length);
    for (const { key, ...fields } of newActivities) {
      byKey.set(
        key,
        await ctx.db.insert("processingActivities", {
          schoolId,
          ...fields,
          templateKey: key,
        }),
      );
    }

    const linksFor = (activityKeys: string[]) =>
      activityKeys
        .map((k) => byKey.get(k))
        .filter((x): x is Id<"processingActivities"> => !!x);

    const suppliers = await suppliersOf(ctx, schoolId);
    // Link existing template suppliers only to template activities added in
    // this call, so a link the school removed by hand is never restored.
    const justAdded = new Set(newActivities.map((t) => t.key));
    for (const s of suppliers) {
      const t = SUPPLIER_TEMPLATES.find((x) => x.key === s.templateKey);
      if (!t) continue;
      const extra = linksFor(t.activityKeys.filter((k) => justAdded.has(k)));
      const links = [...new Set([...s.activityIds, ...extra])];
      if (links.length !== s.activityIds.length)
        await ctx.db.patch(s._id, { activityIds: links });
    }
    const haveSupplier = new Set(suppliers.map((s) => s.templateKey));
    const newSuppliers = pick(SUPPLIER_TEMPLATES, args.supplierKeys).filter(
      (t) => !haveSupplier.has(t.key),
    );
    await roomFor(ctx, "suppliers", schoolId, newSuppliers.length);
    for (const t of newSuppliers) {
      await ctx.db.insert("suppliers", {
        schoolId,
        name: t.name,
        service: t.service,
        country: t.country,
        activityIds: linksFor(t.activityKeys),
        learnerScope: t.learnerScope,
        hasDpa: false,
        templateKey: t.key,
      });
    }

    const haveMeasure = new Set(
      (await bySchool(ctx, "securityMeasures", schoolId)).map(
        (m) => m.templateKey,
      ),
    );
    const newMeasures = pick(MEASURE_TEMPLATES, args.measureKeys).filter(
      (t) => !haveMeasure.has(t.key),
    );
    await roomFor(ctx, "securityMeasures", schoolId, newMeasures.length);
    for (const t of newMeasures) {
      await ctx.db.insert("securityMeasures", {
        schoolId,
        risk: t.risk,
        safeguard: t.safeguard,
        templateKey: t.key,
      });
    }

    if (newActivities.length + newSuppliers.length + newMeasures.length === 0)
      return;
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "inventory.templates_added",
      entityType: "school",
      entityId: schoolId,
      payload: {
        activities: newActivities.map((t) => t.key),
        suppliers: newSuppliers.map((t) => t.key),
        measures: newMeasures.map((t) => t.key),
      },
    });
  },
});
