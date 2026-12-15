// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts"]);

const key = (seed: number) =>
  btoa(
    String.fromCharCode(
      ...Array.from({ length: 32 }, (_, i) => (seed + i) % 256),
    ),
  );
const mfa = { two_factor_enabled: true };
const owner = {
  subject: "u-owner",
  tokenIdentifier: "clerk|u-owner",
  email: "owner@school.example",
  emailVerified: true,
  ...mfa,
};
const lead = {
  subject: "u-lead",
  tokenIdentifier: "clerk|u-lead",
  email: "lead@school.example",
  emailVerified: true,
  ...mfa,
};
const staff = {
  subject: "u-staff",
  tokenIdentifier: "clerk|u-staff",
  email: "staff@school.example",
  emailVerified: true,
  ...mfa,
};
const stranger = {
  subject: "u-x",
  tokenIdentifier: "clerk|u-x",
  email: "x@other.example",
  emailVerified: true,
  ...mfa,
};

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("AUDIT_KEY", key(1));
  vi.stubEnv("AUDIT_KEY_ID", "test-k1");
});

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

/** Invites and signs in a person with the given role. */
async function join(
  s: Awaited<ReturnType<typeof setup>>,
  who: typeof lead,
  role: "data_lead" | "staff" | "viewer" | "owner",
) {
  await s.asOwner.mutation(api.members.invite, {
    schoolId: s.schoolId,
    email: who.email,
    name: "Some One",
    role,
  });
  const as = s.t.withIdentity(who);
  expect(await as.mutation(api.members.acceptInvites, {})).toBe(1);
  return as;
}

describe("identity and MFA", () => {
  it("rejects anonymous callers and strangers", async () => {
    const { t, schoolId } = await setup();
    await expect(t.query(api.schools.get, { schoolId })).rejects.toThrow(
      /unauthenticated/,
    );
    await expect(
      t.withIdentity(stranger).query(api.inventory.all, { schoolId }),
    ).rejects.toThrow(/forbidden/);
  });

  it("requires a second factor by default", async () => {
    const { t, schoolId } = await setup();
    const noMfa = t.withIdentity({ ...owner, two_factor_enabled: false });
    await expect(noMfa.query(api.schools.get, { schoolId })).rejects.toThrow(
      /mfa_required/,
    );
    await expect(noMfa.query(api.schools.mine, {})).rejects.toThrow(
      /mfa_required/,
    );
    vi.stubEnv("REQUIRE_MFA", "0");
    expect((await noMfa.query(api.schools.get, { schoolId })).me.role).toBe(
      "owner",
    );
  });

  it("returns the profile without internal fields", async () => {
    const { asOwner, schoolId } = await setup();
    const { school } = await asOwner.query(api.schools.get, { schoolId });
    expect(school).not.toHaveProperty("createdBy");
    expect(await asOwner.query(api.schools.mine, {})).toEqual([
      { schoolId, name: "Mwangaza Academy", role: "owner" },
    ]);
  });

  it("limits how many schools one person can own", async () => {
    const { asOwner } = await setup();
    for (let i = 0; i < 4; i++)
      await asOwner.mutation(api.schools.create, {
        name: `School ${i}`,
        county: "Kiambu",
        yourName: "Grace W.",
      });
    await expect(
      asOwner.mutation(api.schools.create, {
        name: "One too many",
        county: "Kiambu",
        yourName: "Grace W.",
      }),
    ).rejects.toThrow(/up to 5/);
  });
});

describe("tenancy isolation", () => {
  it("never lets one school change another school's rows", async () => {
    const { t, asOwner, schoolId } = await setup();
    await asOwner.mutation(api.inventory.addTemplates, {
      schoolId,
      activityKeys: ["photos"],
      supplierKeys: [],
      measureKeys: [],
    });
    const { activities } = await asOwner.query(api.inventory.all, { schoolId });
    const [me] = await asOwner.query(api.members.list, { schoolId });
    const asStranger = t.withIdentity(stranger);
    const other = await asStranger.mutation(api.schools.create, {
      name: "Other School",
      county: "Kiambu",
      yourName: "X Y",
    });
    const foreign = activities[0]!._id;
    await expect(
      asStranger.mutation(api.inventory.removeActivity, {
        schoolId: other,
        id: foreign,
      }),
    ).rejects.toThrow(/not_found/);
    await expect(
      asStranger.mutation(api.inventory.removeActivity, {
        schoolId,
        id: foreign,
      }),
    ).rejects.toThrow(/forbidden/);
    await expect(
      asStranger.mutation(api.inventory.createSupplier, {
        schoolId: other,
        name: "Cloud",
        service: "Storage",
        country: "Kenya",
        activityIds: [foreign],
        learnerScope: "all",
        hasDpa: true,
      }),
    ).rejects.toThrow(/not_found/);
    await expect(
      asStranger.mutation(api.members.updateRole, {
        schoolId: other,
        memberId: me!.id,
        role: "viewer",
      }),
    ).rejects.toThrow(/not_found/);
    await expect(
      asStranger.mutation(api.members.remove, {
        schoolId: other,
        memberId: me!.id,
      }),
    ).rejects.toThrow(/not_found/);
    await expect(
      asStranger.mutation(api.schools.setDataLead, {
        schoolId: other,
        memberId: me!.id,
      }),
    ).rejects.toThrow(/not_found/);
  });
});

describe("roles and memberships", () => {
  it("joins invited staff with the invited role on a verified email only", async () => {
    const s = await setup();
    await s.asOwner.mutation(api.members.invite, {
      schoolId: s.schoolId,
      email: "Lead@School.example",
      name: "Peter K.",
      role: "data_lead",
    });
    expect(
      await s.t
        .withIdentity({ ...lead, emailVerified: false })
        .mutation(api.members.acceptInvites, {}),
    ).toBe(0);
    const asLead = s.t.withIdentity(lead);
    expect(await asLead.mutation(api.members.acceptInvites, {})).toBe(1);
    expect(
      (await asLead.query(api.schools.get, { schoolId: s.schoolId })).me.role,
    ).toBe("data_lead");
  });

  it("enforces role limits: staff and viewers cannot change the inventory; data leads cannot manage people", async () => {
    const s = await setup();
    const asStaff = await join(s, staff, "staff");
    const asLead = await join(s, lead, "data_lead");
    await expect(
      asStaff.mutation(api.inventory.saveMeasure, {
        schoolId: s.schoolId,
        risk: "Risk A",
        safeguard: "S",
      }),
    ).rejects.toThrow(/forbidden/);
    await expect(
      asStaff.mutation(api.inventory.addTemplates, {
        schoolId: s.schoolId,
        activityKeys: ["photos"],
        supplierKeys: [],
        measureKeys: [],
      }),
    ).rejects.toThrow(/forbidden/);
    expect(
      await asLead.mutation(api.inventory.saveMeasure, {
        schoolId: s.schoolId,
        risk: "Lost laptop",
        safeguard: "Encryption",
      }),
    ).toBeTruthy();
    await expect(
      asLead.mutation(api.members.invite, {
        schoolId: s.schoolId,
        email: "a@b.co",
        name: "A B",
        role: "viewer",
      }),
    ).rejects.toThrow(/forbidden/);
  });

  it("shows email addresses to owners only", async () => {
    const s = await setup();
    const asStaff = await join(s, staff, "staff");
    expect(
      (await s.asOwner.query(api.members.list, { schoolId: s.schoolId })).every(
        (m) => m.email,
      ),
    ).toBe(true);
    expect(
      (await asStaff.query(api.members.list, { schoolId: s.schoolId })).every(
        (m) => m.email === undefined,
      ),
    ).toBe(true);
  });

  it("rejects duplicate invitations and discards a redundant one", async () => {
    const s = await setup();
    await join(s, lead, "data_lead");
    await expect(
      s.asOwner.mutation(api.members.invite, {
        schoolId: s.schoolId,
        email: lead.email,
        name: "Peter K.",
        role: "staff",
      }),
    ).rejects.toThrow(/already belongs/);
    // Same person, second email: the invitation is redundant and removed.
    await s.asOwner.mutation(api.members.invite, {
      schoolId: s.schoolId,
      email: "lead.alt@school.example",
      name: "Peter K.",
      role: "staff",
    });
    expect(
      await s.t
        .withIdentity({ ...lead, email: "lead.alt@school.example" })
        .mutation(api.members.acceptInvites, {}),
    ).toBe(0);
    expect(
      await s.asOwner.query(api.members.list, { schoolId: s.schoolId }),
    ).toHaveLength(2);
  });

  it("lets invitations lapse after 14 days and allows inviting again", async () => {
    const s = await setup();
    const id = await s.asOwner.mutation(api.members.invite, {
      schoolId: s.schoolId,
      email: lead.email,
      name: "Peter K.",
      role: "staff",
    });
    await s.t.run(async (ctx) =>
      ctx.db.patch(id, { expiresAt: Date.now() - 1 }),
    );
    expect(
      (await s.asOwner.query(api.members.list, { schoolId: s.schoolId })).find(
        (m) => m.id === id,
      )?.status,
    ).toBe("expired");
    expect(
      await s.t.withIdentity(lead).mutation(api.members.acceptInvites, {}),
    ).toBe(0);
    await s.asOwner.mutation(api.members.invite, {
      schoolId: s.schoolId,
      email: lead.email,
      name: "Peter K.",
      role: "staff",
    });
    expect(
      await s.t.withIdentity(lead).mutation(api.members.acceptInvites, {}),
    ).toBe(1);
  });

  it("keeps at least one active owner, but an invited owner can be demoted", async () => {
    const s = await setup();
    const [me] = await s.asOwner.query(api.members.list, {
      schoolId: s.schoolId,
    });
    await expect(
      s.asOwner.mutation(api.members.updateRole, {
        schoolId: s.schoolId,
        memberId: me!.id,
        role: "viewer",
      }),
    ).rejects.toThrow(/at least one owner/);
    await expect(
      s.asOwner.mutation(api.members.remove, {
        schoolId: s.schoolId,
        memberId: me!.id,
      }),
    ).rejects.toThrow(/at least one owner/);
    const invited = await s.asOwner.mutation(api.members.invite, {
      schoolId: s.schoolId,
      email: lead.email,
      name: "Peter K.",
      role: "owner",
    });
    await s.asOwner.mutation(api.members.updateRole, {
      schoolId: s.schoolId,
      memberId: invited,
      role: "viewer",
    });
  });

  it("makes the founder the first data lead", async () => {
    const s = await setup();
    const { school, me } = await s.asOwner.query(api.schools.get, {
      schoolId: s.schoolId,
    });
    expect(school.dataLeadId).toBe(me.id);
  });

  it("clears the data lead when they are demoted, and rejects a staff data lead", async () => {
    const s = await setup();
    await join(s, lead, "data_lead");
    const members = await s.asOwner.query(api.members.list, {
      schoolId: s.schoolId,
    });
    const leadId = members.find((m) => m.email === lead.email)!.id;
    await s.asOwner.mutation(api.schools.setDataLead, {
      schoolId: s.schoolId,
      memberId: leadId,
    });
    expect(
      (await s.asOwner.query(api.schools.get, { schoolId: s.schoolId })).school
        .dataLeadId,
    ).toBe(leadId);
    await s.asOwner.mutation(api.members.updateRole, {
      schoolId: s.schoolId,
      memberId: leadId,
      role: "staff",
    });
    expect(
      (await s.asOwner.query(api.schools.get, { schoolId: s.schoolId })).school
        .dataLeadId,
    ).toBeUndefined();
    await expect(
      s.asOwner.mutation(api.schools.setDataLead, {
        schoolId: s.schoolId,
        memberId: leadId,
      }),
    ).rejects.toThrow(/data lead or owner role/);
  });
});

describe("inventory, readiness and the registration pack", () => {
  it("adds templates once and links suppliers whichever is added first", async () => {
    const { asOwner, schoolId } = await setup();
    await asOwner.mutation(api.inventory.addTemplates, {
      schoolId,
      activityKeys: [],
      supplierKeys: ["google"],
      measureKeys: [],
    });
    let inv = await asOwner.query(api.inventory.all, { schoolId });
    expect(inv.suppliers[0]!.activityIds).toHaveLength(0);
    const args = {
      schoolId,
      activityKeys: ["learner_records", "fees", "staff_hr", "photos"],
      supplierKeys: ["google", "mpesa"],
      measureKeys: ["lost_device"],
    };
    await asOwner.mutation(api.inventory.addTemplates, args);
    await asOwner.mutation(api.inventory.addTemplates, args); // idempotent
    inv = await asOwner.query(api.inventory.all, { schoolId });
    expect(inv.activities).toHaveLength(4);
    expect(inv.suppliers).toHaveLength(2);
    expect(
      inv.suppliers.find((s) => s.templateKey === "google")!.activityIds,
    ).toHaveLength(2);
    await expect(
      asOwner.mutation(api.inventory.addTemplates, {
        schoolId,
        activityKeys: ["nope"],
        supplierKeys: [],
        measureKeys: [],
      }),
    ).rejects.toThrow(/Unknown template/);
  });

  it("unlinks suppliers when an activity is removed", async () => {
    const { asOwner, schoolId } = await setup();
    await asOwner.mutation(api.inventory.addTemplates, {
      schoolId,
      activityKeys: ["fees"],
      supplierKeys: ["mpesa"],
      measureKeys: [],
    });
    const inv = await asOwner.query(api.inventory.all, { schoolId });
    await asOwner.mutation(api.inventory.removeActivity, {
      schoolId,
      id: inv.activities[0]!._id,
    });
    expect(
      (await asOwner.query(api.inventory.all, { schoolId })).suppliers[0]!
        .activityIds,
    ).toEqual([]);
  });

  it("builds the pack: transfers abroad, sensitive data and the parental-consent flag", async () => {
    const { asOwner, schoolId } = await setup();
    await asOwner.mutation(api.inventory.addTemplates, {
      schoolId,
      activityKeys: ["health", "staff_hr"],
      supplierKeys: ["google", "mpesa"],
      measureKeys: [],
    });
    await asOwner.mutation(api.inventory.createSupplier, {
      schoolId,
      name: "Local host",
      service: "Backups",
      country: "KE",
      activityIds: [],
      learnerScope: "all",
      hasDpa: true,
    });
    const pack = await asOwner.query(api.readiness.pack, { schoolId });
    expect(pack.section4).toEqual({
      applicable: true,
      countries: ["United States"],
      suppliers: [{ name: "Google Workspace", country: "United States" }],
    });
    expect(pack.section3.types).toContain("health");
    expect(
      pack.section2.find((a) => a.name === "Health and medical care")!
        .parentalConsent,
    ).toBe(true);
    expect(
      pack.section2.find((a) => a.name === "Staff records and payroll")!
        .parentalConsent,
    ).toBe(false);
    expect(pack.fee).toBeNull();
  });

  it("scores readiness as the school completes its profile", async () => {
    const { asOwner, schoolId } = await setup();
    // The founder is already the data lead (weight 10).
    expect((await asOwner.query(api.readiness.get, { schoolId })).score).toBe(
      10,
    );
    await asOwner.mutation(api.schools.updateProfile, {
      schoolId,
      postalAddress: "P.O. Box 1, Nairobi",
      phone: "020 123 4567",
      email: "office@mwangaza.example",
      legalEstablishment: "company",
      staffCount: 30,
      turnoverBand: "10m_50m",
    });
    const after = await asOwner.query(api.readiness.get, { schoolId });
    expect(after.items.filter((i) => i.done).map((i) => i.key)).toEqual([
      "profile",
      "data_lead",
    ]);
    const pack = await asOwner.query(api.readiness.pack, { schoolId });
    expect(pack.section1.phone).toBe("+254201234567");
    expect(pack.fee).toMatchObject({ category: "medium", ambiguous: true });
  });

  it("clears optional fields with an empty string, and skips no-op updates", async () => {
    const { t, asOwner, schoolId } = await setup();
    await asOwner.mutation(api.schools.updateProfile, {
      schoolId,
      phone: "0712 345 678",
      postalAddress: "P.O. Box 1",
    });
    await asOwner.mutation(api.schools.updateProfile, {
      schoolId,
      phone: "",
      postalAddress: "",
    });
    const { school } = await asOwner.query(api.schools.get, { schoolId });
    expect(school.phone).toBeUndefined();
    expect(school.postalAddress).toBeUndefined();
    const before = await t.run((ctx) => ctx.db.query("auditEvents").collect());
    await asOwner.mutation(api.schools.updateProfile, { schoolId, phone: "" });
    expect(
      await t.run((ctx) => ctx.db.query("auditEvents").collect()),
    ).toHaveLength(before.length);
  });

  it("rejects bad input and keeps line breaks in long fields", async () => {
    const { asOwner, schoolId } = await setup();
    await expect(
      asOwner.mutation(api.schools.updateProfile, { schoolId, phone: "12345" }),
    ).rejects.toThrow(/Kenyan phone/);
    await expect(
      asOwner.mutation(api.schools.updateProfile, { schoolId, staffCount: -1 }),
    ).rejects.toThrow(/whole number/);
    await expect(
      asOwner.mutation(api.schools.updateProfile, {
        schoolId,
        county: "Atlantis",
      }),
    ).rejects.toThrow(/county/);
    const base = {
      schoolId,
      name: "Clubs",
      purpose: "Run clubs",
      dataSubjects: [],
      dataCategories: [],
      sensitive: [],
      lawfulBasis: "consent" as const,
      retention: "1 year",
      storage: [],
    };
    await expect(
      asOwner.mutation(api.inventory.createActivity, base),
    ).rejects.toThrow(/at least one group/);
    const id = await asOwner.mutation(api.inventory.createActivity, {
      ...base,
      dataSubjects: ["learners"],
      retention: "Term 1:   1 year\n\n\n\nTerm 2: 2 years",
    });
    const { activities } = await asOwner.query(api.inventory.all, { schoolId });
    expect(activities.find((a) => a._id === id)!.retention).toBe(
      "Term 1: 1 year\n\nTerm 2: 2 years",
    );
  });
});

describe("audit chain", () => {
  async function withEvents() {
    const s = await setup();
    await s.asOwner.mutation(api.inventory.addTemplates, {
      schoolId: s.schoolId,
      activityKeys: ["photos"],
      supplierKeys: [],
      measureKeys: [],
    });
    await s.asOwner.mutation(api.inventory.saveMeasure, {
      schoolId: s.schoolId,
      risk: "Lost laptop",
      safeguard: "Encryption",
    });
    return s;
  }
  const event = (s: Awaited<ReturnType<typeof setup>>, seq: number) =>
    s.t.run((ctx) =>
      ctx.db
        .query("auditEvents")
        .withIndex("by_school_seq", (q) =>
          q.eq("schoolId", s.schoolId).eq("seq", seq),
        )
        .unique(),
    );

  it("verifies an intact chain and reports its head", async () => {
    const s = await withEvents();
    const v = await s.asOwner.action(api.audit.verify, {
      schoolId: s.schoolId,
    });
    expect(v).toMatchObject({
      intact: true,
      checked: 3,
      brokenAt: null,
      head: { seq: 3 },
    });
  });

  it("detects an edited event", async () => {
    const s = await withEvents();
    const e = await event(s, 2);
    await s.t.run((ctx) =>
      ctx.db.patch(e!._id, { action: "inventory.nothing_happened" }),
    );
    expect(
      await s.asOwner.action(api.audit.verify, { schoolId: s.schoolId }),
    ).toMatchObject({ intact: false, brokenAt: 2 });
  });

  it("detects a deleted event in the middle", async () => {
    const s = await withEvents();
    const e = await event(s, 2);
    await s.t.run((ctx) => ctx.db.delete(e!._id));
    expect(
      await s.asOwner.action(api.audit.verify, { schoolId: s.schoolId }),
    ).toMatchObject({ intact: false, brokenAt: 2 });
  });

  it("detects removal of the newest events", async () => {
    const s = await withEvents();
    const e = await event(s, 3);
    await s.t.run((ctx) => ctx.db.delete(e!._id));
    expect(
      await s.asOwner.action(api.audit.verify, { schoolId: s.schoolId }),
    ).toMatchObject({ intact: false, brokenAt: 3, checked: 2 });
  });

  it("keeps old events verifiable after key rotation, and fails without the old key", async () => {
    const s = await withEvents();
    vi.stubEnv("AUDIT_KEY", key(99));
    vi.stubEnv("AUDIT_KEY_ID", "test-k2");
    await s.asOwner.mutation(api.inventory.saveMeasure, {
      schoolId: s.schoolId,
      risk: "Fire",
      safeguard: "Off-site backup",
    });
    expect(
      await s.asOwner.action(api.audit.verify, { schoolId: s.schoolId }),
    ).toMatchObject({ intact: false, brokenAt: 1 });
    vi.stubEnv("AUDIT_KEY_TEST_K1", key(1));
    expect(
      await s.asOwner.action(api.audit.verify, { schoolId: s.schoolId }),
    ).toMatchObject({ intact: true, checked: 4 });
  });

  it("verifies chains longer than one page", async () => {
    const s = await setup();
    const id = await s.asOwner.mutation(api.inventory.saveMeasure, {
      schoolId: s.schoolId,
      risk: "Risk A",
      safeguard: "S0",
    });
    for (let i = 1; i <= 505; i++)
      await s.asOwner.mutation(api.inventory.saveMeasure, {
        schoolId: s.schoolId,
        id,
        risk: "Risk A",
        safeguard: `Safeguard ${i}`,
      });
    expect(
      await s.asOwner.action(api.audit.verify, { schoolId: s.schoolId }),
    ).toMatchObject({ intact: true, checked: 507 });
  }, 20_000); // heavy: more than one page of events

  it("is available to owners only", async () => {
    const s = await setup();
    const asLead = await join(s, lead, "data_lead");
    await expect(
      asLead.action(api.audit.verify, { schoolId: s.schoolId }),
    ).rejects.toThrow(/forbidden/);
  });
});
