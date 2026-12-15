/**
 * Demo backend: an interactive, in-memory synthetic school for the public demo
 * and for QA without sign-in. It mirrors the Convex functions' shapes and
 * reuses their pure logic (input cleaning, limits, templates, readiness,
 * Registration Pack), so the demo accepts and rejects exactly what the real
 * app does. Nothing is saved: a reload starts over.
 * Fictional school and people only.
 */
import { useSyncExternalStore } from "react";
import type { Id, TableNames } from "../../../convex/_generated/dataModel";
import { fail, normaliseEmail, text } from "../../../convex/lib/auth";
import {
  cleanActivity,
  cleanMeasure,
  cleanNewSchool,
  cleanSupplier,
  MAX_MEMBERS,
  MAX_ROWS,
  cleanRegistration,
  profileChanges,
} from "../../../convex/lib/clean";
import {
  ACTIVITY_TEMPLATES,
  LIMITS,
  MEASURE_TEMPLATES,
  ROLE_RANK,
  SUPPLIER_TEMPLATES,
} from "../../../convex/lib/inventory";
import { readiness, registrationPack } from "../../../convex/lib/readiness";
import {
  consentActions,
  useDemoCampaigns,
  useDemoCampaignStats,
  useDemoConsent,
  useDemoLearner,
  useDemoFailures,
  useDemoPurposes,
} from "./demo-consent";
import {
  documentActions,
  useDemoDocument,
  useDemoDocuments,
  useDemoPrivacyApproved,
} from "./demo-documents";
import { demoVerify } from "./demo-audit";
import { billingActions, useDemoBilling } from "./demo-billing";
import { incidentActions, useDemoIncidents } from "./demo-incidents";
import type {
  Actions,
  Activity,
  Backend,
  Measure,
  Member,
  SchoolInfo,
  Supplier,
} from "./types";

type School = SchoolInfo["school"];

type State = {
  school: School;
  me: SchoolInfo["me"];
  members: Member[];
  activities: Activity[];
  suppliers: Supplier[];
  measures: Measure[];
};

let counter = 0;
const id = <T extends TableNames>(table: T) =>
  `demo_${table}_${++counter}` as Id<T>;
const now = () => Date.now();

function blankSchool(
  name: string,
  county: string,
  owner: string,
  email: string,
): State {
  const schoolId = id("schools");
  const meId = id("memberships");
  return {
    school: {
      _id: schoolId,
      name,
      county,
      postalAddress: undefined,
      phone: undefined,
      email: undefined,
      legalEstablishment: undefined,
      learnerCount: undefined,
      staffCount: undefined,
      turnoverBand: undefined,
      // The founder is the first data lead, as in schools.create.
      dataLeadId: meId,
      odpcCertificate: undefined,
      odpcExpiresAt: undefined,
      trustPublished: false,
    },
    me: { id: meId, role: "owner", name: owner },
    members: [
      {
        id: meId,
        name: owner,
        email,
        role: "owner",
        status: "active",
      },
    ],
    activities: [],
    suppliers: [],
    measures: [],
  };
}

/** Templates into rows, linked the same way `inventory.addTemplates` links them. */
function withTemplates(
  s: State,
  activityKeys: string[],
  supplierKeys: string[],
  measureKeys: string[],
): State {
  const schoolId = s.school._id;
  const activities = [...s.activities];
  const byKey = new Map(
    activities.filter((a) => a.templateKey).map((a) => [a.templateKey!, a._id]),
  );
  for (const key of activityKeys) {
    const t = ACTIVITY_TEMPLATES.find((x) => x.key === key);
    if (!t || byKey.has(key)) continue;
    const { key: templateKey, ...fields } = t;
    const row: Activity = {
      _id: id("processingActivities"),
      _creationTime: now(),
      schoolId,
      ...fields,
      templateKey,
    };
    activities.push(row);
    byKey.set(key, row._id);
  }
  const suppliers = [...s.suppliers];
  for (const key of supplierKeys) {
    const t = SUPPLIER_TEMPLATES.find((x) => x.key === key);
    if (!t || suppliers.some((x) => x.templateKey === key)) continue;
    suppliers.push({
      _id: id("suppliers"),
      _creationTime: now(),
      schoolId,
      name: t.name,
      service: t.service,
      country: t.country,
      activityIds: t.activityKeys
        .map((k) => byKey.get(k))
        .filter((x): x is Id<"processingActivities"> => !!x),
      learnerScope: t.learnerScope,
      hasDpa: false,
      templateKey: key,
    });
  }
  const measures = [...s.measures];
  for (const key of measureKeys) {
    const t = MEASURE_TEMPLATES.find((x) => x.key === key);
    if (!t || measures.some((x) => x.templateKey === key)) continue;
    measures.push({
      _id: id("securityMeasures"),
      _creationTime: now(),
      schoolId,
      risk: t.risk,
      safeguard: t.safeguard,
      templateKey: key,
    });
  }
  return { ...s, activities, suppliers, measures };
}

/** Mwangaza Academy, part-way through setup: a realistic starting point. */
function seed(): State {
  let s = blankSchool(
    "Mwangaza Academy",
    "Nairobi City",
    "Grace Wanjiku",
    "director@mwangaza.example",
  );
  s = withTemplates(
    s,
    [
      "admissions",
      "learner_records",
      "fees",
      "health",
      "photos",
      "parent_communication",
      "staff_hr",
    ],
    ["sms_system", "mpesa", "bulk_sms", "whatsapp", "google"],
    ["unauthorised_access", "lost_device", "photos_without_consent"],
  );
  const signed = new Set(["sms_system", "mpesa", "google"]);
  s.suppliers = s.suppliers.map((x) => ({
    ...x,
    hasDpa: signed.has(x.templateKey ?? ""),
  }));
  s.school = {
    ...s.school,
    postalAddress: "P.O. Box 00000-00100, Nairobi",
    // Registered, renewal due soon: shows the FR19 reminder on Home.
    odpcCertificate: "ODPC/DC/0000/2025",
    // 45 days from today, at the end of that day in East Africa Time.
    odpcExpiresAt: Date.parse(
      `${new Date(Date.now() + 45 * 86_400_000 + 3 * 3_600_000).toISOString().slice(0, 10)}T23:59:59+03:00`,
    ),
    phone: "+254700000000",
    email: "office@mwangaza.example",
    legalEstablishment: "company",
    learnerCount: 412,
    staffCount: 34,
    turnoverBand: "10m_50m",
  };
  s.members = [
    ...s.members,
    {
      id: id("memberships"),
      name: "Peter Otieno",
      email: "bursar@mwangaza.example",
      role: "staff",
      status: "active",
    },
    {
      id: id("memberships"),
      name: "Board observer",
      email: "board@mwangaza.example",
      role: "viewer",
      status: "invited",
    },
  ];
  return s;
}

// ------------------------------------------------------------------ Store

// Seeded on first use, so a live build that bundles this file never runs it.
let current: State | null = null;
const read = () => (current ??= seed());
/** The demo school, for the consent demo store (demo-consent.ts). */
export const demoSchool = () => read().school;
/** The demo school's records, for the document drafts (demo-documents.ts). */
export const demoRecords = () => read();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
function set(next: State) {
  current = next;
  for (const l of listeners) l();
}
const useState_ = () => useSyncExternalStore(subscribe, read, read);

const room = (rows: unknown[], adding = 1) => {
  if (rows.length + adding > MAX_ROWS)
    fail("limit", `A school can record up to ${MAX_ROWS} of these.`);
};
const activeOwners = (s: State) =>
  s.members.filter((m) => m.role === "owner" && m.status === "active");

/** Mutations resolve after a short tick, like a network round trip. */
const tick = () => new Promise<void>((r) => setTimeout(r, 120));

const actions: Actions = {
  async updateProfile(a) {
    await tick();
    const state = read();
    const changes = profileChanges(a, state.school);
    set({ ...state, school: { ...state.school, ...changes } });
  },
  async setRegistration({ certificate, expiresAt }) {
    await tick();
    const state = read();
    const r = cleanRegistration(certificate, expiresAt, Date.now());
    set({
      ...state,
      school: {
        ...state.school,
        odpcCertificate: r.certificate,
        odpcExpiresAt: r.expiresAt,
      },
    });
  },
  async setTrustPublished({ published }) {
    await tick();
    const state = read();
    if (ROLE_RANK[state.me.role] < ROLE_RANK.data_lead)
      fail("forbidden", "Needs the data lead role.");
    set({ ...state, school: { ...state.school, trustPublished: published } });
  },
  async setDataLead({ memberId }) {
    await tick();
    const state = read();
    const m = state.members.find((x) => x.id === memberId);
    if (!m || m.status !== "active") fail("not_found");
    if (ROLE_RANK[m.role] < ROLE_RANK.data_lead)
      fail("invalid", "The data lead needs the data lead or owner role.");
    set({ ...state, school: { ...state.school, dataLeadId: memberId } });
  },
  async addTemplates(a) {
    await tick();
    const state = read();
    // Count only templates not yet added, as the server does.
    const fresh = (rows: { templateKey?: string }[], keys: string[]) =>
      new Set(keys.filter((k) => !rows.some((r) => r.templateKey === k))).size;
    room(state.activities, fresh(state.activities, a.activityKeys));
    room(state.suppliers, fresh(state.suppliers, a.supplierKeys));
    room(state.measures, fresh(state.measures, a.measureKeys));
    set(withTemplates(state, a.activityKeys, a.supplierKeys, a.measureKeys));
  },
  async createActivity(a) {
    await tick();
    const state = read();
    room(state.activities);
    const row: Activity = {
      _id: id("processingActivities"),
      _creationTime: now(),
      schoolId: state.school._id,
      ...cleanActivity(a),
    };
    set({ ...state, activities: [...state.activities, row] });
    return row._id;
  },
  async updateActivity({ id: rowId, ...a }) {
    await tick();
    const state = read();
    const row = cleanActivity(a);
    set({
      ...state,
      activities: state.activities.map((x) =>
        x._id === rowId ? { ...x, ...row } : x,
      ),
    });
  },
  async removeActivity({ id: rowId }) {
    await tick();
    const state = read();
    set({
      ...state,
      activities: state.activities.filter((x) => x._id !== rowId),
      suppliers: state.suppliers.map((s) => ({
        ...s,
        activityIds: s.activityIds.filter((x) => x !== rowId),
      })),
    });
  },
  async createSupplier(a) {
    await tick();
    const state = read();
    room(state.suppliers);
    const row: Supplier = {
      _id: id("suppliers"),
      _creationTime: now(),
      schoolId: state.school._id,
      ...cleanSupplier(a),
    };
    set({ ...state, suppliers: [...state.suppliers, row] });
    return row._id;
  },
  async updateSupplier({ id: rowId, ...a }) {
    await tick();
    const state = read();
    const row = cleanSupplier(a);
    set({
      ...state,
      suppliers: state.suppliers.map((x) =>
        x._id === rowId ? { ...x, ...row } : x,
      ),
    });
  },
  async removeSupplier({ id: rowId }) {
    await tick();
    const state = read();
    set({
      ...state,
      suppliers: state.suppliers.filter((x) => x._id !== rowId),
    });
  },
  async saveMeasure({ id: rowId, ...m }) {
    await tick();
    const state = read();
    const clean = cleanMeasure(m);
    if (rowId) {
      set({
        ...state,
        measures: state.measures.map((x) =>
          x._id === rowId ? { ...x, ...clean } : x,
        ),
      });
      return rowId;
    }
    room(state.measures);
    const row: Measure = {
      _id: id("securityMeasures"),
      _creationTime: now(),
      schoolId: state.school._id,
      ...clean,
    };
    set({ ...state, measures: [...state.measures, row] });
    return row._id;
  },
  async removeMeasure({ id: rowId }) {
    await tick();
    const state = read();
    set({ ...state, measures: state.measures.filter((x) => x._id !== rowId) });
  },
  async invite(a) {
    await tick();
    const state = read();
    const email = normaliseEmail(a.email);
    const name = text(a.name, LIMITS.short, 2);
    if (state.members.some((m) => m.email === email))
      fail(
        "conflict",
        "This person already belongs to the school or has an invitation.",
      );
    if (state.members.length >= MAX_MEMBERS)
      fail("limit", `A school can have up to ${MAX_MEMBERS} people.`);
    const row: Member = {
      id: id("memberships"),
      name,
      email,
      role: a.role,
      status: "invited",
    };
    set({ ...state, members: [...state.members, row] });
    return row.id;
  },
  async updateRole({ memberId, role }) {
    await tick();
    const state = read();
    const target = state.members.find((m) => m.id === memberId);
    if (!target) fail("not_found");
    if (
      target.role === "owner" &&
      role !== "owner" &&
      target.status === "active" &&
      activeOwners(state).length <= 1
    )
      fail("conflict", "A school needs at least one owner.");
    const demoted = ROLE_RANK[role] < ROLE_RANK.data_lead;
    set({
      ...state,
      members: state.members.map((m) =>
        m.id === memberId ? { ...m, role } : m,
      ),
      // As on the server, a data lead demoted below the role stops being data lead.
      school:
        demoted && state.school.dataLeadId === memberId
          ? { ...state.school, dataLeadId: undefined }
          : state.school,
      me: state.me.id === memberId ? { ...state.me, role } : state.me,
    });
  },
  async removeMember({ memberId }) {
    await tick();
    const state = read();
    const target = state.members.find((m) => m.id === memberId);
    if (!target) fail("not_found");
    if (
      target.role === "owner" &&
      target.status === "active" &&
      activeOwners(state).length <= 1
    )
      fail("conflict", "A school needs at least one owner.");
    set({
      ...state,
      members: state.members.filter((m) => m.id !== memberId),
      school:
        state.school.dataLeadId === memberId
          ? { ...state.school, dataLeadId: undefined }
          : state.school,
    });
  },
};

export const demo: Backend = {
  useSchoolState() {
    const s = useState_();
    return {
      status: "ready",
      info: { school: s.school, me: s.me },
      schools: [
        { schoolId: s.school._id, name: s.school.name, role: s.me.role },
      ],
    };
  },
  useSelectSchool: () => () => {},
  useCreateSchool: () => async (a) => {
    await tick();
    const clean = cleanNewSchool(a);
    set(
      blankSchool(
        clean.name,
        clean.county,
        clean.yourName,
        "you@school.example",
      ),
    );
  },
  useInventory() {
    const s = useState_();
    return {
      activities: s.activities,
      suppliers: s.suppliers,
      measures: s.measures,
    };
  },
  useReadiness() {
    const s = useState_();
    const privacyNoticeApproved = useDemoPrivacyApproved();
    return readiness({
      school: s.school,
      activities: s.activities,
      suppliers: s.suppliers,
      measures: s.measures.length,
      privacyNoticeApproved,
    });
  },
  usePack() {
    const s = useState_();
    return registrationPack({
      school: s.school,
      activities: s.activities,
      suppliers: s.suppliers,
      measures: s.measures,
    });
  },
  useMembers: () => useState_().members,
  useActions: () => actions,
  // Arrow wrappers: demo-consent.ts imports this module back (demoSchool).
  useConsent: () => useDemoConsent(),
  usePurposes: () => useDemoPurposes(),
  useCampaigns: () => useDemoCampaigns(),
  useCampaignStats: (id) => useDemoCampaignStats(id),
  useLearner: (id) => useDemoLearner(id),
  useFailures: (campaignId) => useDemoFailures(campaignId),
  useConsentActions: () => consentActions,
  useDocuments: () => useDemoDocuments(),
  useDocument: (kind) => useDemoDocument(kind),
  useDocumentActions: () => documentActions,
  useIncidents: () => useDemoIncidents(),
  useIncidentActions: () => incidentActions,
  useVerifyAudit: () => demoVerify,
  useBilling: () => useDemoBilling(),
  useBillingActions: () => billingActions,
};
