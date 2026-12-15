/**
 * Registration readiness (docs/ARCHITECTURE.md §6.1) and the ODPC fee
 * category. Pure functions over plain data, shared by Convex queries and
 * unit tests.
 */
import {
  involvesChildren,
  type DataSubject,
  type LawfulBasis,
  type LegalEstablishment,
  type Sensitive,
  type TurnoverBand,
} from "./inventory";

const KENYA = new Set(["kenya", "ke", "ken", "republic of kenya"]);
/** Free-text country names that mean Kenya (no transfer abroad). */
export const isKenya = (country: string) =>
  KENYA.has(country.trim().toLowerCase());

export type FeeCategory = "micro_small" | "medium" | "large";

/**
 * Data Protection (Registration of Data Controllers and Data Processors)
 * Regulations, 2021, Second Schedule (KES).
 */
export const FEES: Record<
  FeeCategory,
  { label: string; registration: number; renewal: number }
> = {
  micro_small: {
    label: "Micro and small",
    registration: 4_000,
    renewal: 2_000,
  },
  medium: { label: "Medium", registration: 16_000, renewal: 9_000 },
  large: { label: "Large", registration: 40_000, renewal: 25_000 },
};

const ORDER: FeeCategory[] = ["micro_small", "medium", "large"];

function byStaff(staffCount: number): FeeCategory {
  if (staffCount > 99) return "large";
  if (staffCount > 50) return "medium";
  return "micro_small";
}

function byTurnover(band: TurnoverBand): FeeCategory {
  if (band === "over_50m") return "large";
  if (band === "5m_10m" || band === "10m_50m") return "medium";
  return "micro_small";
}

/**
 * The schedule defines each category by staff *and* turnover. When the two
 * point to different categories the higher one is used, and `ambiguous` asks
 * the school to confirm with the ODPC before paying.
 */
export function feeCategory(staffCount: number, turnover: TurnoverBand) {
  const a = byStaff(staffCount);
  const b = byTurnover(turnover);
  const category = ORDER[Math.max(ORDER.indexOf(a), ORDER.indexOf(b))]!;
  return { category, ambiguous: a !== b, ...FEES[category] };
}

/** Form DPR 1, Section 6 band for a staff count. */
export function staffBand(
  staffCount: number,
): "1-9" | "10-49" | "50-99" | "100+" {
  if (staffCount >= 100) return "100+";
  if (staffCount >= 50) return "50-99";
  if (staffCount >= 10) return "10-49";
  return "1-9";
}

export type ReadinessInput = {
  school: {
    name: string;
    county?: string;
    postalAddress?: string;
    phone?: string;
    email?: string;
    legalEstablishment?: LegalEstablishment;
    staffCount?: number;
    turnoverBand?: TurnoverBand;
    dataLeadId?: string;
  };
  activities: {
    dataSubjects: DataSubject[];
    purpose: string;
    retention: string;
  }[];
  suppliers: { country: string; hasDpa: boolean }[];
  measures: number;
  privacyNoticeApproved: boolean;
};

export type ReadinessItem = {
  key: string;
  title: string;
  detail: string;
  done: boolean;
  weight: number;
  /** Where in the app the school fixes it. */
  to: string;
};

/** Each subject group a school must account for (Form DPR 1, Section 2). */
const CORE_SUBJECTS: DataSubject[] = ["learners", "parents_guardians", "staff"];

export function readiness(input: ReadinessInput) {
  const s = input.school;
  const profileFields = [
    s.county,
    s.postalAddress,
    s.phone,
    s.email,
    s.legalEstablishment,
  ];
  const profileDone =
    profileFields.every((f) => !!f && f.trim().length > 0) &&
    s.staffCount !== undefined &&
    s.turnoverBand !== undefined;

  const covered = new Set(input.activities.flatMap((a) => a.dataSubjects));
  const missingSubjects = CORE_SUBJECTS.filter((d) => !covered.has(d));
  const incomplete = input.activities.filter(
    (a) => !a.purpose.trim() || !a.retention.trim(),
  ).length;
  const unsigned = input.suppliers.filter((x) => !x.hasDpa).length;

  const items: ReadinessItem[] = [
    {
      key: "profile",
      title: "School profile",
      detail: profileDone
        ? "Contacts, staff count and turnover recorded"
        : "Add your contacts, legal form, staff count and turnover",
      done: profileDone,
      weight: 15,
      to: "/app/settings",
    },
    {
      key: "data_lead",
      title: "Data lead named",
      detail: s.dataLeadId
        ? "Someone owns data protection day to day"
        : "Choose who looks after data protection",
      done: !!s.dataLeadId,
      weight: 10,
      to: "/app/settings",
    },
    {
      key: "activities",
      title: "Data inventory",
      detail:
        missingSubjects.length > 0
          ? `Add processing for ${missingSubjects.length === 1 ? "one more group" : `${missingSubjects.length} more groups`}: learners, parents and staff`
          : incomplete > 0
            ? `${incomplete} ${incomplete === 1 ? "activity needs" : "activities need"} a purpose and retention period`
            : `${input.activities.length} processing activities recorded`,
      done:
        input.activities.length > 0 &&
        missingSubjects.length === 0 &&
        incomplete === 0,
      weight: 25,
      to: "/app/inventory",
    },
    {
      key: "suppliers",
      title: "Suppliers",
      detail:
        input.suppliers.length === 0
          ? "List the apps and companies that hold your data"
          : unsigned > 0
            ? `${unsigned} ${unsigned === 1 ? "supplier has" : "suppliers have"} no written data processing terms yet`
            : `${input.suppliers.length} suppliers with processing terms`,
      done: input.suppliers.length > 0 && unsigned === 0,
      weight: 15,
      to: "/app/inventory?tab=suppliers",
    },
    {
      key: "measures",
      title: "Security measures",
      detail:
        input.measures >= 3
          ? `${input.measures} risks with safeguards`
          : "Record at least three risks and how you guard against them",
      done: input.measures >= 3,
      weight: 15,
      to: "/app/inventory?tab=security",
    },
    {
      key: "privacy_notice",
      title: "Privacy notice approved",
      detail: input.privacyNoticeApproved
        ? "Approved by the school"
        : "Draft and approve your privacy notice",
      done: input.privacyNoticeApproved,
      weight: 20,
      to: "/app/documents/privacy_notice",
    },
  ];

  const total = items.reduce((n, i) => n + i.weight, 0);
  const got = items.reduce((n, i) => n + (i.done ? i.weight : 0), 0);
  return {
    items,
    score: Math.round((got / total) * 100),
    /** The condition behind the Ready-in-14 Promise (docs/OFFER.md §4). */
    ready: items.every((i) => i.done),
  };
}

export type PackInput = {
  school: ReadinessInput["school"] & { learnerCount?: number };
  activities: {
    name: string;
    dataSubjects: DataSubject[];
    dataCategories: string[];
    sensitive: Sensitive[];
    purpose: string;
    lawfulBasis: LawfulBasis;
  }[];
  suppliers: { name: string; country: string }[];
  measures: { risk: string; safeguard: string }[];
};

/**
 * The Registration Pack: the school's answers arranged by the sections of
 * Form DPR 1, ready to copy into the ODPC's registration portal.
 */
export function registrationPack({
  school,
  activities,
  suppliers,
  measures,
}: PackInput) {
  const sensitive = [...new Set(activities.flatMap((a) => a.sensitive))];
  const abroad = [
    ...new Set(
      suppliers.map((s) => s.country.trim()).filter((c) => !isKenya(c)),
    ),
  ].sort();
  return {
    section1: {
      name: school.name,
      postalAddress: school.postalAddress ?? null,
      phone: school.phone ?? null,
      email: school.email ?? null,
      county: school.county ?? null,
      country: "Kenya",
      sector: "Education",
      legalEstablishment: school.legalEstablishment ?? null,
    },
    section2: activities.map((a) => ({
      name: a.name,
      subjects: a.dataSubjects,
      data: a.dataCategories,
      purpose: a.purpose,
      lawfulBasis: a.lawfulBasis,
      /** Children's data also needs a parent's or guardian's consent (DPA s. 33(1)). */
      parentalConsent: involvesChildren(a.dataSubjects),
    })),
    section3: {
      applicable: sensitive.length > 0,
      types: sensitive,
      purposes: activities
        .filter((a) => a.sensitive.length > 0)
        .map((a) => ({ name: a.name, purpose: a.purpose, types: a.sensitive })),
    },
    section4: {
      applicable: abroad.length > 0,
      countries: abroad,
      suppliers: suppliers
        .filter((s) => !isKenya(s.country))
        .map((s) => ({ name: s.name, country: s.country.trim() })),
    },
    section5: measures.map((m) => ({ risk: m.risk, safeguard: m.safeguard })),
    section6:
      school.staffCount === undefined ? null : staffBand(school.staffCount),
    section7: school.turnoverBand ?? null,
    fee:
      school.staffCount === undefined || school.turnoverBand === undefined
        ? null
        : feeCategory(school.staffCount, school.turnoverBand),
  };
}
