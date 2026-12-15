// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts"]);
const key = btoa(
  String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i + 7)),
);
const person = (id: string, email: string) => ({
  subject: id,
  tokenIdentifier: `clerk|${id}`,
  email,
  emailVerified: true,
  two_factor_enabled: true,
});
const owner = person("u-owner", "owner@school.example");
const staff = person("u-staff", "staff@school.example");
const viewer = person("u-viewer", "viewer@school.example");
const other = person("u-other", "owner@other.example");

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("AUDIT_KEY", key);
  vi.stubEnv("AUDIT_KEY_ID", "test-k1");
  vi.stubEnv("ANTHROPIC_API_KEY", ""); // template drafting in tests
});

async function setup() {
  const t = convexTest(schema, modules);
  const asOwner = t.withIdentity(owner);
  const schoolId = await asOwner.mutation(api.schools.create, {
    name: "Mwangaza Academy",
    county: "Nairobi City",
    yourName: "Grace W.",
  });
  await asOwner.mutation(api.schools.updateProfile, {
    schoolId,
    phone: "020 123 4567",
    email: "office@mwangaza.example",
    postalAddress: "P.O. Box 1, Nairobi",
  });
  await asOwner.mutation(api.inventory.addTemplates, {
    schoolId,
    activityKeys: ["learner_records", "photos"],
    supplierKeys: ["google"],
    measureKeys: [],
  });
  for (const [who, role] of [
    [staff, "staff"],
    [viewer, "viewer"],
  ] as const) {
    await asOwner.mutation(api.members.invite, {
      schoolId,
      email: who.email,
      name: "Some One",
      role,
    });
    await t.withIdentity(who).mutation(api.members.acceptInvites, {});
  }
  return { t, asOwner, schoolId };
}

describe("policy studio", () => {
  it("drafts from the records, keeps versions, and needs approval before publishing", async () => {
    const { t, asOwner, schoolId } = await setup();
    const asStaff = t.withIdentity(staff);
    const { versionId: v1 } = await asStaff.action(api.documents.draft, {
      schoolId,
      kind: "privacy_notice",
    });
    let doc = await asOwner.query(api.documents.get, {
      schoolId,
      kind: "privacy_notice",
    });
    expect(doc.latest).toMatchObject({
      id: v1,
      version: 1,
      status: "draft",
      source: "template",
    });
    expect(doc.latest!.body).toContain("+254 201 234 567"); // filled in after drafting, formatted // contact filled in after drafting
    expect(doc.latest!.body).toContain("Grace W. (data lead)");
    expect(doc.latest!.body).not.toContain("{{");

    // Staff prepare drafts but cannot approve or publish.
    await expect(
      asStaff.mutation(api.documents.approve, { schoolId, versionId: v1 }),
    ).rejects.toThrow();
    const v2 = await asStaff.mutation(api.documents.edit, {
      schoolId,
      kind: "privacy_notice",
      body: doc.latest!.body + "\n\nEdited by the school.",
    });
    await expect(
      asOwner.mutation(api.documents.approve, { schoolId, versionId: v1 }),
    ).rejects.toThrow(/Only a draft/);
    // Saving unchanged text makes no new version.
    await expect(
      asStaff.mutation(api.documents.edit, {
        schoolId,
        kind: "privacy_notice",
        body: doc.latest!.body + "\n\nEdited by the school.",
      }),
    ).rejects.toThrow(/Nothing has changed/);
    await expect(
      asOwner.mutation(api.documents.publish, { schoolId, versionId: v2 }),
    ).rejects.toThrow(/Approve/);

    let r = await asOwner.query(api.readiness.get, { schoolId });
    expect(r.items.find((i) => i.key === "privacy_notice")!.done).toBe(false);
    await asOwner.mutation(api.documents.approve, { schoolId, versionId: v2 });
    r = await asOwner.query(api.readiness.get, { schoolId });
    expect(r.items.find((i) => i.key === "privacy_notice")!.done).toBe(true);

    await asOwner.mutation(api.documents.publish, { schoolId, versionId: v2 });
    // A later draft does not undo the approval for readiness.
    await asStaff.action(api.documents.draft, {
      schoolId,
      kind: "privacy_notice",
    });
    doc = await asOwner.query(api.documents.get, {
      schoolId,
      kind: "privacy_notice",
    });
    expect(doc.versions.map((x) => [x.version, x.status, x.source])).toEqual([
      [3, "draft", "template"],
      [2, "published", "human"],
      [1, "superseded", "template"],
    ]);
    expect(doc.published!.body).toContain("Edited by the school.");
    r = await asOwner.query(api.readiness.get, { schoolId });
    expect(r.items.find((i) => i.key === "privacy_notice")!.done).toBe(true);
    expect((await asOwner.action(api.audit.verify, { schoolId })).intact).toBe(
      true,
    );
  });

  it("refuses viewers and other schools, and never drafts from personal data", async () => {
    const { t, asOwner, schoolId } = await setup();
    await expect(
      t
        .withIdentity(viewer)
        .action(api.documents.draft, { schoolId, kind: "privacy_notice" }),
    ).rejects.toThrow();
    await expect(
      t.withIdentity(other).query(api.documents.list, { schoolId }),
    ).rejects.toThrow();
    const { activities } = await asOwner.query(api.inventory.all, { schoolId });
    const a = activities[0]!;
    await asOwner.mutation(api.inventory.updateActivity, {
      schoolId,
      id: a._id,
      name: a.name,
      purpose: "Ask Mary on 0712 345 678",
      dataSubjects: a.dataSubjects,
      dataCategories: a.dataCategories,
      sensitive: a.sensitive,
      lawfulBasis: a.lawfulBasis,
      retention: a.retention,
      storage: a.storage,
    });
    await expect(
      asOwner.action(api.documents.draft, { schoolId, kind: "privacy_notice" }),
    ).rejects.toThrow(/never sent for drafting: Activity \d+, purpose\./);
  });

  it("lists every kind with its status", async () => {
    const { asOwner, schoolId } = await setup();
    await asOwner.action(api.documents.draft, {
      schoolId,
      kind: "retention_schedule",
    });
    const list = await asOwner.query(api.documents.list, { schoolId });
    expect(list.ai).toBe(false);
    expect(
      list.documents.map((d) => [d.kind, d.latest?.status ?? null]),
    ).toEqual([
      ["privacy_notice", null],
      ["data_protection_policy", null],
      ["retention_schedule", "draft"],
    ]);
  });
});
