/**
 * appendAudit(): the one way to write an audit event. Call it inside the same
 * mutation that makes the change, so the change and its event commit (or
 * fail) together. Convex serialises concurrent writers per school through the
 * single `auditState` row.
 *
 * Keys: AUDIT_KEY (base64, 32+ bytes) with AUDIT_KEY_ID signs new events. On
 * rotation, keep each retired key as AUDIT_KEY_<ID> (for example
 * AUDIT_KEY_PROD_K1 for "prod-k1") so older events still verify.
 */
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { auditMac, GENESIS, payloadMac, schoolKey } from "./audit";

const KEY_ID = /^[a-z0-9-]{1,32}$/;

/** Lower-case letters, digits and hyphens only, so a retired key is always findable as AUDIT_KEY_<ID>. */
export function currentKeyId(): string {
  const id = process.env.AUDIT_KEY_ID ?? "k1";
  if (!KEY_ID.test(id))
    throw new Error(
      "AUDIT_KEY_ID must use lower-case letters, digits and hyphens only.",
    );
  return id;
}

function masterKey(keyId: string): string | undefined {
  if (keyId === currentKeyId()) return process.env.AUDIT_KEY;
  if (!KEY_ID.test(keyId)) return undefined;
  return process.env[`AUDIT_KEY_${keyId.toUpperCase().replace(/-/g, "_")}`];
}

/** School keys by keyId, each derived and imported once. */
export function keyResolver(schoolId: string) {
  const cache = new Map<string, Promise<CryptoKey | null>>();
  return (keyId: string) => {
    let key = cache.get(keyId);
    if (!key) {
      const master = masterKey(keyId);
      key = master ? schoolKey(master, schoolId) : Promise.resolve(null);
      cache.set(keyId, key);
    }
    return key;
  };
}

export type AuditInput = {
  schoolId: Id<"schools">;
  /** Membership id, "system" or "parent:<guardianId>". Never a name. */
  actor: string;
  /** Dotted verb, for example "activity.created". */
  action: string;
  entityType: string;
  entityId: string;
  /** Digested with the school key and never stored: may describe the change in full. */
  payload?: unknown;
};

export async function appendAudit(
  ctx: MutationCtx,
  input: AuditInput,
): Promise<number> {
  const keyId = currentKeyId();
  const key = await keyResolver(input.schoolId)(keyId);
  if (!key) throw new Error("AUDIT_KEY is not set on this deployment.");

  const state = await ctx.db
    .query("auditState")
    .withIndex("by_school", (q) => q.eq("schoolId", input.schoolId))
    .unique();
  const seq = (state?.seq ?? 0) + 1;
  const at = Date.now();
  const payloadHash = await payloadMac(key, input.payload);
  const mac = await auditMac(key, {
    keyId,
    prevMac: state?.mac ?? GENESIS,
    seq,
    at,
    actor: input.actor,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    payloadHash,
  });

  await ctx.db.insert("auditEvents", {
    schoolId: input.schoolId,
    seq,
    at,
    actor: input.actor,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    payloadHash,
    mac,
    keyId,
  });
  if (state) await ctx.db.patch(state._id, { seq, mac, keyId });
  else
    await ctx.db.insert("auditState", {
      schoolId: input.schoolId,
      seq,
      mac,
      keyId,
    });
  return seq;
}
