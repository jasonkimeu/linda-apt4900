import { v } from "convex/values";
import { BILLINGS, SELF_SERVE_PLANS } from "./lib/billing";
import { BREACH_KINDS } from "./lib/breach";
import { REQUEST_TYPES } from "./lib/deadlines";
import { ANSWERS } from "./lib/healthCheck";
import {
  DATA_SUBJECTS,
  LAWFUL_BASES,
  LEARNER_SCOPES,
  LEGAL_ESTABLISHMENTS,
  ROLES,
  SENSITIVE,
  TURNOVER_BANDS,
} from "./lib/inventory";
import { LEAD_KINDS, LEARNER_BANDS, PLANS } from "./lib/leads";
import { DOCUMENT_KINDS } from "./lib/policies";
import { REQUEST_CHANNELS, REQUEST_STATUSES } from "./lib/requests";

/** A union validator from a readonly list of string literals. */
const literals = <T extends string>(values: readonly [T, ...T[]]) =>
  v.union(...values.map((x) => v.literal(x)));

export const leadKind = literals(LEAD_KINDS);
export const plan = literals(PLANS);
export const learnerBand = literals(LEARNER_BANDS);
export const answer = literals(ANSWERS);
export const role = literals(ROLES);
export const lawfulBasis = literals(LAWFUL_BASES);
export const dataSubject = literals(DATA_SUBJECTS);
export const sensitive = literals(SENSITIVE);
export const turnoverBand = literals(TURNOVER_BANDS);
export const legalEstablishment = literals(LEGAL_ESTABLISHMENTS);
export const learnerScope = literals(LEARNER_SCOPES);
export const breachKind = literals(BREACH_KINDS);
export const requestType = literals(REQUEST_TYPES);
export const requestChannel = literals(REQUEST_CHANNELS);
export const requestStatus = literals(REQUEST_STATUSES);
export const selfServePlan = literals(SELF_SERVE_PLANS);
export const billing = literals(BILLINGS);

export const consentDecision = v.union(
  v.literal("granted"),
  v.literal("refused"),
  v.literal("withdrawn"),
);
export const channel = v.union(
  v.literal("link"),
  v.literal("sms"),
  v.literal("staff"),
);
export const documentKind = literals(DOCUMENT_KINDS);
