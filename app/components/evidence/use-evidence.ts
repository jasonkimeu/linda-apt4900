/**
 * The evidence pack's contents (docs/ARCHITECTURE.md §6.6, FR17), assembled
 * from what the app already shows, so the live app and the demo export the
 * same thing. Requesters' names and contacts are left out: the pack proves
 * how requests were handled, not who made them.
 */
import {
  useConsent,
  useDocuments,
  useIncidents,
  useInventory,
  useReadiness,
  useSchoolState,
  type AuditVerdict,
} from "~/lib/backend";
import { useNow } from "~/lib/clock";
import {
  consentCoverage,
  deadlinesMet,
  incidentStats,
  registrationStatus,
} from "../../../convex/lib/evidence";

export function useEvidence() {
  const state = useSchoolState();
  const readiness = useReadiness();
  const inventory = useInventory();
  const documents = useDocuments();
  const consent = useConsent();
  const incidents = useIncidents();
  const now = useNow();
  if (
    state.status !== "ready" ||
    !readiness ||
    !inventory ||
    !documents ||
    !consent ||
    !incidents
  )
    return undefined;
  const { school } = state.info;
  const stats = incidentStats(incidents.breaches, incidents.requests, now);
  return {
    school,
    registration: registrationStatus(school.odpcExpiresAt, now),
    readiness,
    inventory,
    documents: documents.documents,
    coverage: consentCoverage(consent.purposes, consent.learners),
    learners: consent.learners.length,
    incidents,
    stats,
    deadlinesMet: deadlinesMet(stats),
    now,
  };
}

export type Evidence = NonNullable<ReturnType<typeof useEvidence>>;

/**
 * The machine-readable pack. Requesters' names and contacts are left out;
 * breach titles and reasons are included as the school wrote them.
 */
export function evidenceJson(
  e: Evidence,
  audit: (AuditVerdict & { at: number }) | null,
) {
  const iso = (at?: number) =>
    at === undefined ? null : new Date(at).toISOString();
  return JSON.stringify(
    {
      format: "linda-evidence-v1",
      generatedAt: iso(e.now),
      school: {
        name: e.school.name,
        county: e.school.county ?? null,
        legalEstablishment: e.school.legalEstablishment ?? null,
        learners: e.school.learnerCount ?? null,
        staff: e.school.staffCount ?? null,
      },
      registration: {
        status: e.registration.state,
        certificate: e.school.odpcCertificate ?? null,
        expiresAt: iso(e.school.odpcExpiresAt),
      },
      readiness: {
        score: e.readiness.score,
        ready: e.readiness.ready,
        items: e.readiness.items.map((i) => ({ step: i.title, done: i.done })),
      },
      processingActivities: e.inventory.activities.map((a) => ({
        name: a.name,
        purpose: a.purpose,
        dataSubjects: a.dataSubjects,
        dataCategories: a.dataCategories,
        sensitive: a.sensitive,
        lawfulBasis: a.lawfulBasis,
        retention: a.retention,
        storage: a.storage,
      })),
      suppliers: e.inventory.suppliers.map((s) => ({
        name: s.name,
        service: s.service,
        country: s.country,
        learnerScope: s.learnerScope,
        writtenAgreement: s.hasDpa,
      })),
      securityMeasures: e.inventory.measures.map((m) => ({
        risk: m.risk,
        safeguard: m.safeguard,
      })),
      documents: e.documents.map((d) => ({
        document: d.title,
        published: d.published
          ? { version: d.published.version, at: iso(d.published.publishedAt) }
          : null,
        latest: d.latest
          ? { version: d.latest.version, status: d.latest.status }
          : null,
      })),
      consentCoverage: e.coverage,
      incidents: {
        summary: e.stats,
        breaches: e.incidents.breaches.map((b) => ({
          title: b.title,
          kind: b.kind,
          discoveredAt: iso(b.discoveredAt),
          realRiskOfHarm: b.realRiskOfHarm,
          affected: b.affectedCount,
          reportedToOdpcAt: iso(b.notifiedOdpcAt),
          odpcReference: b.odpcReference ?? null,
          reasonsForDelay: b.lateReasons ?? null,
          peopleToldAt: iso(b.subjectsNotifiedAt),
          status: b.status,
          closedAt: iso(b.closedAt),
        })),
        requests: e.incidents.requests.map((r) => ({
          type: r.type,
          receivedAt: iso(r.receivedAt),
          dueAt: iso(r.dueAt),
          status: r.status,
          closedAt: iso(r.closedAt),
        })),
      },
      auditTrail: audit && {
        intact: audit.intact,
        eventsChecked: audit.checked,
        brokenAt: audit.brokenAt,
        head: audit.head,
        verifiedAt: iso(audit.at),
      },
    },
    null,
    2,
  );
}
