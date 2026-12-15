/**
 * The policy studio (docs/ARCHITECTURE.md §6.3): drafts from the school's
 * structured records, edits, approval by a data lead or owner, publication
 * and version history. The AI receives only the snapshot in lib/policies.ts;
 * contact details are filled in afterwards. Without ANTHROPIC_API_KEY,
 * drafts come from the legal templates, so the workflow works everywhere.
 */
import Anthropic from "@anthropic-ai/sdk";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { appendAudit } from "./lib/auditLog";
import { fail, requireMember, text } from "./lib/auth";
import {
  buildSnapshot,
  canonical,
  contactsFrom,
  DOCUMENT_HINTS,
  DOCUMENT_KINDS,
  DOCUMENT_TITLES,
  fillContacts,
  MISSING_CONTACT,
  personalDataIn,
  PROMPT_VERSION,
  sha256Hex,
  stripHtml,
  SYSTEM_PROMPT,
  templateDraft,
  unsafeDraft,
  userPrompt,
  type DocumentKind,
  type Snapshot,
} from "./lib/policies";
import { documentKind } from "./validators";

export const MODEL = "claude-opus-5-5";
const MAX_BODY = 60_000;

const docOf = (ctx: QueryCtx, schoolId: Id<"schools">, kind: DocumentKind) =>
  ctx.db
    .query("documents")
    .withIndex("by_school_kind", (q) =>
      q.eq("schoolId", schoolId).eq("kind", kind),
    )
    .unique();

const summary = (v: Doc<"documentVersions"> | null) =>
  v && {
    id: v._id,
    version: v.version,
    status: v.status,
    source: v.source,
    createdAt: v._creationTime,
    approvedAt: v.approvedAt,
    publishedAt: v.publishedAt,
  };

/** Each kind with its latest and published versions. */
export const list = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    await requireMember(ctx, schoolId, "viewer");
    const rows = await Promise.all(
      DOCUMENT_KINDS.map(async (kind) => {
        const doc = await docOf(ctx, schoolId, kind);
        const [latest, published] = await Promise.all([
          doc?.latestVersionId ? ctx.db.get(doc.latestVersionId) : null,
          doc?.publishedVersionId ? ctx.db.get(doc.publishedVersionId) : null,
        ]);
        return {
          kind,
          title: DOCUMENT_TITLES[kind],
          hint: DOCUMENT_HINTS[kind],
          latest: summary(latest),
          published: summary(published),
        };
      }),
    );
    return { documents: rows, ai: !!process.env.ANTHROPIC_API_KEY };
  },
});

/** One document: every version (newest first) with the latest and published bodies. */
export const get = query({
  args: { schoolId: v.id("schools"), kind: documentKind },
  handler: async (ctx, { schoolId, kind }) => {
    await requireMember(ctx, schoolId, "viewer");
    const doc = await docOf(ctx, schoolId, kind);
    if (!doc)
      return {
        kind,
        title: DOCUMENT_TITLES[kind],
        versions: [],
        latest: null,
        published: null,
      };
    const versions = await ctx.db
      .query("documentVersions")
      .withIndex("by_document_version", (q) => q.eq("documentId", doc._id))
      .order("desc")
      .take(50);
    const [latest, published] = await Promise.all([
      doc.latestVersionId ? ctx.db.get(doc.latestVersionId) : null,
      doc.publishedVersionId ? ctx.db.get(doc.publishedVersionId) : null,
    ]);
    const body = (x: Doc<"documentVersions"> | null) =>
      x && { ...summary(x)!, body: x.body, model: x.model };
    return {
      kind,
      title: DOCUMENT_TITLES[kind],
      versions: versions.map((x) => summary(x)!),
      latest: body(latest),
      published: body(published),
    };
  },
});

// --------------------------------------------------------------- Drafting

/** The caller's membership and the school's snapshot, read with the caller's identity. */
export const draftContext = internalQuery({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const { member, school } = await requireMember(ctx, schoolId, "staff");
    const [activities, suppliers, purposes, members, guardians] =
      await Promise.all([
        ctx.db
          .query("processingActivities")
          .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
          .take(100),
        ctx.db
          .query("suppliers")
          .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
          .take(100),
        ctx.db
          .query("purposes")
          .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
          .take(30),
        ctx.db
          .query("memberships")
          .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
          .take(200),
        // Learners store a first name only, so guardians' full names stand in.
        ctx.db
          .query("guardians")
          .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
          .take(4000),
      ]);
    const snapshot: Snapshot = buildSnapshot({
      school,
      activities,
      purposes: purposes.filter((p) => p.active),
      suppliers,
    });
    const lead = school.dataLeadId && (await ctx.db.get(school.dataLeadId));
    return {
      memberId: member._id,
      snapshot,
      /** Never sent anywhere: only to check the snapshot and the AI's draft. */
      names: [...members, ...guardians].map((x) => x.name),
      contacts: contactsFrom(school, lead ? lead.name : undefined),
    };
  },
});

type Drafted =
  | { body: string; source: "ai"; model: string }
  | { body: string; source: "template"; fallback?: string };

/**
 * Drafts with Claude when configured. On a refusal, an API error or a draft
 * that fails the checks, it falls back to the template and says why.
 */
async function generate(
  kind: DocumentKind,
  snapshot: Snapshot,
  names: string[],
): Promise<Drafted> {
  const draft = templateDraft(kind, snapshot);
  if (!process.env.ANTHROPIC_API_KEY)
    return { body: draft, source: "template" };
  const fallback = (why: string): Drafted => ({
    body: draft,
    source: "template",
    fallback: `The AI draft was not used because ${why}, so this draft comes from the legal template.`,
  });
  // Well inside Convex's 10-minute action limit, so the fallback always runs.
  // No retries: a retried timeout would double the wait.
  const client = new Anthropic({ timeout: 240_000, maxRetries: 0 });
  let response;
  try {
    response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: [
        {
          type: "text",
          text: SYSTEM_PROMPT,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: userPrompt(kind, snapshot, draft) }],
    });
  } catch (error) {
    if (!(error instanceof Anthropic.APIError)) throw error;
    console.error(
      `Claude API error ${error.status}: drafting from the template`,
    );
    return fallback("the AI service was unavailable");
  }
  if (response.stop_reason !== "end_turn")
    return fallback("the AI did not finish the draft");
  const body = response.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("\n")
    .trim();
  if (body.length < 200) return fallback("the AI draft was too short");
  const unsafe = unsafeDraft(body, draft, names);
  if (unsafe) return fallback(unsafe);
  return { body, source: "ai", model: response.model };
}

export const draft = action({
  args: { schoolId: v.id("schools"), kind: documentKind },
  handler: async (
    ctx,
    { schoolId, kind },
  ): Promise<{ versionId: Id<"documentVersions">; fallback?: string }> => {
    const c = await ctx.runQuery(internal.documents.draftContext, { schoolId });
    if (c.snapshot.activities.length === 0)
      fail(
        "invalid",
        "Add what your school does with personal data in Inventory first: the documents are built from it.",
      );
    const personal = personalDataIn(c.snapshot, c.names);
    if (personal.length > 0)
      fail(
        "invalid",
        `Some records look like they contain a name, phone number, email or ID number, which is never sent for drafting: ${personal
          .slice(0, 3)
          .join("; ")}. Edit them in Inventory or Consent first.`,
      );
    const out = await generate(kind, c.snapshot, c.names);
    const versionId = await ctx.runMutation(internal.documents.saveVersion, {
      schoolId,
      kind,
      memberId: c.memberId,
      body: fillContacts(stripHtml(out.body), c.contacts),
      source: out.source,
      inputSnapshotHash: await sha256Hex(canonical(c.snapshot)),
      promptVersion: out.source === "ai" ? PROMPT_VERSION : undefined,
      model: out.source === "ai" ? out.model : undefined,
    });
    return {
      versionId,
      fallback: out.source === "template" ? out.fallback : undefined,
    };
  },
});

async function addVersion(
  ctx: MutationCtx,
  a: {
    schoolId: Id<"schools">;
    kind: DocumentKind;
    memberId: Id<"memberships">;
    body: string;
    source: Doc<"documentVersions">["source"];
    inputSnapshotHash?: string;
    promptVersion?: string;
    model?: string;
  },
) {
  let doc = await docOf(ctx, a.schoolId, a.kind);
  if (!doc) {
    const id = await ctx.db.insert("documents", {
      schoolId: a.schoolId,
      kind: a.kind,
    });
    doc = (await ctx.db.get(id))!;
  }
  const last = await ctx.db
    .query("documentVersions")
    .withIndex("by_document_version", (q) => q.eq("documentId", doc._id))
    .order("desc")
    .first();
  if (last?.body === a.body)
    fail(
      "conflict",
      a.source === "human"
        ? "Nothing has changed since the latest version."
        : "Your records have not changed since the latest version, so the draft would be the same.",
    );
  const version = (last?.version ?? 0) + 1;
  const id = await ctx.db.insert("documentVersions", {
    schoolId: a.schoolId,
    documentId: doc._id,
    version,
    body: a.body,
    source: a.source,
    status: "draft",
    createdBy: a.memberId,
    inputSnapshotHash: a.inputSnapshotHash,
    promptVersion: a.promptVersion,
    model: a.model,
  });
  // An unapproved draft is replaced by the new one.
  if (last?.status === "draft")
    await ctx.db.patch(last._id, { status: "superseded" });
  await ctx.db.patch(doc._id, { latestVersionId: id });
  await appendAudit(ctx, {
    schoolId: a.schoolId,
    actor: a.memberId,
    action: a.source === "human" ? "document.edited" : "document.drafted",
    entityType: "document",
    entityId: id,
    payload: {
      kind: a.kind,
      version,
      source: a.source,
      inputSnapshotHash: a.inputSnapshotHash ?? null,
      promptVersion: a.promptVersion ?? null,
      model: a.model ?? null,
      body: a.body,
    },
  });
  return id;
}

export const saveVersion = internalMutation({
  args: {
    schoolId: v.id("schools"),
    kind: documentKind,
    memberId: v.id("memberships"),
    body: v.string(),
    source: v.union(v.literal("ai"), v.literal("template")),
    inputSnapshotHash: v.string(),
    promptVersion: v.optional(v.string()),
    model: v.optional(v.string()),
  },
  handler: (ctx, a) => addVersion(ctx, a),
});

/** A person edits the latest text; it becomes a new draft version. */
export const edit = mutation({
  args: { schoolId: v.id("schools"), kind: documentKind, body: v.string() },
  handler: async (ctx, { schoolId, kind, body }) => {
    const { member } = await requireMember(ctx, schoolId, "staff");
    return addVersion(ctx, {
      schoolId,
      kind,
      memberId: member._id,
      body: stripHtml(text(body, MAX_BODY, 20, true)),
      source: "human",
    });
  },
});

async function ownVersion(
  ctx: MutationCtx,
  schoolId: Id<"schools">,
  versionId: Id<"documentVersions">,
) {
  const ver = await ctx.db.get(versionId);
  if (!ver || ver.schoolId !== schoolId) fail("not_found");
  const doc = (await ctx.db.get(ver.documentId))!;
  return { ver, doc };
}

/** A data lead or owner approves a version: it now counts for readiness. */
export const approve = mutation({
  args: { schoolId: v.id("schools"), versionId: v.id("documentVersions") },
  handler: async (ctx, { schoolId, versionId }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const { ver, doc } = await ownVersion(ctx, schoolId, versionId);
    if (ver.status !== "draft")
      fail("conflict", "Only a draft can be approved.");
    if (doc.latestVersionId !== ver._id)
      fail("conflict", "A newer version exists. Review that one.");
    if (ver.body.includes(MISSING_CONTACT))
      fail(
        "invalid",
        "Some contact details are missing. Add them in Settings, then redraft.",
      );
    // An earlier approval that was never published no longer applies.
    if (
      doc.approvedVersionId &&
      doc.approvedVersionId !== doc.publishedVersionId
    )
      await ctx.db.patch(doc.approvedVersionId, { status: "superseded" });
    await ctx.db.patch(versionId, {
      status: "approved",
      approvedBy: member._id,
      approvedAt: Date.now(),
    });
    await ctx.db.patch(doc._id, { approvedVersionId: versionId });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "document.approved",
      entityType: "document",
      entityId: versionId,
      // Binds the approval to the exact text.
      payload: {
        kind: doc.kind,
        version: ver.version,
        bodyHash: await sha256Hex(ver.body),
      },
    });
  },
});

/** Publishing an approved version supersedes the previously published one. */
export const publish = mutation({
  args: { schoolId: v.id("schools"), versionId: v.id("documentVersions") },
  handler: async (ctx, { schoolId, versionId }) => {
    const { member } = await requireMember(ctx, schoolId, "data_lead");
    const { ver, doc } = await ownVersion(ctx, schoolId, versionId);
    if (ver.status !== "approved" || doc.approvedVersionId !== versionId)
      fail("conflict", "Approve this version before publishing it.");
    if (doc.publishedVersionId && doc.publishedVersionId !== versionId)
      await ctx.db.patch(doc.publishedVersionId, { status: "superseded" });
    await ctx.db.patch(versionId, {
      status: "published",
      publishedAt: Date.now(),
    });
    await ctx.db.patch(doc._id, { publishedVersionId: versionId });
    await appendAudit(ctx, {
      schoolId,
      actor: member._id,
      action: "document.published",
      entityType: "document",
      entityId: versionId,
      payload: {
        kind: doc.kind,
        version: ver.version,
        bodyHash: await sha256Hex(ver.body),
      },
    });
  },
});
