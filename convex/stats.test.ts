// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts"]);

beforeEach(() => {
  vi.unstubAllEnvs();
});

describe("live statistics", () => {
  it("refuses the synthetic seed outside the development deployment", async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(internal.stats.seedDemo, {})).rejects.toThrow(
      /Kenyan hosting/,
    );
  });

  it("computes the figures from the database", async () => {
    vi.stubEnv("CONSENT_HUB", "1");
    const t = convexTest(schema, modules);
    const schoolId = await t.mutation(internal.stats.seedDemo, {});
    const s = await t.query(internal.stats.forSchool, {
      schoolId,
      now: Date.now(),
    });
    expect(s).toMatchObject({
      school: "Mwangaza Academy (synthetic)",
      learners: 24,
      readiness: { total: 6 },
      inventory: { suppliersWithoutDpa: 2 },
      incidents: {
        breaches: { total: 2, open: 1, reportedOnTime: 1 },
        requests: { total: 3, open: 1 },
      },
    });
    expect(s?.consent).toHaveLength(4);
    expect(s?.consent[0]).toMatchObject({ granted: 18, total: 24 });

    // A change in the database shows up in the next response.
    await t.run(async (ctx) => {
      const row = await ctx.db.query("consentStatus").first();
      if (row) await ctx.db.patch(row._id, { status: "refused" });
    });
    const after = await t.query(internal.stats.forSchool, {
      schoolId,
      now: Date.now(),
    });
    expect(after?.consent.reduce((n, c) => n + c.granted, 0)).toBe(71);

    // A grant older than the purpose's validity counts as pending, as in the app.
    const later = await t.query(internal.stats.forSchool, {
      schoolId,
      now: Date.now() + 400 * 86_400_000,
    });
    expect(later?.consent.every((c) => c.granted === 0)).toBe(true);

    // Seeding again returns the same school.
    expect(await t.mutation(internal.stats.seedDemo, {})).toBe(schoolId);
  });

  it("never reports a school that was not seeded", async () => {
    vi.stubEnv("CONSENT_HUB", "1");
    const t = convexTest(schema, modules);
    const schoolId = await t.run((ctx) =>
      ctx.db.insert("schools", { name: "Real school", createdBy: "clerk|u1" }),
    );
    expect(
      await t.query(internal.stats.forSchool, { schoolId, now: Date.now() }),
    ).toBeNull();
  });

  it("returns null for an unknown school", async () => {
    const t = convexTest(schema, modules);
    expect(
      await t.query(internal.stats.forSchool, { schoolId: "nope", now: 0 }),
    ).toBeNull();
  });
});
