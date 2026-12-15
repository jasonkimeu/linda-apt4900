/**
 * Learners and guardians (docs/ARCHITECTURE.md §5). Imported from the
 * school's class list; parents never get accounts. Reads are bulk (one query
 * per table) so a 2,000-learner school stays within one transaction.
 */
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { appendAudit } from "./lib/auditLog";
import { fail, own, requireMember } from "./lib/auth";
import { currentStatus, type Status } from "./lib/consent";
import { recomputeLearner, setRequestStatus } from "./lib/consentWrite";
import { ROLE_RANK } from "./lib/inventory";
import { requireConsentHub } from "./lib/residency";
import { displayName, parseRoster } from "./lib/roster";

/** Large Kenyan private schools have around 2,000 learners. */
export const MAX_LEARNERS = 2000;
const MAX_LINKS = MAX_LEARNERS * 3;

export function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = out.get(k);
    if (list) list.push(item);
    else out.set(k, [item]);
  }
  return out;
}

/** Active learners only: leavers never crowd out current ones. */
export const learnersOf = async (ctx: QueryCtx, schoolId: Id<"schools">) =>
  capped(
    await ctx.db
      .query("learners")
      .withIndex("by_school_status", (q) =>
        q.eq("schoolId", schoolId).eq("status", "active"),
      )
      .take(MAX_LEARNERS + 1),
    MAX_LEARNERS + 1,
    "learners",
  );

/** Rows up to a cap; reaching the cap fails loudly rather than dropping rows silently. */
export function capped<T>(rows: T[], cap: number, what: string): T[] {
  if (rows.length >= cap)
    throw new Error(`${what}: reached the ${cap}-row limit for one school.`);
  return rows;
}

export const linksOf = async (ctx: QueryCtx, schoolId: Id<"schools">) =>
  capped(
    await ctx.db
      .query("guardianships")
      .withIndex("by_school_learner", (q) => q.eq("schoolId", schoolId))
      .take(MAX_LINKS),
    MAX_LINKS,
    "guardianships",
  );

export const guardiansOf = async (ctx: QueryCtx, schoolId: Id<"schools">) =>
  capped(
    await ctx.db
      .query("guardians")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .take(MAX_LINKS),
    MAX_LINKS,
    "guardians",
  );

/**
 * Every active learner with their current answer per active purpose.
 * Guardian–child links are sensitive "family details" (DPA s. 2): the list
 * carries relationships for staff and above only; names and phones come
 * from `get` (staff and above; phones for data leads and owners).
 */
export const list = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const { member } = await requireMember(ctx, schoolId, "viewer");
    // Viewers (for example a board member) see answers, not family details.
    const seeFamily = ROLE_RANK[member.role] >= ROLE_RANK.staff;
    const purposes = await ctx.db
      .query("purposes")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .take(100);
    const activeIds = purposes.filter((p) => p.active).map((p) => p._id);
    // One bounded read per active purpose (at most MAX_ACTIVE_PURPOSES).
    const [learners, links, statuses] = await Promise.all([
      learnersOf(ctx, schoolId),
      linksOf(ctx, schoolId),
      Promise.all(
        activeIds.map((purposeId) =>
          ctx.db
            .query("consentStatus")
            .withIndex("by_school_purpose", (q) =>
              q.eq("schoolId", schoolId).eq("purposeId", purposeId),
            )
            .take(MAX_LEARNERS + 1),
        ),
      ).then((x) => x.flat()),
    ]);
    const now = Date.now();
    const active = purposes.filter((p) => p.active);
    const linksByLearner = groupBy(links, (l) => l.learnerId);
    const statusByKey = new Map(
      statuses.map((s) => [`${s.learnerId}|${s.purposeId}`, s]),
    );
    return {
      purposes: active.map((p) => ({ id: p._id, title: p.title })),
      learners: learners
        .filter((l) => l.status === "active")
        .sort(
          (a, b) =>
            a.className.localeCompare(b.className) ||
            a.firstName.localeCompare(b.firstName),
        )
        .map((l) => {
          const consent: Record<string, Status> = {};
          for (const p of active)
            consent[p._id] = currentStatus(
              statusByKey.get(`${l._id}|${p._id}`),
              p.validMonths,
              now,
            );
          const mine = linksByLearner.get(l._id) ?? [];
          return {
            id: l._id,
            name: displayName(l.firstName, l.lastInitial),
            className: l.className,
            admissionRef: l.admissionRef,
            guardianCount: seeFamily ? mine.length : 0,
            relationships: seeFamily ? mine.map((x) => x.relationship) : [],
            consent,
          };
        }),
    };
  },
});

/** One learner's guardians. Phone numbers only for data leads and owners. */
export const get = query({
  args: { schoolId: v.id("schools"), learnerId: v.id("learners") },
  handler: async (ctx, { schoolId, learnerId }) => {
    const { member } = await requireMember(ctx, schoolId, "staff");
    await own(ctx, schoolId, learnerId);
    const links = await ctx.db
      .query("guardianships")
      .withIndex("by_school_learner", (q) =>
        q.eq("schoolId", schoolId).eq("learnerId", learnerId),
      )
      .take(10);
    const seePhones = member.role === "owner" || member.role === "data_lead";
    const guardians = await Promise.all(
      links.map(async (link) => {
        const g = await ctx.db.get(link.guardianId);
        return g
          ? {
              id: g._id,
              name: g.name,
              relationship: link.relationship,
              phone: seePhones ? g.phoneE164 : undefined,
            }
          : null;
      }),
    );
    return { guardians: guardians.filter((g) => g !== null) };
  },
});

type Counts = {
  learnersAdded: number;
  learnersUpdated: number;
  guardiansAdded: number;
  links: number;
  unlinked: number;
};

/**
 * Imports a class list exported as CSV. Re-importing updates classes and
 * guardians without duplicates; the list is authoritative for each learner
 * it names, so a guardian no longer listed (for example an old, possibly
 * recycled number) is unlinked. Their past records stay as evidence.
 */
export const importRoster = mutation({
  args: { schoolId: v.id("schools"), csv: v.string() },
  handler: async (ctx, { schoolId, csv }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    requireConsentHub();
    if (csv.length > 2_000_000)
      fail("invalid", "The file is too large. Import it in parts.");
    const { rows, errors, missing } = parseRoster(csv);
    if (missing.length > 0) return { missing, errors, counts: null };

    // Three reads, then everything in memory.
    const [learners, guardians, links] = await Promise.all([
      learnersOf(ctx, schoolId),
      guardiansOf(ctx, schoolId),
      linksOf(ctx, schoolId),
    ]);
    const byAdmission = new Map(
      learners.filter((l) => l.admissionRef).map((l) => [l.admissionRef!, l]),
    );
    const byName = new Map(
      learners
        .filter((l) => !l.admissionRef)
        .map((l) => [
          `${l.className}|${l.firstName.toLowerCase()}|${l.lastInitial}`,
          l,
        ]),
    );
    const byPhone = new Map(guardians.map((g) => [g.phoneE164, g._id]));
    const linksByLearner = groupBy(links, (l) => l.learnerId);

    const counts: Counts = {
      learnersAdded: 0,
      learnersUpdated: 0,
      guardiansAdded: 0,
      links: 0,
      unlinked: 0,
    };
    let total = learners.length;
    const unlinked: {
      learnerId: Id<"learners">;
      guardianIds: Id<"guardians">[];
    }[] = [];
    for (const row of rows) {
      const nameKey = `${row.className}|${row.firstName.toLowerCase()}|${row.lastInitial}`;
      let found: Doc<"learners"> | undefined = row.admissionRef
        ? byAdmission.get(row.admissionRef)
        : byName.get(nameKey);
      // A learner who left and came back is matched on admission number.
      if (!found && row.admissionRef)
        found =
          (await ctx.db
            .query("learners")
            .withIndex("by_school_admission", (q) =>
              q.eq("schoolId", schoolId).eq("admissionRef", row.admissionRef),
            )
            .first()) ?? undefined;
      let learnerId: Id<"learners">;
      if (found) {
        learnerId = found._id;
        if (found.status !== "active" && ++total > MAX_LEARNERS)
          fail("limit", `A school can have up to ${MAX_LEARNERS} learners.`);
        if (found.className !== row.className || found.status !== "active") {
          await ctx.db.patch(learnerId, {
            className: row.className,
            status: "active",
            leftAt: undefined,
          });
          counts.learnersUpdated++;
        }
      } else {
        if (++total > MAX_LEARNERS)
          fail("limit", `A school can have up to ${MAX_LEARNERS} learners.`);
        const doc = {
          schoolId,
          firstName: row.firstName,
          lastInitial: row.lastInitial,
          className: row.className,
          admissionRef: row.admissionRef,
          status: "active" as const,
        };
        learnerId = await ctx.db.insert("learners", doc);
        const local = { _id: learnerId, _creationTime: Date.now(), ...doc };
        if (row.admissionRef) byAdmission.set(row.admissionRef, local);
        else byName.set(nameKey, local);
        counts.learnersAdded++;
      }

      const existing = linksByLearner.get(learnerId) ?? [];
      const listed = new Set<Id<"guardians">>();
      for (const [i, g] of row.guardians.entries()) {
        let guardianId = byPhone.get(g.phone);
        if (!guardianId) {
          guardianId = await ctx.db.insert("guardians", {
            schoolId,
            name: g.name,
            phoneE164: g.phone,
            preferredLanguage: "en",
          });
          byPhone.set(g.phone, guardianId);
          counts.guardiansAdded++;
        }
        listed.add(guardianId);
        if (existing.some((l) => l.guardianId === guardianId)) continue;
        const link = {
          schoolId,
          learnerId,
          guardianId,
          relationship: g.relationship,
          isPrimary: existing.length === 0 && i === 0,
        };
        const linkId = await ctx.db.insert("guardianships", link);
        existing.push({ _id: linkId, _creationTime: Date.now(), ...link });
        counts.links++;
      }
      const gone = existing.filter((l) => !listed.has(l.guardianId));
      for (const old of gone) {
        await ctx.db.delete(old._id);
        counts.unlinked++;
      }
      if (gone.length > 0)
        unlinked.push({
          learnerId,
          guardianIds: gone.map((g) => g.guardianId),
        });
      linksByLearner.set(
        learnerId,
        existing.filter((l) => listed.has(l.guardianId)),
      );
    }

    // Closing requests and recomputing status is per learner work: done in
    // chunks afterwards, so a mass unlink cannot exceed one transaction.
    for (let i = 0; i < unlinked.length; i += UNLINK_CHUNK)
      await ctx.scheduler.runAfter(0, internal.learners.afterUnlink, {
        schoolId,
        items: unlinked.slice(i, i + UNLINK_CHUNK),
      });

    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "roster.imported",
      entityType: "school",
      entityId: schoolId,
      payload: { ...counts, rejected: errors.length },
    });
    return { missing: [], errors, counts };
  },
});

const UNLINK_CHUNK = 100;

/**
 * After an import unlinks guardians: their open requests close (that number
 * gets no more reminders or say over the child) and the child's status is
 * recomputed from the guardians still linked.
 */
export const afterUnlink = internalMutation({
  args: {
    schoolId: v.id("schools"),
    items: v.array(
      v.object({
        learnerId: v.id("learners"),
        guardianIds: v.array(v.id("guardians")),
      }),
    ),
  },
  handler: async (ctx, { schoolId, items }) => {
    for (const { learnerId, guardianIds } of items) {
      const requests = await ctx.db
        .query("consentRequests")
        .withIndex("by_school_learner", (q) =>
          q.eq("schoolId", schoolId).eq("learnerId", learnerId),
        )
        .take(200);
      for (const r of requests)
        if (
          guardianIds.includes(r.guardianId) &&
          (r.status === "queued" ||
            r.status === "sent" ||
            r.status === "failed")
        )
          await setRequestStatus(ctx, r, "closed", {
            nextReminderAt: undefined,
          });
      await recomputeLearner(ctx, schoolId, learnerId);
    }
  },
});

/** A learner who has left: no more consent requests; records stay as evidence. */
export const markLeft = mutation({
  args: { schoolId: v.id("schools"), learnerId: v.id("learners") },
  handler: async (ctx, { schoolId, learnerId }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const learner = await own(ctx, schoolId, learnerId);
    if (learner.status === "left") return;
    await ctx.db.patch(learnerId, { status: "left", leftAt: Date.now() });
    const requests = await ctx.db
      .query("consentRequests")
      .withIndex("by_school_learner", (q) =>
        q.eq("schoolId", schoolId).eq("learnerId", learnerId),
      )
      .take(500);
    for (const r of requests)
      if (r.status === "queued" || r.status === "sent" || r.status === "failed")
        await setRequestStatus(ctx, r, "closed", { nextReminderAt: undefined });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "learner.left",
      entityType: "learner",
      entityId: learnerId,
    });
  },
});
