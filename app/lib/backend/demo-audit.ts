/**
 * Demo audit trail. The demo keeps no server-side chain, so this rebuilds the
 * demo school's history (records, consent answers, documents, incidents) into
 * a keyed chain with a key made in the browser, then verifies it with the
 * same code the server uses (convex/lib/audit.ts). "Tamper" backdates one
 * event by a minute, to show that verification finds the exact event.
 */
import {
  auditMac,
  GENESIS,
  payloadMac,
  schoolKey,
  START,
  verifyPage,
  type ChainEvent,
} from "../../../convex/lib/audit";
import { demoConsentHistory } from "./demo-consent";
import { demoRecords } from "./demo";
import { demoDocumentHistory } from "./demo-documents";
import { demoIncidentHistory } from "./demo-incidents";
import type { AuditVerdict } from "./types";

type Entry = {
  at: number;
  action: string;
  entityType: string;
  entityId: string;
  payload?: unknown;
};

function history(): Entry[] {
  const { school, activities, suppliers, measures } = demoRecords();
  const consent = demoConsentHistory();
  const docs = demoDocumentHistory();
  const incidents = demoIncidentHistory();
  const start =
    Math.min(
      ...consent.campaigns.map((c) => c.at),
      ...incidents.breaches.map((b) => b._creationTime),
      ...incidents.requests.map((r) => r._creationTime),
      Date.now(),
    ) - 86_400_000;
  const records = [
    ...activities.map((a) => ["activity.created", a._id] as const),
    ...suppliers.map((s) => ["supplier.created", s._id] as const),
    ...measures.map((m) => ["measure.saved", m._id] as const),
  ];
  return [
    {
      at: start,
      action: "school.created",
      entityType: "school",
      entityId: school._id,
    },
    ...records.map(([action, id], i) => ({
      at: start + (i + 1) * 60_000,
      action,
      entityType: action.split(".")[0]!,
      entityId: id,
    })),
    ...consent.campaigns.map((c) => ({
      at: c.at,
      action: "campaign.launched",
      entityType: "campaign",
      entityId: c.id,
    })),
    ...consent.records.map((r) => ({
      at: r.at,
      action: "consent.recorded",
      entityType: "consent",
      entityId: r.id,
      payload: { decision: r.decision, channel: r.channel },
    })),
    ...docs.flatMap((d) => [
      {
        at: d.createdAt,
        action: "document.drafted",
        entityType: "document",
        entityId: d.id,
      },
      ...(d.approvedAt
        ? [
            {
              at: d.approvedAt,
              action: "document.approved",
              entityType: "document",
              entityId: d.id,
            },
          ]
        : []),
      ...(d.publishedAt
        ? [
            {
              at: d.publishedAt,
              action: "document.published",
              entityType: "document",
              entityId: d.id,
            },
          ]
        : []),
    ]),
    ...incidents.breaches.flatMap((b) => [
      {
        at: b._creationTime,
        action: "breach.logged",
        entityType: "breach",
        entityId: b._id,
      },
      ...(b.notifiedOdpcAt !== undefined
        ? [
            {
              at: b.notifiedOdpcAt,
              action: "breach.odpc_notified",
              entityType: "breach",
              entityId: b._id,
            },
          ]
        : []),
      ...(b.closedAt !== undefined
        ? [
            {
              at: b.closedAt,
              action: "breach.closed",
              entityType: "breach",
              entityId: b._id,
            },
          ]
        : []),
    ]),
    ...incidents.requests.map((r) => ({
      at: r._creationTime,
      action: "request.logged",
      entityType: "request",
      entityId: r._id,
    })),
  ].sort((a, b) => a.at - b.at);
}

let master: string | null = null;
const newMaster = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));

export async function demoVerify(tamper = false): Promise<AuditVerdict> {
  const { school, me } = demoRecords();
  master ??= newMaster();
  const key = await schoolKey(master, school._id);
  const events: ChainEvent[] = [];
  let prevMac = GENESIS;
  for (const [i, e] of history().entries()) {
    const fields = {
      keyId: "demo",
      prevMac,
      seq: i + 1,
      at: e.at,
      actor: me.id,
      action: e.action,
      entityType: e.entityType,
      entityId: e.entityId,
      payloadHash: await payloadMac(key, e.payload ?? null),
    };
    const mac = await auditMac(key, fields);
    events.push({ ...fields, mac });
    prevMac = mac;
  }
  const last = events.at(-1);
  const head = last ? { seq: last.seq, mac: last.mac } : null;
  // Tampering needs an event with neighbours; the seeded demo always has many.
  const k = Math.floor(events.length / 2);
  const checkedEvents =
    tamper && events.length > 2
      ? events.map((e, i) => (i === k ? { ...e, at: e.at - 60_000 } : e))
      : events;
  const r = await verifyPage(async () => key, checkedEvents, START);
  const tampered =
    tamper && events.length > 2
      ? { seq: k + 1, action: events[k]!.action }
      : undefined;
  if ("brokenAt" in r)
    return {
      intact: false,
      brokenAt: r.brokenAt,
      checked: r.brokenAt - 1,
      head,
      tampered,
    };
  return {
    intact: true,
    brokenAt: null,
    checked: events.length,
    head,
    tampered,
  };
}
