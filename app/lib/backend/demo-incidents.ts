/**
 * Demo breaches and parents' requests: an in-memory log seeded relative to
 * page load, so the 72-hour clock and the request deadlines are always live.
 * It reuses the server's pure logic (cleaning, deadlines, late-report rule).
 * Fictional incidents, people and numbers only.
 */
import { useSyncExternalStore } from "react";
import type { Id, TableNames } from "../../../convex/_generated/dataModel";
import { fail, optionalText } from "../../../convex/lib/auth";
import {
  checkClosable,
  checkOdpcNotice,
  checkSubjectsNotified,
  cleanBreach,
  cleanSubjects,
} from "../../../convex/lib/breach";
import { requestDue } from "../../../convex/lib/deadlines";
import { ROLE_RANK } from "../../../convex/lib/inventory";
import { cleanOutcome, cleanRequest } from "../../../convex/lib/requests";
import { demoRecords } from "./demo";
import type { Breach, DataRequest, IncidentActions, Incidents } from "./types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let n = 0;
const id = <T extends TableNames>(table: T) => `demo_${table}_i${++n}` as Id<T>;

type State = { breaches: Breach[]; requests: DataRequest[] };

function seed(): State {
  const { school, me } = demoRecords();
  const t = Date.now();
  const base = { schoolId: school._id, loggedBy: me.id };
  const request = (
    r: Omit<DataRequest, "_id" | "_creationTime" | "dueAt" | keyof typeof base>,
  ): DataRequest => ({
    _id: id("requests"),
    _creationTime: r.receivedAt,
    ...base,
    ...r,
    dueAt: requestDue(r.type, r.receivedAt),
  });
  return {
    breaches: [
      {
        _id: id("breaches"),
        _creationTime: t - 30 * HOUR,
        ...base,
        title: "Grade 4 class list sent to the wrong WhatsApp group",
        kind: "wrong_recipient",
        description:
          "A teacher shared the Grade 4 list with parents' phone numbers in a community group instead of the class parents' group.",
        discoveredAt: t - 30 * HOUR,
        occurredAt: t - 31 * HOUR,
        dataTypes: ["Learners' names", "Parents' phone numbers", "Class"],
        subjects: ["learners", "parents_guardians"],
        affectedCount: 38,
        realRiskOfHarm: true,
        containment:
          "The message was deleted for everyone within an hour and the group admin removed it.",
        remedy:
          "Class lists are now shared only through the school's approved parents' groups, and staff were briefed on it.",
        recipient: "Members of a community WhatsApp group (about 200 people)",
        status: "open",
      },
      {
        _id: id("breaches"),
        _creationTime: t - 41 * DAY,
        ...base,
        title: "Visitors' book left on the gate desk overnight",
        kind: "paper_records",
        description:
          "The visitors' book was left at the gate overnight; nothing suggests anyone read or copied it.",
        discoveredAt: t - 41 * DAY,
        dataTypes: ["Visitors' names", "ID numbers", "Phone numbers"],
        subjects: ["visitors"],
        affectedCount: 25,
        realRiskOfHarm: false,
        containment:
          "The book is now locked in the office at the end of each day.",
        status: "closed",
        closedAt: t - 40 * DAY,
      },
    ],
    requests: [
      request({
        type: "access",
        subject: "parents_guardians",
        channel: "in_person",
        requesterName: "Mary W.",
        contact: "0700 000 001",
        details:
          "Asked for a copy of the information the school holds about her son.",
        receivedAt: t - 3 * DAY,
        status: "open",
      }),
      request({
        type: "rectification",
        subject: "parents_guardians",
        channel: "sms",
        requesterName: "Peter O.",
        contact: "0700 000 002",
        details: "His phone number on the class list is out of date.",
        receivedAt: t - 11 * DAY,
        status: "open",
      }),
      {
        ...request({
          type: "erasure",
          subject: "learners",
          channel: "email",
          requesterName: "Ruth K.",
          contact: "ruth.k@example.com",
          details:
            "Asked that her daughter's photo be removed from the school website.",
          receivedAt: t - 30 * DAY,
          status: "completed",
        }),
        outcome:
          "Photo removed from the website and the gallery on the same day.",
        closedAt: t - 29 * DAY,
      },
    ],
  };
}

let current: State | null = null;
const read = () => (current ??= seed());
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
let version = 0;
function set(next: State) {
  current = next;
  version++;
  for (const l of listeners) l();
}
const tick = () => new Promise<void>((r) => setTimeout(r, 300));

const findBreach = (bid: Id<"breaches">) => {
  const b = read().breaches.find((x) => x._id === bid);
  if (!b) fail("not_found");
  return b;
};
const patchBreach = (bid: Id<"breaches">, p: Partial<Breach>) => {
  const s = read();
  set({
    ...s,
    breaches: s.breaches.map((x) => (x._id === bid ? { ...x, ...p } : x)),
  });
};

/** Breaches and requests, for the demo audit trail (demo-audit.ts). */
export const demoIncidentHistory = () => read();

export const incidentActions: IncidentActions = {
  async logBreach({ kind, subjects, ...f }) {
    await tick();
    const { school, me } = demoRecords();
    const at = Date.now();
    const row: Breach = {
      _id: id("breaches"),
      _creationTime: at,
      schoolId: school._id,
      loggedBy: me.id,
      kind,
      subjects: cleanSubjects(subjects),
      ...cleanBreach(f, at),
      status: "open",
    };
    const s = read();
    set({ ...s, breaches: [row, ...s.breaches] });
    return row._id;
  },
  async recordOdpcNotice({ id: bid, at, reference, lateReasons }) {
    await tick();
    const r = checkOdpcNotice(findBreach(bid), at, lateReasons, Date.now());
    const ref = optionalText(reference, 80);
    patchBreach(bid, {
      notifiedOdpcAt: r.notifiedOdpcAt,
      odpcReference: ref,
      lateReasons: r.lateReasons,
    });
  },
  async recordSubjectsNotified({ id: bid, at }) {
    await tick();
    patchBreach(bid, {
      subjectsNotifiedAt: checkSubjectsNotified(
        findBreach(bid),
        at,
        Date.now(),
      ),
    });
  },
  async closeBreach({ id: bid }) {
    await tick();
    if (checkClosable(findBreach(bid)))
      patchBreach(bid, { status: "closed", closedAt: Date.now() });
  },
  async logRequest({ type, subject, channel, ...f }) {
    await tick();
    const { school, me } = demoRecords();
    const at = Date.now();
    const clean = cleanRequest(f, at);
    const row: DataRequest = {
      _id: id("requests"),
      _creationTime: at,
      schoolId: school._id,
      loggedBy: me.id,
      type,
      subject,
      channel,
      ...clean,
      dueAt: requestDue(type, clean.receivedAt),
      status: "open",
    };
    const s = read();
    set({ ...s, requests: [row, ...s.requests] });
    return row._id;
  },
  async closeRequest({ id: rid, status, outcome }) {
    await tick();
    const s = read();
    const r = s.requests.find((x) => x._id === rid);
    if (!r) fail("not_found");
    if (r.status !== "open") fail("conflict", "This request is closed.");
    const clean = cleanOutcome(outcome);
    set({
      ...s,
      requests: s.requests.map((x) =>
        x._id === rid
          ? { ...x, status, outcome: clean, closedAt: Date.now() }
          : x,
      ),
    });
  },
};

export function useDemoIncidents(): Incidents {
  useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
  const s = read();
  const { school, members, me } = demoRecords();
  // As on the server: viewers see the log, not how to reach people.
  const canContact = ROLE_RANK[me.role] >= ROLE_RANK.staff;
  return {
    enabled: true,
    contacts: {
      name: school.name,
      phone: school.phone,
      email: school.email,
      dataLead: members.find((m) => m.id === school.dataLeadId)?.name,
    },
    breaches: [...s.breaches].sort((a, b) => b.discoveredAt - a.discoveredAt),
    requests: [...s.requests]
      .sort((a, b) => b.receivedAt - a.receivedAt)
      .map((r) => (canContact ? r : { ...r, contact: "" })),
  };
}
