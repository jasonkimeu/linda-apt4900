/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as audit from "../audit.js";
import type * as billing from "../billing.js";
import type * as campaigns from "../campaigns.js";
import type * as consent from "../consent.js";
import type * as crons from "../crons.js";
import type * as documents from "../documents.js";
import type * as http from "../http.js";
import type * as incidents from "../incidents.js";
import type * as inventory from "../inventory.js";
import type * as leads from "../leads.js";
import type * as learners from "../learners.js";
import type * as lib_audit from "../lib/audit.js";
import type * as lib_auditLog from "../lib/auditLog.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_billing from "../lib/billing.js";
import type * as lib_breach from "../lib/breach.js";
import type * as lib_clean from "../lib/clean.js";
import type * as lib_consent from "../lib/consent.js";
import type * as lib_consentPage from "../lib/consentPage.js";
import type * as lib_consentWrite from "../lib/consentWrite.js";
import type * as lib_daraja from "../lib/daraja.js";
import type * as lib_deadlines from "../lib/deadlines.js";
import type * as lib_evidence from "../lib/evidence.js";
import type * as lib_healthCheck from "../lib/healthCheck.js";
import type * as lib_inventory from "../lib/inventory.js";
import type * as lib_leads from "../lib/leads.js";
import type * as lib_policies from "../lib/policies.js";
import type * as lib_purposes from "../lib/purposes.js";
import type * as lib_readiness from "../lib/readiness.js";
import type * as lib_requests from "../lib/requests.js";
import type * as lib_residency from "../lib/residency.js";
import type * as lib_roster from "../lib/roster.js";
import type * as lib_sms from "../lib/sms.js";
import type * as lib_smsProvider from "../lib/smsProvider.js";
import type * as members from "../members.js";
import type * as purposes from "../purposes.js";
import type * as readiness from "../readiness.js";
import type * as schools from "../schools.js";
import type * as stats from "../stats.js";
import type * as trust from "../trust.js";
import type * as validators from "../validators.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  audit: typeof audit;
  billing: typeof billing;
  campaigns: typeof campaigns;
  consent: typeof consent;
  crons: typeof crons;
  documents: typeof documents;
  http: typeof http;
  incidents: typeof incidents;
  inventory: typeof inventory;
  leads: typeof leads;
  learners: typeof learners;
  "lib/audit": typeof lib_audit;
  "lib/auditLog": typeof lib_auditLog;
  "lib/auth": typeof lib_auth;
  "lib/billing": typeof lib_billing;
  "lib/breach": typeof lib_breach;
  "lib/clean": typeof lib_clean;
  "lib/consent": typeof lib_consent;
  "lib/consentPage": typeof lib_consentPage;
  "lib/consentWrite": typeof lib_consentWrite;
  "lib/daraja": typeof lib_daraja;
  "lib/deadlines": typeof lib_deadlines;
  "lib/evidence": typeof lib_evidence;
  "lib/healthCheck": typeof lib_healthCheck;
  "lib/inventory": typeof lib_inventory;
  "lib/leads": typeof lib_leads;
  "lib/policies": typeof lib_policies;
  "lib/purposes": typeof lib_purposes;
  "lib/readiness": typeof lib_readiness;
  "lib/requests": typeof lib_requests;
  "lib/residency": typeof lib_residency;
  "lib/roster": typeof lib_roster;
  "lib/sms": typeof lib_sms;
  "lib/smsProvider": typeof lib_smsProvider;
  members: typeof members;
  purposes: typeof purposes;
  readiness: typeof readiness;
  schools: typeof schools;
  stats: typeof stats;
  trust: typeof trust;
  validators: typeof validators;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
