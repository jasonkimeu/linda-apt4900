/**
 * Input cleaning shared by the Convex functions and the demo adapter, so the
 * demo accepts exactly what the server accepts. Pure: no database access.
 */
import type { Doc } from "../_generated/dataModel";
import { fail, normaliseEmail, optionalText, text, textList } from "./auth";
import {
  COUNTIES,
  LIMITS,
  type DataSubject,
  type LawfulBasis,
  type LearnerScope,
  type LegalEstablishment,
  type Sensitive,
  type TurnoverBand,
} from "./inventory";
import { normaliseKenyanNumber } from "./leads";

/** Per school and per inventory table; far above what any school needs. */
export const MAX_ROWS = 100;
export const MAX_MEMBERS = 50;

export const isCounty = (c: string) =>
  (COUNTIES as readonly string[]).includes(c);

export type ActivityInput = {
  name: string;
  purpose: string;
  dataSubjects: DataSubject[];
  dataCategories: string[];
  sensitive: Sensitive[];
  lawfulBasis: LawfulBasis;
  retention: string;
  storage: string[];
};

/** The stored form of an activity: validated, trimmed and de-duplicated. */
export function cleanActivity(a: ActivityInput) {
  if (a.dataSubjects.length === 0)
    fail("invalid", "Choose at least one group of people.");
  return {
    name: text(a.name, LIMITS.short, 2),
    purpose: text(a.purpose, LIMITS.long, 2, true),
    dataSubjects: [...new Set(a.dataSubjects)],
    dataCategories: textList(a.dataCategories, LIMITS.listItems, LIMITS.short),
    sensitive: [...new Set(a.sensitive)],
    lawfulBasis: a.lawfulBasis,
    retention: text(a.retention, LIMITS.long, 2, true),
    storage: textList(a.storage, LIMITS.listItems, LIMITS.short),
  };
}

export type SupplierInput<Ref extends string> = {
  name: string;
  service: string;
  country: string;
  activityIds: Ref[];
  learnerScope: LearnerScope;
  hasDpa: boolean;
};

/** The stored form of a supplier. The caller checks the linked activities belong to the school. */
export function cleanSupplier<Ref extends string>(s: SupplierInput<Ref>) {
  return {
    name: text(s.name, LIMITS.short, 2),
    service: text(s.service, LIMITS.short, 2),
    country: text(s.country, 60, 2),
    activityIds: [...new Set(s.activityIds)],
    learnerScope: s.learnerScope,
    hasDpa: s.hasDpa,
  };
}

export function cleanMeasure(m: { risk: string; safeguard: string }) {
  return {
    risk: text(m.risk, LIMITS.long, 2, true),
    safeguard: text(m.safeguard, LIMITS.long, 2, true),
  };
}

export type ProfileInput = {
  name?: string;
  county?: string;
  postalAddress?: string;
  phone?: string;
  email?: string;
  legalEstablishment?: LegalEstablishment;
  learnerCount?: number;
  staffCount?: number;
  turnoverBand?: TurnoverBand;
};

type Profile = Pick<
  Doc<"schools">,
  | "name"
  | "county"
  | "postalAddress"
  | "phone"
  | "email"
  | "legalEstablishment"
  | "learnerCount"
  | "staffCount"
  | "turnoverBand"
>;

const count = (n: number, label: string) => {
  if (!Number.isInteger(n) || n < 0 || n > 100_000)
    fail("invalid", `${label} must be a whole number.`);
  return n;
};

/**
 * The profile fields that change. Only fields that were sent are touched; an
 * empty optional text field ("") clears it; fields equal to `current` are dropped.
 */
export function profileChanges(
  f: ProfileInput,
  current: Partial<Profile>,
): Partial<Profile> {
  const changes: Partial<Profile> = {};
  if (f.name !== undefined) changes.name = text(f.name, LIMITS.short, 2);
  if (f.county !== undefined) {
    if (!isCounty(f.county)) fail("invalid", "Choose a county.");
    changes.county = f.county;
  }
  if (f.postalAddress !== undefined)
    changes.postalAddress = optionalText(f.postalAddress, LIMITS.short);
  if (f.phone !== undefined)
    changes.phone = f.phone.trim()
      ? (normaliseKenyanNumber(f.phone) ??
        fail(
          "invalid",
          "Enter a Kenyan phone number, for example 020 123 4567.",
        ))
      : undefined;
  if (f.email !== undefined)
    changes.email = f.email.trim() ? normaliseEmail(f.email) : undefined;
  if (f.legalEstablishment !== undefined)
    changes.legalEstablishment = f.legalEstablishment;
  if (f.learnerCount !== undefined)
    changes.learnerCount = count(f.learnerCount, "Learners");
  if (f.staffCount !== undefined)
    changes.staffCount = count(f.staffCount, "Staff");
  if (f.turnoverBand !== undefined) changes.turnoverBand = f.turnoverBand;
  return Object.fromEntries(
    Object.entries(changes).filter(
      ([k, val]) => current[k as keyof Profile] !== val,
    ),
  ) as Partial<Profile>;
}

/** A new school and its first owner (schools.create). */
export function cleanNewSchool(a: {
  name: string;
  county: string;
  yourName: string;
}) {
  if (!isCounty(a.county)) fail("invalid", "Choose a county.");
  return {
    name: text(a.name, LIMITS.short, 2),
    county: a.county,
    yourName: text(a.yourName, LIMITS.short, 2),
  };
}

const DAY = 86_400_000;

/**
 * The ODPC certificate number and expiry date. Both or neither: a number
 * without an expiry cannot be reminded about. An expiry may be in the past
 * (an expired registration is what the reminder is for), within reason.
 */
export function cleanRegistration(
  certificate: string,
  expiresAt: number | undefined,
  now: number,
): { certificate?: string; expiresAt?: number } {
  const number = optionalText(certificate, 40);
  if (!number && expiresAt === undefined) return {};
  if (!number) fail("invalid", "Add the certificate number.");
  if (expiresAt === undefined || !Number.isFinite(expiresAt))
    fail("invalid", "Add the expiry date on the certificate.");
  if (expiresAt < now - 366 * DAY || expiresAt > now + 6 * 366 * DAY)
    fail("invalid", "Check the expiry date on the certificate.");
  return { certificate: number, expiresAt: Math.round(expiresAt) };
}
