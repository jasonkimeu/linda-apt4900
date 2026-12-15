import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  answer,
  billing,
  documentKind,
  breachKind,
  channel,
  consentDecision,
  dataSubject,
  lawfulBasis,
  leadKind,
  learnerBand,
  learnerScope,
  legalEstablishment,
  plan,
  requestChannel,
  requestStatus,
  requestType,
  role,
  selfServePlan,
  sensitive,
  turnoverBand,
} from "./validators";

/**
 * Linda's data model (docs/ARCHITECTURE.md §5). Every school table carries
 * `schoolId` and every index on it starts with `schoolId`, so a query can only
 * ever read one school's data. Tables are added milestone by milestone.
 */
export default defineSchema({
  /** One row per school (the tenant). Profile fields mirror Form DPR 1. */
  schools: defineTable({
    name: v.string(),
    county: v.optional(v.string()),
    postalAddress: v.optional(v.string()),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    legalEstablishment: v.optional(legalEstablishment),
    learnerCount: v.optional(v.number()),
    staffCount: v.optional(v.number()),
    turnoverBand: v.optional(turnoverBand),
    /** The member who looks after data protection day to day. */
    dataLeadId: v.optional(v.id("memberships")),
    /** The ODPC registration certificate, once the school is registered (FR19). */
    odpcCertificate: v.optional(v.string()),
    odpcExpiresAt: v.optional(v.number()),
    /** The school chose to publish its Parent Trust page (M7). */
    trustPublished: v.optional(v.boolean()),
    /** Clerk token identifier of the person who created the school. */
    createdBy: v.string(),
  }),

  /**
   * Staff access. Clerk proves identity; the school's role lives here
   * (ADR-2). Invitations are matched to a verified email on first sign-in.
   */
  memberships: defineTable({
    schoolId: v.id("schools"),
    email: v.string(),
    name: v.string(),
    role,
    status: v.union(v.literal("invited"), v.literal("active")),
    /** Set when the invitation is accepted. */
    tokenIdentifier: v.optional(v.string()),
    invitedBy: v.optional(v.id("memberships")),
    /** Invitations lapse after 14 days (members.INVITE_TTL_MS). */
    expiresAt: v.optional(v.number()),
  })
    .index("by_school", ["schoolId"])
    .index("by_school_token", ["schoolId", "tokenIdentifier"])
    .index("by_school_email", ["schoolId", "email"])
    .index("by_token", ["tokenIdentifier"])
    .index("by_email_status", ["email", "status"]),

  /** Record of processing (Form DPR 1, Sections 2 and 3). */
  processingActivities: defineTable({
    schoolId: v.id("schools"),
    name: v.string(),
    purpose: v.string(),
    dataSubjects: v.array(dataSubject),
    dataCategories: v.array(v.string()),
    sensitive: v.array(sensitive),
    lawfulBasis,
    retention: v.string(),
    storage: v.array(v.string()),
    templateKey: v.optional(v.string()),
  }).index("by_school", ["schoolId"]),

  /** Every company or app that receives school data (Form DPR 1, Section 4). */
  suppliers: defineTable({
    schoolId: v.id("schools"),
    name: v.string(),
    service: v.string(),
    country: v.string(),
    activityIds: v.array(v.id("processingActivities")),
    learnerScope,
    /** Written data processing terms in place (DPA s. 42(2)(b)). */
    hasDpa: v.boolean(),
    templateKey: v.optional(v.string()),
  }).index("by_school", ["schoolId"]),

  /** Risks and safeguards (Form DPR 1, Section 5). */
  securityMeasures: defineTable({
    schoolId: v.id("schools"),
    risk: v.string(),
    safeguard: v.string(),
    templateKey: v.optional(v.string()),
  }).index("by_school", ["schoolId"]),

  /** Head of each school's audit chain (docs/ARCHITECTURE.md §7). */
  auditState: defineTable({
    schoolId: v.id("schools"),
    seq: v.number(),
    mac: v.string(),
    keyId: v.string(),
  }).index("by_school", ["schoolId"]),

  /** Append-only. Ids and hashes only, never personal data. */
  auditEvents: defineTable({
    schoolId: v.id("schools"),
    seq: v.number(),
    at: v.number(),
    actor: v.string(),
    action: v.string(),
    entityType: v.string(),
    entityId: v.string(),
    payloadHash: v.string(),
    mac: v.string(),
    keyId: v.string(),
  }).index("by_school_seq", ["schoolId", "seq"]),

  // ------------------------------------------------------- Consent hub (M4)

  /** Minimal by design: no birth certificate numbers or health data. */
  learners: defineTable({
    schoolId: v.id("schools"),
    firstName: v.string(),
    lastInitial: v.string(),
    className: v.string(),
    admissionRef: v.optional(v.string()),
    status: v.union(v.literal("active"), v.literal("left")),
    leftAt: v.optional(v.number()),
  })
    .index("by_school", ["schoolId"])
    .index("by_school_status", ["schoolId", "status"])
    .index("by_school_class", ["schoolId", "className"])
    .index("by_school_admission", ["schoolId", "admissionRef"]),

  guardians: defineTable({
    schoolId: v.id("schools"),
    name: v.string(),
    /** E.164 Kenyan mobile. Possession of this phone verifies SMS replies. */
    phoneE164: v.string(),
    /** The school confirms numbers each school year (numbers are recycled). */
    phoneVerifiedAt: v.optional(v.number()),
    preferredLanguage: v.union(v.literal("en"), v.literal("sw")),
  })
    .index("by_school", ["schoolId"])
    .index("by_school_phone", ["schoolId", "phoneE164"]),

  /** Guardian–child links: sensitive "family details" (DPA s. 2). */
  guardianships: defineTable({
    schoolId: v.id("schools"),
    learnerId: v.id("learners"),
    guardianId: v.id("guardians"),
    relationship: v.string(),
    isPrimary: v.boolean(),
  })
    .index("by_school_learner", ["schoolId", "learnerId"])
    .index("by_school_guardian", ["schoolId", "guardianId"]),

  /** What the school asks parents to agree to, for example website photos. */
  purposes: defineTable({
    schoolId: v.id("schools"),
    templateKey: v.optional(v.string()),
    /** Short: it appears, numbered, in the SMS. */
    title: v.string(),
    plainDescription: v.string(),
    /** A grant lapses after this many months unless renewed. */
    validMonths: v.number(),
    /** Bumped when the title or description changes; stored with each record. */
    noticeVersion: v.number(),
    active: v.boolean(),
  }).index("by_school", ["schoolId"]),

  consentCampaigns: defineTable({
    schoolId: v.id("schools"),
    title: v.string(),
    purposeIds: v.array(v.id("purposes")),
    /** Classes asked; empty means every active learner. */
    classes: v.array(v.string()),
    status: v.union(
      v.literal("draft"),
      v.literal("sending"),
      v.literal("open"),
      v.literal("closed"),
      /** An automatic draft staff discarded: kept so it is not drafted again at once. */
      v.literal("dismissed"),
    ),
    /** Drafted by the re-consent autopilot rather than a person. */
    auto: v.optional(v.boolean()),
    /** Renewal drafts ask only these learners' guardians, never those who refused. */
    learnerIds: v.optional(v.array(v.id("learners"))),
    createdBy: v.string(),
    sentAt: v.optional(v.number()),
    closesAt: v.optional(v.number()),
    /** Kept by setRequestStatus, so lists never count requests one by one. */
    counts: v.optional(
      v.object({
        requests: v.number(),
        answered: v.number(),
        failed: v.number(),
      }),
    ),
  })
    .index("by_school", ["schoolId"])
    // Global, for the close and stuck-sending crons.
    .index("by_status_closes", ["status", "closesAt"]),

  /** One per learner per guardian per campaign: a reference code and a link. */
  consentRequests: defineTable({
    schoolId: v.id("schools"),
    campaignId: v.id("consentCampaigns"),
    learnerId: v.id("learners"),
    guardianId: v.id("guardians"),
    /** Numbered in this order in the SMS and on the page. */
    purposeIds: v.array(v.id("purposes")),
    /** The wording version of each purpose when the request was sent. */
    noticeVersions: v.array(v.number()),
    refCode: v.string(),
    /** SHA-256 of the link token; the token itself is never stored. */
    tokenHash: v.string(),
    status: v.union(
      v.literal("queued"),
      v.literal("sent"),
      v.literal("answered"),
      v.literal("failed"),
      v.literal("closed"),
    ),
    /** Granting closes here; withdrawal stays open (DPA s. 32(2)). */
    expiresAt: v.number(),
    sendAttempts: v.number(),
    remindersSent: v.number(),
    nextReminderAt: v.optional(v.number()),
    answeredAt: v.optional(v.number()),
  })
    .index("by_school_campaign", ["schoolId", "campaignId"])
    .index("by_school_learner", ["schoolId", "learnerId"])
    // Deliberately global (docs/ARCHITECTURE.md §5): high-entropy, one row.
    .index("by_refCode", ["refCode"])
    .index("by_tokenHash", ["tokenHash"])
    // Global, for the reminder and close crons.
    .index("by_status_reminder", ["status", "nextReminderAt"])
    .index("by_status_expires", ["status", "expiresAt"]),

  /** Append-only evidence. Erasing `phoneE164` is the only change ever made. */
  consentRecords: defineTable({
    schoolId: v.id("schools"),
    learnerId: v.id("learners"),
    guardianId: v.id("guardians"),
    purposeId: v.id("purposes"),
    decision: consentDecision,
    channel,
    phoneE164: v.optional(v.string()),
    smsMessageId: v.optional(v.id("smsMessages")),
    /** Scan of the signed paper slip, for staff entries. */
    evidenceFileId: v.optional(v.id("_storage")),
    noticeVersion: v.number(),
    requestId: v.optional(v.id("consentRequests")),
    at: v.number(),
  })
    .index("by_school_learner", ["schoolId", "learnerId"])
    .index("by_school_purpose", ["schoolId", "purposeId"])
    // Global: a scanned slip is evidence for one entry only.
    .index("by_evidence", ["evidenceFileId"]),

  /**
   * The current answer per learner and purpose, derived from consentRecords
   * by recordDecisions (each guardian's latest record; any refusal or
   * withdrawal wins). No row means nobody has answered.
   */
  consentStatus: defineTable({
    schoolId: v.id("schools"),
    learnerId: v.id("learners"),
    purposeId: v.id("purposes"),
    status: v.union(v.literal("granted"), v.literal("refused")),
    /** For a grant: the oldest of the guardians' current grants (it lapses first). */
    grantedAt: v.optional(v.number()),
    /** For a grant: the oldest wording a current grant agreed to. */
    noticeVersion: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_school_learner_purpose", ["schoolId", "learnerId", "purposeId"])
    .index("by_school_purpose", ["schoolId", "purposeId"]),

  smsMessages: defineTable({
    /** Unknown for inbound messages from numbers that match no school. */
    schoolId: v.optional(v.id("schools")),
    direction: v.union(v.literal("out"), v.literal("in")),
    phoneE164: v.string(),
    body: v.string(),
    providerMessageId: v.optional(v.string()),
    status: v.union(
      v.literal("queued"),
      v.literal("sent"),
      v.literal("delivered"),
      v.literal("failed"),
      v.literal("received"),
      v.literal("simulated"),
    ),
    segments: v.number(),
    costKes: v.optional(v.number()),
    requestId: v.optional(v.id("consentRequests")),
    /** Only a failed "request" SMS moves its request to a retry or a paper slip. */
    kind: v.optional(
      v.union(
        v.literal("request"),
        v.literal("reminder"),
        v.literal("reply"),
        v.literal("inbound"),
        v.literal("receipt"),
      ),
    ),
    at: v.number(),
  })
    .index("by_provider_id", ["providerMessageId"])
    .index("by_school", ["schoolId"])
    // Unmatched inbound messages (no school) by age, for the retention cron.
    .index("by_school_at", ["schoolId", "at"])
    // Global, for the retention cron.
    .index("by_at", ["at"]),

  // ------------------------------------------------------ Policy studio (M5)

  /** One per school and kind, pointing at its current and published versions. */
  documents: defineTable({
    schoolId: v.id("schools"),
    kind: documentKind,
    latestVersionId: v.optional(v.id("documentVersions")),
    /** The newest approved (or published) version: what readiness counts. */
    approvedVersionId: v.optional(v.id("documentVersions")),
    publishedVersionId: v.optional(v.id("documentVersions")),
  }).index("by_school_kind", ["schoolId", "kind"]),

  /** Every draft, edit and approval is kept. AI drafts are never published without approval. */
  documentVersions: defineTable({
    schoolId: v.id("schools"),
    documentId: v.id("documents"),
    version: v.number(),
    /** Markdown, contact details already filled in. */
    body: v.string(),
    source: v.union(v.literal("ai"), v.literal("template"), v.literal("human")),
    status: v.union(
      v.literal("draft"),
      v.literal("approved"),
      v.literal("published"),
      v.literal("superseded"),
    ),
    createdBy: v.id("memberships"),
    approvedBy: v.optional(v.id("memberships")),
    approvedAt: v.optional(v.number()),
    publishedAt: v.optional(v.number()),
    /** SHA-256 of the canonical input snapshot (what the AI or template saw). */
    inputSnapshotHash: v.optional(v.string()),
    promptVersion: v.optional(v.string()),
    model: v.optional(v.string()),
  }).index("by_document_version", ["documentId", "version"]),

  // ---------------------------------------------- Breaches and requests (M6)

  /**
   * A personal data breach (docs/ARCHITECTURE.md §6.4). The 72-hour clock
   * runs from `discoveredAt` (DPA s. 43(1)(a)); the ODPC report and the notice
   * to affected people are drafted from these fields (convex/lib/breach.ts).
   */
  breaches: defineTable({
    schoolId: v.id("schools"),
    title: v.string(),
    kind: breachKind,
    description: v.string(),
    discoveredAt: v.number(),
    occurredAt: v.optional(v.number()),
    dataTypes: v.array(v.string()),
    subjects: v.array(dataSubject),
    affectedCount: v.number(),
    realRiskOfHarm: v.boolean(),
    containment: v.string(),
    potentialHarm: v.optional(v.string()),
    /** What the school is doing so it cannot happen again (reg. 38(1)). */
    remedy: v.optional(v.string()),
    /** Who may have the information, where known (s. 43). */
    recipient: v.optional(v.string()),
    status: v.union(v.literal("open"), v.literal("closed")),
    notifiedOdpcAt: v.optional(v.number()),
    odpcReference: v.optional(v.string()),
    /** Required when the ODPC was told after 72 hours (s. 43(2)). */
    lateReasons: v.optional(v.string()),
    subjectsNotifiedAt: v.optional(v.number()),
    closedAt: v.optional(v.number()),
    loggedBy: v.id("memberships"),
  }).index("by_school_discovered", ["schoolId", "discoveredAt"]),

  /** A parent's (or other person's) data rights request (§6.5, §9). */
  requests: defineTable({
    schoolId: v.id("schools"),
    type: requestType,
    subject: dataSubject,
    requesterName: v.string(),
    /** How to reply: a phone number or email the person gave. */
    contact: v.string(),
    details: v.string(),
    channel: requestChannel,
    receivedAt: v.number(),
    dueAt: v.number(),
    status: requestStatus,
    outcome: v.optional(v.string()),
    closedAt: v.optional(v.number()),
    loggedBy: v.id("memberships"),
  }).index("by_school_received", ["schoolId", "receivedAt"]),

  // --------------------------------------------------------- Billing (M8)

  /** The school's paid plan. Active while `termEnd` is in the future. */
  subscriptions: defineTable({
    schoolId: v.id("schools"),
    plan: selfServePlan,
    billing,
    termStart: v.number(),
    termEnd: v.number(),
    /** Paid with a simulated payment (development only). */
    simulated: v.optional(v.boolean()),
  }).index("by_school", ["schoolId"]),

  /**
   * M-Pesa STK Push payments (ADR-8). Activated only after STK Push Query
   * confirms; idempotent on `checkoutRequestId`.
   */
  payments: defineTable({
    schoolId: v.id("schools"),
    plan: selfServePlan,
    billing,
    amountKes: v.number(),
    phoneE164: v.string(),
    checkoutRequestId: v.optional(v.string()),
    status: v.union(
      v.literal("requested"),
      v.literal("paid"),
      v.literal("failed"),
      // Linda could not confirm the outcome: never shown as failed, kept checking.
      v.literal("unconfirmed"),
    ),
    simulated: v.boolean(),
    /** What the (unsigned) callback reported; acted on only after the query. */
    callbackReceipt: v.optional(v.string()),
    mpesaReceipt: v.optional(v.string()),
    resultDesc: v.optional(v.string()),
    requestedBy: v.id("memberships"),
    at: v.number(),
    settledAt: v.optional(v.number()),
  })
    .index("by_school_at", ["schoolId", "at"])
    .index("by_checkout", ["checkoutRequestId"])
    // Global: prompts per phone per day.
    .index("by_phone_at", ["phoneE164", "at"])
    .index("by_status_at", ["status", "at"]),

  /**
   * Marketing-site enquiries and Health Check reports. Global, not
   * school-scoped: these people are not customers yet. Deleted after 12 months
   * by `leads.purgeExpired` unless converted.
   */
  leads: defineTable({
    kind: leadKind,
    name: v.string(),
    school: v.string(),
    /** E.164, Kenyan numbers only. */
    phone: v.string(),
    email: v.optional(v.string()),
    learners: v.optional(learnerBand),
    plan: v.optional(plan),
    message: v.optional(v.string()),
    healthCheck: v.optional(
      v.object({ score: v.number(), answers: v.record(v.string(), answer) }),
    ),
    /** Express, unticked-by-default opt-in to marketing (DPA s. 37). */
    marketingConsent: v.boolean(),
    /** Version of /privacy shown beside the form. */
    privacyNoticeVersion: v.string(),
    /** Set once the lead becomes a paying school; exempts it from the purge. */
    convertedAt: v.optional(v.number()),
  }).index("by_phone", ["phone"]),
});
