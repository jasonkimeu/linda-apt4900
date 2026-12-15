// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { hashToken } from "./lib/sms";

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
const SECRET = "s".repeat(40);
const DAY = 86_400_000;

// Synthetic people only.
const CSV = [
  "First Name,Surname,Class,Adm No,Parent Name,Parent Phone,Relationship,Guardian 2 Name,Guardian 2 Phone",
  "Amani,Wanjiru,Grade 4,ADM-001,Mary Wanjiru,0712 345 678,Mother,John Wanjiru,0722 000 111",
  "Baraka,Otieno,Grade 4,ADM-002,Peter Otieno,0712 345 679,Father,,",
  "Chebet,Kiprop,Grade 5,ADM-003,Ruth Kiprop,0712 345 680,Mother,,",
].join("\n");

beforeEach(() => {
  vi.useFakeTimers();
  // 10:00 East Africa Time, outside quiet hours.
  vi.setSystemTime(new Date("2026-01-12T07:00:00Z"));
  vi.unstubAllEnvs();
  vi.stubEnv("AUDIT_KEY", key);
  vi.stubEnv("AUDIT_KEY_ID", "test-k1");
  vi.stubEnv("AT_WEBHOOK_SECRET", SECRET);
  vi.stubEnv("CONSENT_HUB", "1");
  vi.stubEnv("ALLOW_DIRECT_CONSENT", "1");
});
afterEach(() => vi.useRealTimers());

async function setup() {
  const t = convexTest(schema, modules);
  const asOwner = t.withIdentity(owner);
  const schoolId = await asOwner.mutation(api.schools.create, {
    name: "Mwangaza Academy",
    county: "Nairobi City",
    yourName: "Grace W.",
  });
  const imported = await asOwner.mutation(api.learners.importRoster, {
    schoolId,
    csv: CSV,
  });
  const [photos, trips] = await asOwner.mutation(api.purposes.addTemplates, {
    schoolId,
    keys: ["photos_website", "trips"],
  });
  return { t, asOwner, schoolId, imported, photos: photos!, trips: trips! };
}
type S = Awaited<ReturnType<typeof setup>>;

async function launch(s: S, classes: string[]) {
  const campaignId = await s.asOwner.mutation(api.campaigns.create, {
    schoolId: s.schoolId,
    title: "Photos and trips, Term 1",
    purposeIds: [s.photos, s.trips],
    classes,
  });
  await s.asOwner.mutation(api.campaigns.launch, {
    schoolId: s.schoolId,
    campaignId,
  });
  await s.t.finishAllScheduledFunctions(vi.runAllTimers);
  const requests = await s.t.run((ctx) =>
    ctx.db.query("consentRequests").collect(),
  );
  return { campaignId, requests };
}

const sms = (t: S["t"], from: string, text: string, id: string) =>
  t.fetch(`/sms/inbound/${SECRET}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ from, text, id, to: "12345" }).toString(),
  });
const records = (s: S) =>
  s.t.run((ctx) => ctx.db.query("consentRecords").collect());
const status = async (s: S, name: string) => {
  const list = await s.asOwner.query(api.learners.list, {
    schoolId: s.schoolId,
  });
  return list.learners.find((l) => l.name === name)!.consent;
};

describe("class list import", () => {
  it("imports learners and guardians, and re-importing adds no duplicates", async () => {
    const s = await setup();
    expect(s.imported.counts).toEqual({
      learnersAdded: 3,
      learnersUpdated: 0,
      guardiansAdded: 4,
      links: 4,
      unlinked: 0,
    });
    const again = await s.asOwner.mutation(api.learners.importRoster, {
      schoolId: s.schoolId,
      csv: CSV.replace("Chebet,Kiprop,Grade 5", "Chebet,Kiprop,Grade 6"),
    });
    expect(again.counts).toEqual({
      learnersAdded: 0,
      learnersUpdated: 1,
      guardiansAdded: 0,
      links: 0,
      unlinked: 0,
    });
    const list = await s.asOwner.query(api.learners.list, {
      schoolId: s.schoolId,
    });
    expect(list.learners.map((l) => l.name)).toEqual([
      "Amani W.",
      "Baraka O.",
      "Chebet K.",
    ]);
    expect(list.learners[0]).toMatchObject({
      guardianCount: 2,
      relationships: ["Mother", "Parent"],
    });
    const amani = await s.asOwner.query(api.learners.get, {
      schoolId: s.schoolId,
      learnerId: list.learners[0]!.id,
    });
    expect(amani.guardians[0]!.phone).toBe("+254712345678");
  });

  it("unlinks a guardian the new list no longer names (a changed number)", async () => {
    const s = await setup();
    const again = await s.asOwner.mutation(api.learners.importRoster, {
      schoolId: s.schoolId,
      csv: CSV.replace("0712 345 679", "0733 111 222"),
    });
    expect(again.counts).toMatchObject({
      guardiansAdded: 1,
      links: 1,
      unlinked: 1,
    });
  });

  it("imports a 1,000-learner list in one transaction", async () => {
    const s = await setup();
    const rows = Array.from(
      { length: 1000 },
      (_, i) =>
        `Learner${i},Test,Grade ${(i % 8) + 1},BIG-${i},Parent ${i},07${String(10_000_000 + i).slice(-8)},Mother,,`,
    );
    const res = await s.asOwner.mutation(api.learners.importRoster, {
      schoolId: s.schoolId,
      csv: [CSV.split("\n")[0], ...rows].join("\n"),
    });
    expect(res.counts?.learnersAdded).toBe(1000);
  }, 20_000); // heavy: one transaction of 1,000 rows

  it("refuses another school's staff, and stays off a deployment without the residency gate", async () => {
    const s = await setup();
    const asOther = s.t.withIdentity(other);
    await expect(
      asOther.query(api.learners.list, { schoolId: s.schoolId }),
    ).rejects.toThrow();
    await expect(
      asOther.mutation(api.learners.importRoster, {
        schoolId: s.schoolId,
        csv: CSV,
      }),
    ).rejects.toThrow();
    vi.stubEnv("CONSENT_HUB", "");
    await expect(
      s.asOwner.mutation(api.learners.importRoster, {
        schoolId: s.schoolId,
        csv: CSV,
      }),
    ).rejects.toThrow(/Kenyan hosting/);
  });
});

describe("campaigns", () => {
  it("sends one request per child per guardian, without storing the link", async () => {
    const s = await setup();
    const { campaignId, requests } = await launch(s, ["Grade 4"]);
    expect(requests).toHaveLength(3); // Amani × 2 guardians, Baraka × 1
    expect(
      requests.every(
        (r) => r.status === "sent" && r.noticeVersions.length === 2,
      ),
    ).toBe(true);
    expect(new Set(requests.map((r) => r.refCode)).size).toBe(3);
    const out = await s.t.run((ctx) => ctx.db.query("smsMessages").collect());
    expect(out).toHaveLength(3);
    expect(out[0]).toMatchObject({ status: "simulated", kind: "request" });
    expect(out[0]!.body).toContain("<link>");
    expect(out.every((m) => m.segments <= 2)).toBe(true);
    const [c] = await s.asOwner.query(api.campaigns.list, {
      schoolId: s.schoolId,
    });
    expect(c).toMatchObject({
      _id: campaignId,
      status: "open",
      counts: { requests: 3, answered: 0, failed: 0 },
    });
  });

  it("won't launch twice or with no audience; refuses another school", async () => {
    const s = await setup();
    const { campaignId } = await launch(s, ["Grade 4"]);
    await expect(
      s.asOwner.mutation(api.campaigns.launch, {
        schoolId: s.schoolId,
        campaignId,
      }),
    ).rejects.toThrow(/already sent/);
    const empty = await s.asOwner.mutation(api.campaigns.create, {
      schoolId: s.schoolId,
      title: "Nobody",
      purposeIds: [s.photos],
      classes: ["Grade 9"],
    });
    await expect(
      s.asOwner.mutation(api.campaigns.launch, {
        schoolId: s.schoolId,
        campaignId: empty,
      }),
    ).rejects.toThrow(/No learners/);
    const asOther = s.t.withIdentity(other);
    await expect(
      asOther.query(api.campaigns.list, { schoolId: s.schoolId }),
    ).rejects.toThrow();
    await expect(
      asOther.mutation(api.campaigns.launch, {
        schoolId: s.schoolId,
        campaignId: empty,
      }),
    ).rejects.toThrow();
  });
});

describe("SMS replies", () => {
  it("records answers from the guardian's phone and confirms", async () => {
    const s = await setup();
    const { campaignId, requests } = await launch(s, ["Grade 5"]);
    const r = requests[0]!;
    expect(
      (await sms(s.t, "+254712345680", `LINDA ${r.refCode} 1 YES 2 NO`, "in-1"))
        .status,
    ).toBe(200);
    expect(
      (await records(s)).map((x) => [x.purposeId, x.decision, x.channel]),
    ).toEqual([
      [s.photos, "granted", "sms"],
      [s.trips, "refused", "sms"],
    ]);
    const msgs = await s.t.run((ctx) => ctx.db.query("smsMessages").collect());
    expect(msgs.at(-1)!.body).toContain("Recorded for Chebet K.: 1 YES, 2 NO");
    // The provider retries callbacks: the same message id changes nothing.
    await sms(s.t, "+254712345680", `LINDA ${r.refCode} 1 NO`, "in-1");
    expect(await records(s)).toHaveLength(2);
    const stats = await s.asOwner.query(api.campaigns.stats, {
      schoolId: s.schoolId,
      campaignId,
    });
    expect(stats.map((x) => [x.granted, x.refused, x.pending])).toEqual([
      [1, 0, 0],
      [0, 1, 0],
    ]);
  });

  it("reads a code typed without spaces", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    await sms(s.t, "+254712345680", `${requests[0]!.refCode}1YES2YES`, "glued");
    expect(await records(s)).toHaveLength(2);
  });

  it("ignores a valid code sent from someone else's phone", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    await sms(
      s.t,
      "+254799999999",
      `LINDA ${requests[0]!.refCode} ALL YES`,
      "in-2",
    );
    expect(await records(s)).toHaveLength(0);
  });

  it("withdraws, and a refusal by either guardian wins", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 4"]);
    const learners = await s.t.run((ctx) => ctx.db.query("learners").collect());
    const amani = learners.find((l) => l.firstName === "Amani")!._id;
    const [mum, dad] = await s.t.run(async (ctx) =>
      Promise.all(
        ["+254712345678", "+254722000111"].map((p) =>
          ctx.db
            .query("guardians")
            .withIndex("by_school_phone", (q) =>
              q.eq("schoolId", s.schoolId).eq("phoneE164", p),
            )
            .unique(),
        ),
      ),
    );
    const refOf = (g: Id<"guardians">) =>
      requests.find((r) => r.learnerId === amani && r.guardianId === g)!
        .refCode;
    await sms(s.t, "+254712345678", `LINDA ${refOf(mum!._id)} ALL YES`, "a");
    await sms(
      s.t,
      "+254722000111",
      `linda ${refOf(dad!._id)} 1 hapana 2 ndio`,
      "b",
    );
    let row = await status(s, "Amani W.");
    expect(row[s.photos]).toBe("refused");
    expect(row[s.trips]).toBe("granted");
    await sms(s.t, "+254712345678", `LINDA ${refOf(mum!._id)} ONDOA`, "c");
    row = await status(s, "Amani W.");
    expect(row[s.trips]).toBe("refused");
  });

  it("after closing, still records a refusal but not a grant", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    vi.setSystemTime(Date.now() + 31 * DAY);
    await s.t.mutation(internal.campaigns.closeExpired, {});
    const r = await s.t.run((ctx) => ctx.db.get(requests[0]!._id));
    expect(r!.status).toBe("closed");
    await sms(s.t, "+254712345680", `LINDA ${r!.refCode} 1 YES 2 NO`, "late");
    expect((await records(s)).map((x) => x.decision)).toEqual(["refused"]);
    const msgs = await s.t.run((ctx) => ctx.db.query("smsMessages").collect());
    expect(msgs.at(-1)!.body).toMatch(/2 NO.*This request has closed/);
    const [c] = await s.asOwner.query(api.campaigns.list, {
      schoolId: s.schoolId,
    });
    expect(c!.status).toBe("closed");
  });

  it("rejects webhooks without the secret", async () => {
    const s = await setup();
    expect(
      (await s.t.fetch("/sms/inbound/wrong", { method: "POST", body: "" }))
        .status,
    ).toBe(404);
  });
});

describe("consent page", () => {
  const token = "AbCdEfGhIjKlMnOpQrStUv";
  async function withToken(s: S) {
    const { requests } = await launch(s, ["Grade 5"]);
    await s.t.run(async (ctx) =>
      ctx.db.patch(requests[0]!._id, { tokenHash: await hashToken(token) }),
    );
    return requests[0]!;
  }

  it("shows the request and records answers from the form", async () => {
    const s = await setup();
    await withToken(s);
    const get = await s.t.fetch(`/c/${token}`);
    expect(get.status).toBe(200);
    expect(get.headers.get("Referrer-Policy")).toBe("no-referrer");
    const html = await get.text();
    expect(html).toContain("Mwangaza Academy asks your consent for Chebet K.");
    expect(html).not.toContain("<script");
    const post = await s.t.fetch(`/c/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `p_${s.photos}=granted&p_${s.trips}=refused`,
    });
    expect(await post.text()).toContain("Your answers are recorded.");
    expect((await records(s)).map((x) => [x.decision, x.channel])).toEqual([
      ["granted", "link"],
      ["refused", "link"],
    ]);
    expect((await s.t.fetch("/c/NotARealTokenAtAll1234")).status).toBe(404);
  });

  it("lets a parent withdraw after the learner has left", async () => {
    const s = await setup();
    const r = await withToken(s);
    await s.t.fetch(`/c/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `p_${s.photos}=granted`,
    });
    await s.asOwner.mutation(api.learners.markLeft, {
      schoolId: s.schoolId,
      learnerId: r.learnerId,
    });
    const html = await (await s.t.fetch(`/c/${token}`)).text();
    expect(html).not.toContain('value="granted"');
    await s.t.fetch(`/c/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "withdraw=1",
    });
    expect((await records(s)).map((x) => x.decision)).toEqual([
      "granted",
      "withdrawn",
    ]);
  });

  it("requires the proxy header, and accepts the right one", async () => {
    const s = await setup();
    await withToken(s);
    vi.stubEnv("ALLOW_DIRECT_CONSENT", "");
    expect((await s.t.fetch(`/c/${token}`)).status).toBe(403);
    vi.stubEnv("CONSENT_PROXY_SECRET", "p".repeat(40));
    expect((await s.t.fetch(`/c/${token}`)).status).toBe(403);
    expect(
      (
        await s.t.fetch(`/c/${token}`, {
          headers: { "X-Linda-Proxy": "p".repeat(40) },
        })
      ).status,
    ).toBe(200);
  });
});

describe("delivery, reminders and paper slips", () => {
  it("retries a failed delivery once, then asks for a paper slip", async () => {
    const s = await setup();
    const { campaignId, requests } = await launch(s, ["Grade 5"]);
    const msg = await s.t.run((ctx) => ctx.db.query("smsMessages").first());
    await s.t.mutation(internal.consent.deliveryReport, {
      providerMessageId: msg!.providerMessageId!,
      status: "Failed",
    });
    let r = await s.t.run((ctx) => ctx.db.get(requests[0]!._id));
    expect(r!.status).toBe("queued");
    vi.setSystemTime(r!.nextReminderAt! + 1);
    await s.t.action(internal.campaigns.remind, {});
    r = await s.t.run((ctx) => ctx.db.get(requests[0]!._id));
    expect(r).toMatchObject({ status: "sent", sendAttempts: 2 });
    const retry = (
      await s.t.run((ctx) => ctx.db.query("smsMessages").collect())
    ).at(-1)!;
    expect(retry).toMatchObject({ kind: "request" });
    // The first SMS never arrived, so the retry carries a fresh link.
    expect(retry.body).toContain("<link>");
    await s.t.mutation(internal.consent.deliveryReport, {
      providerMessageId: retry.providerMessageId!,
      status: "AbsentSubscriber",
    });
    r = await s.t.run((ctx) => ctx.db.get(requests[0]!._id));
    expect(r!.status).toBe("failed");
    const failures = await s.asOwner.query(api.campaigns.failures, {
      schoolId: s.schoolId,
      campaignId,
    });
    expect(failures).toHaveLength(1);

    const fileId = await s.t.run((ctx) =>
      ctx.storage.store(new Blob(["signed slip"], { type: "image/jpeg" })),
    );
    await s.asOwner.mutation(api.consent.recordOnPaper, {
      schoolId: s.schoolId,
      learnerId: r!.learnerId,
      guardianId: r!.guardianId,
      decisions: [{ purposeId: s.photos, decision: "refused" }],
      evidenceFileId: fileId,
    });
    r = await s.t.run((ctx) => ctx.db.get(requests[0]!._id));
    expect(r!.status).toBe("answered");
    const [c] = await s.asOwner.query(api.campaigns.list, {
      schoolId: s.schoolId,
    });
    expect(c!.counts).toEqual({ requests: 1, answered: 1, failed: 0 });
    const [rec] = await records(s);
    expect(rec).toMatchObject({ channel: "staff", evidenceFileId: fileId });
  });

  it("a failed reminder never sends the request to a paper slip", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    vi.setSystemTime(requests[0]!.nextReminderAt! + 1);
    await s.t.action(internal.campaigns.remind, {});
    const reminder = (
      await s.t.run((ctx) => ctx.db.query("smsMessages").collect())
    ).at(-1)!;
    expect(reminder).toMatchObject({ kind: "reminder" });
    expect(reminder.body).toMatch(/^Reminder: Mwangaza Academy/);
    await s.t.mutation(internal.consent.deliveryReport, {
      providerMessageId: reminder.providerMessageId!,
      status: "Failed",
    });
    const r = await s.t.run((ctx) => ctx.db.get(requests[0]!._id));
    expect(r).toMatchObject({ status: "sent", remindersSent: 1 });
  });

  it("keeps reminding when many finished requests exist (no starvation)", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    // 300 requests that finished their reminders sort before any due one.
    const { _id, _creationTime, ...base } = requests[0]!;
    await s.t.run(async (ctx) => {
      for (let i = 0; i < 300; i++)
        await ctx.db.insert("consentRequests", {
          ...base,
          refCode: `ZZZ${i}`,
          nextReminderAt: undefined,
        });
    });
    const { claimed } = await s.t.mutation(internal.campaigns.claimReminders, {
      now: requests[0]!.nextReminderAt! + 1,
    });
    expect(claimed.map((d) => d.requestId)).toEqual([requests[0]!._id]);
    // Claimed: a second, overlapping run gets nothing.
    const again = await s.t.mutation(internal.campaigns.claimReminders, {
      now: requests[0]!.nextReminderAt! + 1,
    });
    expect(again.claimed).toEqual([]);
  });

  it("sends no reminders in quiet hours", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    vi.setSystemTime(new Date("2026-01-15T18:30:00Z")); // 21:30 EAT, and the reminder is due
    await s.t.action(internal.campaigns.remind, {});
    const r = await s.t.run((ctx) => ctx.db.get(requests[0]!._id));
    expect(r!.remindersSent).toBe(0);
  });

  it("drafts a renewal once for lapsing grants, then not again", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    await sms(
      s.t,
      "+254712345680",
      `LINDA ${requests[0]!.refCode} ALL YES`,
      "yes",
    );
    vi.setSystemTime(Date.now() + 340 * DAY);
    await s.t.mutation(internal.consent.draftReconsent, {
      schoolId: s.schoolId,
    });
    await s.t.mutation(internal.consent.draftReconsent, {
      schoolId: s.schoolId,
    });
    const drafts = (
      await s.asOwner.query(api.campaigns.list, { schoolId: s.schoolId })
    ).filter((c) => c.auto);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ status: "draft", classes: ["Grade 5"] });
    expect(drafts[0]!.purposeIds).toEqual([s.photos, s.trips]);
  });

  it("treats a grant past its validity as waiting", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    await sms(
      s.t,
      "+254712345680",
      `LINDA ${requests[0]!.refCode} ALL YES`,
      "yes",
    );
    expect((await status(s, "Chebet K."))[s.photos]).toBe("granted");
    vi.setSystemTime(Date.now() + 370 * DAY);
    expect((await status(s, "Chebet K."))[s.photos]).toBe("pending");
  });

  it("a YES to a renewal renews the consent, and no new draft follows", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    await sms(
      s.t,
      "+254712345680",
      `LINDA ${requests[0]!.refCode} ALL YES`,
      "y1",
    );
    vi.setSystemTime(Date.now() + 340 * DAY);
    await s.t.mutation(internal.consent.draftReconsent, {
      schoolId: s.schoolId,
    });
    const [draft] = (
      await s.asOwner.query(api.campaigns.list, { schoolId: s.schoolId })
    ).filter((c) => c.auto);
    await s.asOwner.mutation(api.campaigns.launch, {
      schoolId: s.schoolId,
      campaignId: draft!._id,
    });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    const renewal = (
      await s.t.run((ctx) => ctx.db.query("consentRequests").collect())
    ).find((r) => r.campaignId === draft!._id)!;
    await sms(s.t, "+254712345680", `LINDA ${renewal.refCode} ALL YES`, "y2");
    vi.setSystemTime(Date.now() + 30 * DAY); // day 370: the first grant alone would have lapsed
    expect((await status(s, "Chebet K."))[s.photos]).toBe("granted");
    await s.t.mutation(internal.consent.draftReconsent, {
      schoolId: s.schoolId,
    });
    const drafts = (
      await s.asOwner.query(api.campaigns.list, { schoolId: s.schoolId })
    ).filter((c) => c.auto && c.status === "draft");
    expect(drafts).toHaveLength(0);
  });

  it("a renewal draft asks only learners whose grant is due, and a dismissed one stays away", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 4"]);
    const yes = requests.find((r) => r.guardianId)!;
    const phone = await s.t.run(
      async (ctx) => (await ctx.db.get(yes.guardianId))!.phoneE164,
    );
    await sms(s.t, phone, `LINDA ${yes.refCode} ALL YES`, "only-one");
    vi.setSystemTime(Date.now() + 340 * DAY);
    await s.t.mutation(internal.consent.draftReconsent, {
      schoolId: s.schoolId,
    });
    const [draft] = (
      await s.asOwner.query(api.campaigns.list, { schoolId: s.schoolId })
    ).filter((c) => c.auto);
    expect(draft!.learnerIds).toEqual([yes.learnerId]);
    await s.asOwner.mutation(api.campaigns.discard, {
      schoolId: s.schoolId,
      campaignId: draft!._id,
    });
    vi.setSystemTime(Date.now() + DAY);
    await s.t.mutation(internal.consent.draftReconsent, {
      schoolId: s.schoolId,
    });
    expect(
      (
        await s.asOwner.query(api.campaigns.list, { schoolId: s.schoolId })
      ).filter((c) => c.auto),
    ).toHaveLength(0);
  });

  it("an unlinked guardian's requests close and their old answer stops counting", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 4"]);
    const baraka = (
      await s.t.run((ctx) => ctx.db.query("learners").collect())
    ).find((l) => l.firstName === "Baraka")!;
    const r = requests.find((x) => x.learnerId === baraka._id)!;
    await sms(s.t, "+254712345679", `LINDA ${r.refCode} ALL NO`, "old-no");
    expect((await status(s, "Baraka O."))[s.photos]).toBe("refused");
    await s.asOwner.mutation(api.learners.importRoster, {
      schoolId: s.schoolId,
      csv: CSV.replace("0712 345 679", "0733 111 222"),
    });
    await s.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await s.t.run((ctx) => ctx.db.get(r._id)))!.status).toBe(
      "answered",
    );
    expect((await status(s, "Baraka O."))[s.photos]).toBe("pending");
  });

  it("caps active purposes at ten", async () => {
    const s = await setup();
    for (let i = 0; i < 8; i++)
      await s.asOwner.mutation(api.purposes.save, {
        schoolId: s.schoolId,
        title: `Purpose ${i}`,
        plainDescription: "A purpose for testing.",
        validMonths: 12,
      });
    await expect(
      s.asOwner.mutation(api.purposes.save, {
        schoolId: s.schoolId,
        title: "One too many",
        plainDescription: "A purpose for testing.",
        validMonths: 12,
      }),
    ).rejects.toThrow(/Up to 10 purposes/);
  });

  it("processes 1,000 SMS replies in sequence, plus 100 replays: none lost or duplicated, chain intact", async () => {
    const s = await setup();
    const NL = String.fromCharCode(10);
    const header = CSV.split(NL)[0];
    const rows = Array.from(
      { length: 1000 },
      (_, i) =>
        `Load${i},Test,Grade 9,LOAD-${i},Parent ${i},07${String(20_000_000 + i).slice(-8)},Mother,,`,
    );
    await s.asOwner.mutation(api.learners.importRoster, {
      schoolId: s.schoolId,
      csv: [header, ...rows].join(NL),
    });
    const { requests } = await launch(s, ["Grade 9"]);
    expect(requests).toHaveLength(1000);
    const phones = new Map(
      await s.t.run(async (ctx) =>
        (await ctx.db.query("guardians").collect()).map(
          (g) => [g._id, g.phoneE164] as const,
        ),
      ),
    );
    for (const [i, r] of requests.entries())
      await sms(
        s.t,
        phones.get(r.guardianId)!,
        `LINDA ${r.refCode} ${i % 5 === 0 ? "1 NO 2 YES" : "ALL YES"}`,
        `burst-${i}`,
      );
    // The provider retries some callbacks: replay 100 of them.
    for (const [i, r] of requests.slice(0, 100).entries())
      await sms(
        s.t,
        phones.get(r.guardianId)!,
        `LINDA ${r.refCode} ALL YES`,
        `burst-${i}`,
      );
    const recs = await records(s);
    expect(recs).toHaveLength(2000); // 1,000 replies × 2 purposes, replays ignored
    expect(new Set(recs.map((x) => `${x.learnerId}|${x.purposeId}`)).size).toBe(
      2000,
    );
    // Every fifth parent answered "1 NO 2 YES": 200 refusals, all on purpose 1.
    const refused = recs.filter((x) => x.decision === "refused");
    expect(refused).toHaveLength(200);
    expect(refused.every((x) => x.purposeId === s.photos)).toBe(true);
    const [c] = (
      await s.asOwner.query(api.campaigns.list, { schoolId: s.schoolId })
    ).filter((x) => x.status === "open");
    expect(c!.counts).toEqual({ requests: 1000, answered: 1000, failed: 0 });
    const verdict = await s.asOwner.action(api.audit.verify, {
      schoolId: s.schoolId,
    });
    expect(verdict.intact).toBe(true);
  }, 300_000);

  it("keeps the audit chain intact through the whole flow", async () => {
    const s = await setup();
    const { requests } = await launch(s, ["Grade 5"]);
    await sms(
      s.t,
      "+254712345680",
      `LINDA ${requests[0]!.refCode} ALL YES`,
      "z",
    );
    expect(
      (await s.asOwner.action(api.audit.verify, { schoolId: s.schoolId }))
        .intact,
    ).toBe(true);
  });
});
