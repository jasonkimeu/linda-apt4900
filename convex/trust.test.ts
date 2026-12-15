// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts"]);

const key = btoa(
  String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i)),
);
const person = (subject: string, email: string) => ({
  subject,
  tokenIdentifier: `clerk|${subject}`,
  email,
  emailVerified: true,
  two_factor_enabled: true,
});
const owner = person("u-owner", "owner@school.example");
const staff = person("u-staff", "staff@school.example");
const DAY = 86_400_000;

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("AUDIT_KEY", key);
  vi.stubEnv("AUDIT_KEY_ID", "test-k1");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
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
    activityKeys: ["learner_records"],
    supplierKeys: [],
    measureKeys: [],
  });
  await asOwner.mutation(api.purposes.addTemplates, {
    schoolId,
    keys: ["photos_website"],
  });
  return { t, asOwner, schoolId };
}

describe("registration certificate (FR19)", () => {
  it("is set by a data lead or owner, audited, and shown on the profile", async () => {
    const { t, asOwner, schoolId } = await setup();
    await asOwner.mutation(api.members.invite, {
      schoolId,
      email: staff.email,
      name: "Some One",
      role: "staff",
    });
    await t.withIdentity(staff).mutation(api.members.acceptInvites, {});
    const expiresAt = Date.now() + 400 * DAY;
    await expect(
      t.withIdentity(staff).mutation(api.schools.setRegistration, {
        schoolId,
        certificate: "ODPC/DC/0001/2026",
        expiresAt,
      }),
    ).rejects.toThrow(/forbidden/);
    await asOwner.mutation(api.schools.setRegistration, {
      schoolId,
      certificate: "ODPC/DC/0001/2026",
      expiresAt,
    });
    // Saving the same values again changes nothing and is not audited.
    const events = async () =>
      (await t.run((ctx) => ctx.db.query("auditEvents").collect())).length;
    const before = await events();
    await asOwner.mutation(api.schools.setRegistration, {
      schoolId,
      certificate: "ODPC/DC/0001/2026",
      expiresAt,
    });
    expect(await events()).toBe(before);
    const { school } = await asOwner.query(api.schools.get, { schoolId });
    expect(school).toMatchObject({
      odpcCertificate: "ODPC/DC/0001/2026",
      odpcExpiresAt: expiresAt,
    });
    expect((await asOwner.action(api.audit.verify, { schoolId })).intact).toBe(
      true,
    );
  });
});

describe("Parent Trust page", () => {
  it("is public, school-level only, and shows the notice once published", async () => {
    const { t, asOwner, schoolId } = await setup();
    const anyone = t; // no identity
    expect(
      await anyone.query(api.trust.get, { schoolId: "nonsense" }),
    ).toBeNull();
    // Not public until the school publishes it, and only a data lead or owner can.
    expect(await anyone.query(api.trust.get, { schoolId })).toBeNull();
    await asOwner.mutation(api.members.invite, {
      schoolId,
      email: staff.email,
      name: "Some One",
      role: "staff",
    });
    await t.withIdentity(staff).mutation(api.members.acceptInvites, {});
    await expect(
      t.withIdentity(staff).mutation(api.schools.setTrustPublished, {
        schoolId,
        published: true,
      }),
    ).rejects.toThrow(/forbidden/);
    await asOwner.mutation(api.schools.setTrustPublished, {
      schoolId,
      published: true,
    });
    let page = await anyone.query(api.trust.get, { schoolId });
    expect(page).toMatchObject({
      name: "Mwangaza Academy",
      registration: null,
      privacyNotice: null,
      purposes: [{ title: "Photos on school website" }],
    });
    // School-level fields only.
    expect(Object.keys(page!).sort()).toEqual([
      "county",
      "email",
      "name",
      "phone",
      "privacyNotice",
      "purposes",
      "registration",
    ]);
    const { versionId } = await asOwner.action(api.documents.draft, {
      schoolId,
      kind: "privacy_notice",
    });
    await asOwner.mutation(api.documents.approve, { schoolId, versionId });
    page = await anyone.query(api.trust.get, { schoolId });
    expect(page!.privacyNotice).toBeNull(); // approved is not published
    await asOwner.mutation(api.documents.publish, { schoolId, versionId });
    page = await anyone.query(api.trust.get, { schoolId });
    expect(page!.privacyNotice).toMatchObject({ version: 1 });
    expect(page!.privacyNotice!.body).toContain("Mwangaza Academy");
    // Withdrawn: gone again.
    await asOwner.mutation(api.schools.setTrustPublished, {
      schoolId,
      published: false,
    });
    expect(await anyone.query(api.trust.get, { schoolId })).toBeNull();
    expect((await asOwner.action(api.audit.verify, { schoolId })).intact).toBe(
      true,
    );
  });
});
