/**
 * Authorisation guards used by every school function (docs/ARCHITECTURE.md
 * §4, §11). The client is never trusted: each call proves who the caller is
 * (Clerk JWT) and the server looks up their role in that school.
 */
import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { ROLE_RANK, type Role } from "./inventory";

export type AppErrorCode =
  | "unauthenticated"
  | "mfa_required"
  | "forbidden"
  | "not_found"
  | "invalid"
  | "conflict"
  | "limit";

export function fail(code: AppErrorCode, message?: string): never {
  throw new ConvexError({ code, message });
}

type Ctx = QueryCtx | MutationCtx;

type Identity = NonNullable<
  Awaited<ReturnType<Ctx["auth"]["getUserIdentity"]>>
>;

/**
 * Staff accounts need a second factor. Enforced by default: the token must
 * carry Clerk's `two_factor_enabled` claim (Convex JWT template). Clerk is
 * also set to require two-step verification at every sign-in, so an account
 * with it enabled has passed it in this session. Only a development
 * deployment may set REQUIRE_MFA=0.
 */
export function checkMfa(identity: Identity) {
  if (process.env.REQUIRE_MFA !== "0" && identity.two_factor_enabled !== true)
    fail("mfa_required");
}

/** The signed-in user, with a second factor. */
export async function requireIdentity(ctx: Ctx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) fail("unauthenticated");
  checkMfa(identity);
  return identity;
}

/** The caller's active membership in a school with at least `min` role. */
export async function requireMember(
  ctx: Ctx,
  schoolId: Id<"schools">,
  min: Role,
): Promise<{ member: Doc<"memberships">; school: Doc<"schools"> }> {
  const identity = await requireIdentity(ctx);
  const member = await ctx.db
    .query("memberships")
    .withIndex("by_school_token", (q) =>
      q
        .eq("schoolId", schoolId)
        .eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();
  // Same answer for "no such school" and "not a member": nothing leaks.
  if (!member || member.status !== "active") fail("forbidden");
  if (ROLE_RANK[member.role] < ROLE_RANK[min])
    fail("forbidden", `Needs the ${min.replace("_", " ")} role.`);
  const school = await ctx.db.get(schoolId);
  if (!school) fail("not_found");
  return { member, school };
}

/** Load a school-owned row and confirm it belongs to that school. */
export async function own<
  T extends
    | "processingActivities"
    | "suppliers"
    | "securityMeasures"
    | "memberships"
    | "learners"
    | "guardians"
    | "purposes"
    | "consentCampaigns"
    | "consentRequests"
    | "breaches"
    | "requests",
>(ctx: Ctx, schoolId: Id<"schools">, id: Id<T>): Promise<Doc<T>> {
  const row = (await ctx.db.get(id)) as Doc<T> | null;
  if (
    !row ||
    (row as Doc<T> & { schoolId: Id<"schools"> }).schoolId !== schoolId
  )
    fail("not_found");
  return row;
}

// ---------------------------------------------------------------- Inputs

/**
 * Trimmed text within length limits. Spaces collapse; with `multiline`, line
 * breaks survive (at most one blank line in a row).
 */
export function text(
  value: string,
  max: number,
  min = 1,
  multiline = false,
  /** Names the field in the error, for example "The title". */
  label = "Text",
): string {
  const s = multiline
    ? value
        .split(/\r?\n/)
        .map((line) => line.replace(/[ \t]+/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : value.replace(/\s+/g, " ").trim();
  if (s.length < min || s.length > max)
    fail(
      "invalid",
      min > 0
        ? `${label} must be ${min.toLocaleString("en")} to ${max.toLocaleString("en")} characters.`
        : `${label} must be at most ${max.toLocaleString("en")} characters.`,
    );
  return s;
}

export function optionalText(
  value: string | undefined,
  max: number,
): string | undefined {
  if (value === undefined) return undefined;
  const s = value.replace(/\s+/g, " ").trim();
  if (s.length > max)
    fail("invalid", `Text must be at most ${max} characters.`);
  return s || undefined;
}

/** De-duplicated, trimmed list of short strings. */
export function textList(
  values: string[],
  maxItems: number,
  maxLen: number,
  label?: string,
): string[] {
  const out = [...new Set(values.map((v) => text(v, maxLen, 1, false, label)))];
  if (out.length > maxItems) fail("invalid", `At most ${maxItems} items.`);
  return out;
}

export function normaliseEmail(value: string): string {
  const s = value.trim().toLowerCase();
  if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s))
    fail("invalid", "Enter a valid email address.");
  return s;
}
