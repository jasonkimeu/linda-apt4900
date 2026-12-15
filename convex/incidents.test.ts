// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts"]);

const key = btoa(
  String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i)),
);
const owner = {
  subject: "u-owner",
  tokenIdentifier: "clerk|u-owner",
  email: "owner@school.example",
  emailVerified: true,
  two_factor_enabled: true,
};
const other = {
  ...owner,
  subject: "u-other",
  tokenIdentifier: "clerk|u-other",
  email: "owner@other.example",
};
const HOUR = 3_600_000;
const NOW = Date.parse("2026-11-30T07:00:00Z"); // Monday, 10:00 EAT

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  vi.unstubAllEnvs();
  vi.stubEnv("AUDIT_KEY", key);
  vi.stubEnv("AUDIT_KEY_ID", "test-k1");
  vi.stubEnv("CONSENT_HUB", "1");
});
afterEach(() => vi.useRealTimers());

// Synthetic incident and requester.
const breach = {
  title: "Class list emailed to the wrong parent",
  kind: "wrong_recipient" as const,
  description: "The Grade 4 class list with phone numbers went to one parent.",
  discoveredAt: NOW - 2 * HOUR,
  dataTypes: ["Learner names", "Parent phone numbers"],
  subjects: ["learners" as const, "parents_guardians" as const],
  affectedCount: 32,
  realRiskOfHarm: true,
  containment: "Asked the parent to delete it; they confirmed.",
};

async function setup() {
  const t = convexTest(schema, modules);
  const asOwner = t.withIdentity(owner);
  const schoolId = await asOwner.mutation(api.schools.create, {
    name: "Mwangaza Academy",
    county: "Nairobi City",
    yourName: "Grace W.",
  });
  return { t, asOwner, schoolId };
}

describe("breaches", () => {
  it("logs, reports to the ODPC, notifies parents and closes", async () => {
    const { asOwner, schoolId } = await setup();
    const id = await asOwner.mutation(api.incidents.logBreach, {
      schoolId,
      ...breach,
    });
    // Real risk of harm: cannot close before the ODPC is told.
    await expect(
      asOwner.mutation(api.incidents.closeBreach, { schoolId, id }),
    ).rejects.toThrow(/ODPC notification first/);
    await asOwner.mutation(api.incidents.recordOdpcNotice, {
      schoolId,
      id,
      at: NOW,
      reference: "ODPC/BR/0001",
    });
    await asOwner.mutation(api.incidents.recordSubjectsNotified, {
      schoolId,
      id,
      at: NOW,
    });
    await asOwner.mutation(api.incidents.closeBreach, { schoolId, id });
    const { breaches, contacts } = await asOwner.query(api.incidents.list, {
      schoolId,
    });
    expect(breaches[0]).toMatchObject({
      status: "closed",
      notifiedOdpcAt: NOW,
      odpcReference: "ODPC/BR/0001",
      subjectsNotifiedAt: NOW,
    });
    expect(contacts.name).toBe("Mwangaza Academy");
  });

  it("requires reasons for a report after 72 hours (s. 43(2))", async () => {
    const { asOwner, schoolId } = await setup();
    const id = await asOwner.mutation(api.incidents.logBreach, {
      schoolId,
      ...breach,
      discoveredAt: NOW - 80 * HOUR,
    });
    await expect(
      asOwner.mutation(api.incidents.recordOdpcNotice, {
        schoolId,
        id,
        at: NOW,
      }),
    ).rejects.toThrow(/reasons for the delay/);
    await asOwner.mutation(api.incidents.recordOdpcNotice, {
      schoolId,
      id,
      at: NOW,
      lateReasons: "The parent told us four days later.",
    });
  });

  it("rejects impossible times", async () => {
    const { asOwner, schoolId } = await setup();
    await expect(
      asOwner.mutation(api.incidents.logBreach, {
        schoolId,
        ...breach,
        discoveredAt: NOW + 2 * HOUR,
      }),
    ).rejects.toThrow(/future/);
    await expect(
      asOwner.mutation(api.incidents.logBreach, {
        schoolId,
        ...breach,
        occurredAt: NOW - HOUR,
      }),
    ).rejects.toThrow(/after you found out/);
  });

  it("stays off deployments without Kenyan hosting, and inside one school", async () => {
    const { t, asOwner, schoolId } = await setup();
    const id = await asOwner.mutation(api.incidents.logBreach, {
      schoolId,
      ...breach,
    });
    await expect(
      t.withIdentity(other).query(api.incidents.list, { schoolId }),
    ).rejects.toThrow();
    vi.stubEnv("CONSENT_HUB", "");
    await expect(
      asOwner.mutation(api.incidents.logBreach, { schoolId, ...breach }),
    ).rejects.toThrow(/Kenyan hosting/);
    await expect(
      asOwner.mutation(api.incidents.closeBreach, { schoolId, id }),
    ).rejects.toThrow(/Kenyan hosting/);
  });
});

describe("requests", () => {
  it("sets the legal deadline and closes with an outcome", async () => {
    const { asOwner, schoolId } = await setup();
    const id = await asOwner.mutation(api.incidents.logRequest, {
      schoolId,
      type: "access",
      subject: "parents_guardians",
      channel: "in_person",
      requesterName: "Mary W.",
      contact: "0712 345 678",
      details: "Wants a copy of her child's records.",
      receivedAt: NOW,
    });
    let { requests } = await asOwner.query(api.incidents.list, { schoolId });
    // Received Monday 30 Nov: 7 days, receipt excluded → end of Monday 7 Dec EAT.
    expect(requests[0]!.dueAt).toBe(Date.parse("2026-12-07T20:59:59.999Z"));
    await expect(
      asOwner.mutation(api.incidents.closeRequest, {
        schoolId,
        id,
        status: "completed",
        outcome: "",
      }),
    ).rejects.toThrow();
    await asOwner.mutation(api.incidents.closeRequest, {
      schoolId,
      id,
      status: "completed",
      outcome: "Gave her a printed copy at the office.",
    });
    ({ requests } = await asOwner.query(api.incidents.list, { schoolId }));
    expect(requests[0]).toMatchObject({ status: "completed" });
    expect(requests[0]!.closedAt).toBeGreaterThanOrEqual(NOW);
  });

  it("needs a way to reply", async () => {
    const { asOwner, schoolId } = await setup();
    await expect(
      asOwner.mutation(api.incidents.logRequest, {
        schoolId,
        type: "erasure",
        subject: "parents_guardians",
        channel: "phone",
        requesterName: "Peter O.",
        contact: "call me",
        details: "",
        receivedAt: NOW,
      }),
    ).rejects.toThrow(/phone number or email/);
  });
});

describe("access", () => {
  const person = (subject: string, email: string) => ({
    ...owner,
    subject,
    tokenIdentifier: `clerk|${subject}`,
    email,
  });
  const staff = person("u-staff", "staff@school.example");
  const viewer = person("u-viewer", "viewer@school.example");

  async function withMembers() {
    const s = await setup();
    for (const [who, role] of [
      [staff, "staff"],
      [viewer, "viewer"],
    ] as const) {
      await s.asOwner.mutation(api.members.invite, {
        schoolId: s.schoolId,
        email: who.email,
        name: "Some One",
        role,
      });
      await s.t.withIdentity(who).mutation(api.members.acceptInvites, {});
    }
    const breachId = await s.asOwner.mutation(api.incidents.logBreach, {
      schoolId: s.schoolId,
      ...breach,
    });
    const requestId = await s.asOwner.mutation(api.incidents.logRequest, {
      schoolId: s.schoolId,
      type: "access",
      subject: "parents_guardians",
      channel: "phone",
      requesterName: "Mary W.",
      contact: "0700 000 001",
      details: "",
      receivedAt: NOW,
    });
    return { ...s, breachId, requestId };
  }

  it("keeps every function inside its school and role", async () => {
    const { t, schoolId, breachId, requestId } = await withMembers();
    const calls = (as: ReturnType<typeof t.withIdentity>) => ({
      odpc: () =>
        as.mutation(api.incidents.recordOdpcNotice, {
          schoolId,
          id: breachId,
          at: NOW,
        }),
      notice: () =>
        as.mutation(api.incidents.recordSubjectsNotified, {
          schoolId,
          id: breachId,
          at: NOW,
        }),
      close: () =>
        as.mutation(api.incidents.closeBreach, { schoolId, id: breachId }),
      closeRequest: () =>
        as.mutation(api.incidents.closeRequest, {
          schoolId,
          id: requestId,
          status: "completed",
          outcome: "Sent a copy.",
        }),
    });
    // Another school's owner, and staff, cannot record or close.
    const asOther = t.withIdentity(other);
    const otherSchool = await asOther.mutation(api.schools.create, {
      name: "Other School",
      county: "Nairobi City",
      yourName: "Someone Else",
    });
    for (const f of Object.values(calls(asOther)))
      await expect(f()).rejects.toThrow();
    await expect(
      asOther.mutation(api.incidents.closeBreach, {
        schoolId: otherSchool,
        id: breachId,
      }),
    ).rejects.toThrow(/not_found/);
    for (const f of Object.values(calls(t.withIdentity(staff))))
      await expect(f()).rejects.toThrow(/forbidden/);
    // Viewers cannot log, and do not see how to reach requesters.
    const asViewer = t.withIdentity(viewer);
    await expect(
      asViewer.mutation(api.incidents.logBreach, { schoolId, ...breach }),
    ).rejects.toThrow(/forbidden/);
    await expect(
      asViewer.mutation(api.incidents.logRequest, {
        schoolId,
        type: "access",
        subject: "learners",
        channel: "phone",
        requesterName: "Peter O.",
        contact: "0700 000 002",
        details: "",
        receivedAt: NOW,
      }),
    ).rejects.toThrow(/forbidden/);
    const seen = await asViewer.query(api.incidents.list, { schoolId });
    expect(seen.requests[0]!.contact).toBe("");
    const staffSees = await t
      .withIdentity(staff)
      .query(api.incidents.list, { schoolId });
    expect(staffSees.requests[0]!.contact).toBe("0700 000 001");
  });

  it("records the ODPC report and the notice once only", async () => {
    const { asOwner, schoolId, breachId } = await withMembers();
    await asOwner.mutation(api.incidents.recordOdpcNotice, {
      schoolId,
      id: breachId,
      at: NOW,
    });
    await expect(
      asOwner.mutation(api.incidents.recordOdpcNotice, {
        schoolId,
        id: breachId,
        at: NOW - HOUR,
      }),
    ).rejects.toThrow(/already recorded/);
    await asOwner.mutation(api.incidents.recordSubjectsNotified, {
      schoolId,
      id: breachId,
      at: NOW,
    });
    await expect(
      asOwner.mutation(api.incidents.recordSubjectsNotified, {
        schoolId,
        id: breachId,
        at: NOW,
      }),
    ).rejects.toThrow(/already recorded/);
    await expect(
      asOwner.mutation(api.incidents.logBreach, {
        schoolId,
        ...breach,
        subjects: [],
      }),
    ).rejects.toThrow(/whose data/);
  });

  it("puts every write behind the residency gate", async () => {
    const { asOwner, schoolId, breachId, requestId } = await withMembers();
    vi.stubEnv("CONSENT_HUB", "");
    for (const f of [
      () => asOwner.mutation(api.incidents.logBreach, { schoolId, ...breach }),
      () =>
        asOwner.mutation(api.incidents.recordOdpcNotice, {
          schoolId,
          id: breachId,
          at: NOW,
        }),
      () =>
        asOwner.mutation(api.incidents.recordSubjectsNotified, {
          schoolId,
          id: breachId,
          at: NOW,
        }),
      () =>
        asOwner.mutation(api.incidents.closeBreach, { schoolId, id: breachId }),
      () =>
        asOwner.mutation(api.incidents.logRequest, {
          schoolId,
          type: "erasure",
          subject: "learners",
          channel: "email",
          requesterName: "Ruth K.",
          contact: "ruth@example.com",
          details: "",
          receivedAt: NOW,
        }),
      () =>
        asOwner.mutation(api.incidents.closeRequest, {
          schoolId,
          id: requestId,
          status: "refused",
          outcome: "Not a parent of the learner.",
        }),
    ])
      await expect(f()).rejects.toThrow(/Kenyan hosting/);
  });
});
