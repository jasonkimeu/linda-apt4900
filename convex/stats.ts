/**
 * Live statistics (the backend demonstration, docs/ARCHITECTURE.md §6.2).
 *
 * `GET /api/stats` (convex/http.ts, proxied by the Worker at the same path)
 * returns school-level figures for the one school named by STATS_SCHOOL_ID.
 * They are computed from the database on every request with the same pure
 * functions the signed-in Home and Evidence screens use, so the response
 * always matches what those screens would show. Aggregates only: no learner,
 * guardian or staff record leaves the database.
 *
 * `seedDemo` creates that school with synthetic data, on the development
 * deployment only (the residency gate refuses it elsewhere):
 *   bunx convex run stats:seedDemo
 *   bunx convex env set STATS_SCHOOL_ID <the id it returns>
 */
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import { MAX_LEARNERS, learnersOf } from "./learners";
import { currentStatus } from "./lib/consent";
import { requestDue } from "./lib/deadlines";
import { consentCoverage, deadlinesMet, incidentStats } from "./lib/evidence";
import {
  ACTIVITY_TEMPLATES,
  MEASURE_TEMPLATES,
  SUPPLIER_TEMPLATES,
} from "./lib/inventory";
import { PURPOSE_TEMPLATES } from "./lib/purposes";
import { readiness } from "./lib/readiness";
import { requireConsentHub } from "./lib/residency";

const LIMIT = 2000;
const SEED = "seed";

export const forSchool = internalQuery({
  // `now` comes from the caller: a query must not read the clock itself.
  args: { schoolId: v.string(), now: v.number() },
  handler: async (ctx, { now, ...args }) => {
    const schoolId = ctx.db.normalizeId("schools", args.schoolId);
    const school = schoolId && (await ctx.db.get(schoolId));
    // Seeded schools only, so a mistyped id can never publish a real school.
    if (!schoolId || !school || school.createdBy !== SEED) return null;
    const [activities, suppliers, measures, purposes, learners] =
      await Promise.all([
        ctx.db
          .query("processingActivities")
          .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
          .take(LIMIT),
        ctx.db
          .query("suppliers")
          .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
          .take(LIMIT),
        ctx.db
          .query("securityMeasures")
          .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
          .take(LIMIT),
        ctx.db
          .query("purposes")
          .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
          .take(LIMIT),
        learnersOf(ctx, schoolId),
      ]);
    const active = purposes.filter((p) => p.active);
    // One bounded read per active purpose, as learners.list does.
    const statuses = await Promise.all(
      active.map((p) =>
        ctx.db
          .query("consentStatus")
          .withIndex("by_school_purpose", (q) =>
            q.eq("schoolId", schoolId).eq("purposeId", p._id),
          )
          .take(MAX_LEARNERS + 1),
      ),
    ).then((x) => x.flat());
    const [breaches, requests, notice] = await Promise.all([
      ctx.db
        .query("breaches")
        .withIndex("by_school_discovered", (q) => q.eq("schoolId", schoolId))
        .order("desc")
        .take(500),
      ctx.db
        .query("requests")
        .withIndex("by_school_received", (q) => q.eq("schoolId", schoolId))
        .order("desc")
        .take(500),
      ctx.db
        .query("documents")
        .withIndex("by_school_kind", (q) =>
          q.eq("schoolId", schoolId).eq("kind", "privacy_notice"),
        )
        .unique(),
    ]);

    const ready = readiness({
      school,
      activities,
      suppliers,
      measures: measures.length,
      privacyNoticeApproved: !!(
        notice?.approvedVersionId || notice?.publishedVersionId
      ),
    });
    // Today's answer, as the app shows it: a lapsed grant counts as pending.
    const statusByKey = new Map(
      statuses.map((x) => [`${x.learnerId}|${x.purposeId}`, x]),
    );
    const answers = learners.map((l) => ({
      consent: Object.fromEntries(
        active.map((p) => [
          p._id,
          currentStatus(
            statusByKey.get(`${l._id}|${p._id}`),
            p.validMonths,
            now,
          ),
        ]),
      ),
    }));
    const incidents = incidentStats(breaches, requests, now);
    const met = deadlinesMet(incidents);
    return {
      school: school.name,
      generatedAt: new Date(now).toISOString(),
      readiness: {
        score: ready.score,
        done: ready.items.filter((i) => i.done).length,
        total: ready.items.length,
      },
      inventory: {
        activities: activities.length,
        suppliers: suppliers.length,
        suppliersWithoutDpa: suppliers.filter((s) => !s.hasDpa).length,
        safeguards: measures.length,
      },
      learners: learners.length,
      consent: consentCoverage(
        active.map((p) => ({ id: p._id, title: p.title })),
        answers,
      ),
      incidents,
      deadlinesMet: met === null ? null : Math.round(met * 100),
    };
  },
});

// ------------------------------------------------------------ synthetic seed

const FIRST = [
  "Amani",
  "Baraka",
  "Chebet",
  "Dalia",
  "Eli",
  "Faith",
  "Gitau",
  "Hawi",
  "Imani",
  "Jabali",
  "Kendi",
  "Lulu",
  "Mosi",
  "Neema",
  "Otieno",
  "Pendo",
  "Rehema",
  "Sefu",
  "Tumaini",
  "Wanjiru",
  "Zawadi",
  "Kito",
  "Nia",
  "Juma",
];
const CLASSES = ["Grade 4", "Grade 5", "Grade 6"];
const DAY = 86_400_000;

export const seedDemo = internalMutation({
  args: {},
  handler: async (ctx) => {
    requireConsentHub("Synthetic learner data");
    const NAME = "Mwangaza Academy (synthetic)";
    // Idempotent: one synthetic school per deployment.
    for (const s of await ctx.db.query("schools").take(LIMIT))
      if (s.createdBy === SEED && s.name === NAME) return s._id;
    const now = Date.now();
    const schoolId = await ctx.db.insert("schools", {
      name: NAME,
      county: "Nairobi",
      postalAddress: "P.O. Box 00000-00100, Nairobi",
      phone: "+254700000000",
      email: "office@mwangaza.example",
      legalEstablishment: "company",
      learnerCount: FIRST.length,
      staffCount: 18,
      turnoverBand: "5m_10m",
      createdBy: SEED,
    });
    const lead = await ctx.db.insert("memberships", {
      schoolId,
      email: "data.lead@mwangaza.example",
      name: "Data Lead (synthetic)",
      role: "owner",
      status: "active",
    });
    await ctx.db.patch(schoolId, { dataLeadId: lead });

    const activity = new Map<string, Id<"processingActivities">>();
    for (const { key, ...fields } of ACTIVITY_TEMPLATES)
      activity.set(
        key,
        await ctx.db.insert("processingActivities", {
          schoolId,
          ...fields,
          templateKey: key,
        }),
      );
    for (const [i, t] of SUPPLIER_TEMPLATES.entries())
      await ctx.db.insert("suppliers", {
        schoolId,
        name: t.name,
        service: t.service,
        country: t.country,
        activityIds: t.activityKeys.flatMap((k) => activity.get(k) ?? []),
        learnerScope: t.learnerScope,
        // Most suppliers have signed; two still owe a data processing agreement.
        hasDpa: i >= 2,
        templateKey: t.key,
      });
    for (const t of MEASURE_TEMPLATES)
      await ctx.db.insert("securityMeasures", {
        schoolId,
        risk: t.risk,
        safeguard: t.safeguard,
        templateKey: t.key,
      });

    const purposes = [];
    for (const t of PURPOSE_TEMPLATES.slice(0, 4))
      purposes.push(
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

    for (const [i, firstName] of FIRST.entries()) {
      const learnerId = await ctx.db.insert("learners", {
        schoolId,
        firstName,
        lastInitial: String.fromCharCode(65 + ((i * 7) % 26)),
        className: CLASSES[i % CLASSES.length] ?? "Grade 4",
        admissionRef: `SYN-${1000 + i}`,
        status: "active",
      });
      // A fixed, varied pattern: some purposes granted, some refused, some unanswered.
      for (const [j, purposeId] of purposes.entries()) {
        const k = (i + j * 5) % 8;
        if (k === 7) continue;
        await ctx.db.insert("consentStatus", {
          schoolId,
          learnerId,
          purposeId,
          status: k === 6 ? "refused" : "granted",
          grantedAt: k === 6 ? undefined : now - (i + 1) * DAY,
          noticeVersion: k === 6 ? undefined : 1,
          updatedAt: now - (i + 1) * DAY,
        });
      }
    }

    const discovered = now - 20 * DAY;
    await ctx.db.insert("breaches", {
      schoolId,
      title: "Staff laptop left in a matatu",
      kind: "lost_device",
      description:
        "Synthetic example. The laptop was encrypted and has a lock screen.",
      discoveredAt: discovered,
      dataTypes: ["Names", "Class lists"],
      subjects: ["learners"],
      affectedCount: 40,
      realRiskOfHarm: true,
      containment: "Remote wipe requested; passwords changed.",
      status: "closed",
      notifiedOdpcAt: discovered + 30 * 3_600_000,
      odpcReference: "SYN-ODPC-001",
      subjectsNotifiedAt: discovered + 2 * DAY,
      closedAt: discovered + 5 * DAY,
      loggedBy: lead,
    });
    await ctx.db.insert("breaches", {
      schoolId,
      title: "Fee statement emailed to the wrong parent",
      kind: "wrong_recipient",
      description: "Synthetic example. The recipient confirmed deletion.",
      discoveredAt: now - 3 * DAY,
      dataTypes: ["Fee balance"],
      subjects: ["parents_guardians"],
      affectedCount: 1,
      realRiskOfHarm: false,
      containment: "Recipient asked to delete; confirmed in writing.",
      status: "open",
      loggedBy: lead,
    });
    const requests = [
      { type: "access", received: 40, closed: 12 },
      { type: "rectification", received: 9, closed: 2 },
      { type: "erasure", received: 2, closed: undefined },
    ] as const;
    for (const r of requests) {
      const receivedAt = now - r.received * DAY;
      await ctx.db.insert("requests", {
        schoolId,
        type: r.type,
        subject: "parents_guardians",
        requesterName: "Parent (synthetic)",
        contact: "+254700000001",
        details: "Synthetic example request.",
        channel: "email",
        receivedAt,
        dueAt: requestDue(r.type, receivedAt),
        status: r.closed === undefined ? "open" : "completed",
        closedAt:
          r.closed === undefined ? undefined : receivedAt + r.closed * DAY,
        loggedBy: lead,
      });
    }
    return schoolId;
  },
});
