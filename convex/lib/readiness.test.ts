import { describe, expect, it } from "vitest";
import {
  feeCategory,
  readiness,
  staffBand,
  type ReadinessInput,
} from "./readiness";

describe("feeCategory (Registration Regulations 2021, Second Schedule)", () => {
  it("places small schools in micro and small (KES 4,000)", () => {
    expect(feeCategory(20, "2m_5m")).toMatchObject({
      category: "micro_small",
      registration: 4000,
      renewal: 2000,
      ambiguous: false,
    });
  });
  it("uses the higher category when staff and turnover disagree", () => {
    expect(feeCategory(30, "10m_50m")).toMatchObject({
      category: "medium",
      registration: 16000,
      ambiguous: true,
    });
    expect(feeCategory(120, "under_2m")).toMatchObject({
      category: "large",
      registration: 40000,
      ambiguous: true,
    });
  });
  it("applies the 50/51 and 99/100 staff boundaries", () => {
    expect(feeCategory(50, "under_2m").category).toBe("micro_small");
    expect(feeCategory(51, "5m_10m").category).toBe("medium");
    expect(feeCategory(99, "10m_50m").category).toBe("medium");
    expect(feeCategory(100, "over_50m")).toMatchObject({
      category: "large",
      ambiguous: false,
    });
  });
});

describe("staffBand (Form DPR 1, Section 6)", () => {
  it.each([
    [1, "1-9"],
    [9, "1-9"],
    [10, "10-49"],
    [49, "10-49"],
    [50, "50-99"],
    [99, "50-99"],
    [100, "100+"],
  ] as const)("%i staff is band %s", (n, band) => {
    expect(staffBand(n)).toBe(band);
  });
});

const full: ReadinessInput = {
  school: {
    name: "Mwangaza Academy",
    county: "Nairobi",
    postalAddress: "P.O. Box 1, Nairobi",
    phone: "+254712345678",
    email: "office@mwangaza.example",
    legalEstablishment: "company",
    staffCount: 30,
    turnoverBand: "10m_50m",
    dataLeadId: "m1",
  },
  activities: [
    {
      dataSubjects: ["learners", "parents_guardians"],
      purpose: "Teach",
      retention: "7 years",
    },
    { dataSubjects: ["staff"], purpose: "Pay staff", retention: "5 years" },
  ],
  suppliers: [{ country: "Kenya", hasDpa: true }],
  measures: 3,
  privacyNoticeApproved: true,
};

describe("readiness", () => {
  it("is ready only when every item is done", () => {
    expect(readiness(full)).toMatchObject({ score: 100, ready: true });
  });
  it("starts at zero for a new school", () => {
    const r = readiness({
      school: { name: "New" },
      activities: [],
      suppliers: [],
      measures: 0,
      privacyNoticeApproved: false,
    });
    expect(r).toMatchObject({ score: 0, ready: false });
  });
  it("requires learners, parents and staff to be covered", () => {
    const r = readiness({ ...full, activities: [full.activities[0]!] });
    expect(r.items.find((i) => i.key === "activities")?.done).toBe(false);
  });
  it("counts suppliers without processing terms as not done", () => {
    const r = readiness({
      ...full,
      suppliers: [{ country: "United States", hasDpa: false }],
    });
    expect(r.items.find((i) => i.key === "suppliers")?.done).toBe(false);
    expect(r.score).toBe(85);
  });
});
