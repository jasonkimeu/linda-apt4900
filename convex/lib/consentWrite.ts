/**
 * The one place consent is written (docs/ARCHITECTURE.md §6.2): append-only
 * records, the derived consentStatus row, the request's status and the audit
 * event, all in the same transaction, for SMS replies, the consent page and
 * staff paper entries alike.
 */
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { appendAudit } from "./auditLog";
import type { Decision } from "./consent";

export type DecisionInput = { purposeId: Id<"purposes">; decision: Decision };
type RequestStatus = Doc<"consentRequests">["status"];

/**
 * Changes a request's status and keeps its campaign's counters in step.
 * `extra` is patched onto the request too.
 */
export async function setRequestStatus(
  ctx: MutationCtx,
  r: Doc<"consentRequests">,
  status: RequestStatus,
  extra: Partial<Doc<"consentRequests">> = {},
) {
  await ctx.db.patch(r._id, { status, ...extra });
  // Only answered and failed are counted; skipping other moves avoids
  // write conflicts on the campaign while a send is in progress.
  const counted = (x: RequestStatus) => x === "answered" || x === "failed";
  if (r.status === status || (!counted(r.status) && !counted(status))) return;
  const c = await ctx.db.get(r.campaignId);
  if (!c) return;
  const counts = { ...(c.counts ?? { requests: 0, answered: 0, failed: 0 }) };
  if (r.status === "answered") counts.answered--;
  if (r.status === "failed") counts.failed--;
  if (status === "answered") counts.answered++;
  if (status === "failed") counts.failed++;
  await ctx.db.patch(c._id, { counts });
}

/** Each guardian's latest record for one purpose → the learner's current status row. */
async function refreshStatus(
  ctx: MutationCtx,
  schoolId: Id<"schools">,
  learnerId: Id<"learners">,
  purposeId: Id<"purposes">,
  records: Pick<
    Doc<"consentRecords">,
    "guardianId" | "purposeId" | "decision" | "at" | "noticeVersion"
  >[],
  /** Guardians currently linked to the learner. */
  linked: Set<string>,
) {
  const latest = new Map<string, (typeof records)[number]>();
  for (const r of records)
    // A guardian the school has unlinked (for example an old number) no longer decides.
    if (r.purposeId === purposeId && linked.has(r.guardianId)) {
      const prev = latest.get(r.guardianId);
      if (!prev || r.at >= prev.at) latest.set(r.guardianId, r);
    }
  const current = [...latest.values()];
  const row = await ctx.db
    .query("consentStatus")
    .withIndex("by_school_learner_purpose", (q) =>
      q
        .eq("schoolId", schoolId)
        .eq("learnerId", learnerId)
        .eq("purposeId", purposeId),
    )
    .unique();
  if (current.length === 0) {
    if (row) await ctx.db.delete(row._id);
    return;
  }
  // Most protective (DPA s. 33): any refusal or withdrawal means no.
  const granted = current.every((r) => r.decision === "granted");
  const next = {
    status: granted ? ("granted" as const) : ("refused" as const),
    grantedAt: granted ? Math.min(...current.map((r) => r.at)) : undefined,
    noticeVersion: granted
      ? Math.min(...current.map((r) => r.noticeVersion))
      : undefined,
    updatedAt: Date.now(),
  };
  if (row) await ctx.db.patch(row._id, next);
  else
    await ctx.db.insert("consentStatus", {
      schoolId,
      learnerId,
      purposeId,
      ...next,
    });
}

const linkedGuardians = async (
  ctx: MutationCtx,
  schoolId: Id<"schools">,
  learnerId: Id<"learners">,
) =>
  new Set<string>(
    (
      await ctx.db
        .query("guardianships")
        .withIndex("by_school_learner", (q) =>
          q.eq("schoolId", schoolId).eq("learnerId", learnerId),
        )
        .take(10)
    ).map((l) => l.guardianId),
  );

/** Recomputes a learner's status rows, for example after a guardian is unlinked. */
export async function recomputeLearner(
  ctx: MutationCtx,
  schoolId: Id<"schools">,
  learnerId: Id<"learners">,
) {
  const records = await ctx.db
    .query("consentRecords")
    .withIndex("by_school_learner", (q) =>
      q.eq("schoolId", schoolId).eq("learnerId", learnerId),
    )
    .take(2000);
  const linked = await linkedGuardians(ctx, schoolId, learnerId);
  for (const purposeId of new Set(records.map((r) => r.purposeId)))
    await refreshStatus(ctx, schoolId, learnerId, purposeId, records, linked);
}

export async function recordDecisions(
  ctx: MutationCtx,
  o: {
    schoolId: Id<"schools">;
    learnerId: Id<"learners">;
    guardianId: Id<"guardians">;
    decisions: DecisionInput[];
    channel: Doc<"consentRecords">["channel"];
    /** Membership id for staff entries; otherwise the guardian acted. */
    actor?: Id<"memberships">;
    request?: Doc<"consentRequests">;
    phoneE164?: string;
    smsMessageId?: Id<"smsMessages">;
    evidenceFileId?: Id<"_storage">;
  },
): Promise<DecisionInput[]> {
  const at = Date.now();
  const records = await ctx.db
    .query("consentRecords")
    .withIndex("by_school_learner", (q) =>
      q.eq("schoolId", o.schoolId).eq("learnerId", o.learnerId),
    )
    .take(2000);
  const latest = (purposeId: Id<"purposes">) =>
    records
      .filter((r) => r.guardianId === o.guardianId && r.purposeId === purposeId)
      .reduce<(typeof records)[number] | null>(
        (best, r) => (!best || r.at >= best.at ? r : best),
        null,
      );

  // A former guardian's answer is kept as evidence but does not decide the status.
  const linked = await linkedGuardians(ctx, o.schoolId, o.learnerId);
  // One decision per purpose; the last one given wins.
  const decisions = [
    ...new Map(o.decisions.map((d) => [d.purposeId, d])).values(),
  ];
  const written: DecisionInput[] = [];
  for (const d of decisions) {
    const purpose = await ctx.db.get(d.purposeId);
    if (!purpose || purpose.schoolId !== o.schoolId) continue;
    const last = latest(d.purposeId);
    if (d.decision === "withdrawn" && last?.decision !== "granted") continue;
    // A parent agrees to the wording they were sent, not today's.
    const i = o.request?.purposeIds.indexOf(d.purposeId) ?? -1;
    const noticeVersion =
      o.channel !== "staff" && o.request && i >= 0
        ? (o.request.noticeVersions[i] ?? purpose.noticeVersion)
        : purpose.noticeVersion;
    // Only a true repeat is ignored (the same answer to the same request and
    // wording, such as a resent SMS). Answering YES again to a renewal
    // request is a new grant: it renews the consent.
    if (
      last?.decision === d.decision &&
      last.requestId === o.request?._id &&
      last.noticeVersion === noticeVersion &&
      // A new signed slip is a new entry.
      last.evidenceFileId === o.evidenceFileId
    )
      continue;
    const row = {
      schoolId: o.schoolId,
      learnerId: o.learnerId,
      guardianId: o.guardianId,
      purposeId: d.purposeId,
      decision: d.decision,
      channel: o.channel,
      phoneE164: o.phoneE164,
      smsMessageId: o.smsMessageId,
      evidenceFileId: o.evidenceFileId,
      noticeVersion,
      requestId: o.request?._id,
      at,
    };
    const id = await ctx.db.insert("consentRecords", row);
    records.push({ _id: id, _creationTime: at, ...row });
    await refreshStatus(
      ctx,
      o.schoolId,
      o.learnerId,
      d.purposeId,
      records,
      linked,
    );
    written.push(d);
  }

  if (
    o.request &&
    o.request.status !== "answered" &&
    o.request.status !== "closed"
  )
    await setRequestStatus(ctx, o.request, "answered", {
      answeredAt: at,
      nextReminderAt: undefined,
    });
  if (written.length > 0)
    await appendAudit(ctx, {
      schoolId: o.schoolId,
      actor: o.actor ?? `parent:${o.guardianId}`,
      action: "consent.recorded",
      entityType: "learner",
      entityId: o.learnerId,
      payload: {
        channel: o.channel,
        requestId: o.request?._id ?? null,
        guardianId: o.guardianId,
        decisions: written,
        evidenceFileId: o.evidenceFileId ?? null,
      },
    });
  return written;
}

/** "1 YES, 2 NO" for the confirmation SMS, in the request's numbering. */
export function summarise(
  purposeIds: Id<"purposes">[],
  decisions: DecisionInput[],
): string {
  const word = {
    granted: "YES",
    refused: "NO",
    withdrawn: "WITHDRAWN",
  } as const;
  return purposeIds
    .map((id, i) => {
      const d = decisions.find((x) => x.purposeId === id);
      return d ? `${i + 1} ${word[d.decision]}` : null;
    })
    .filter(Boolean)
    .join(", ");
}
