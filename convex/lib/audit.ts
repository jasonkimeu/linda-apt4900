/**
 * Keyed, tamper-evident audit chain (docs/ARCHITECTURE.md §7), format v1.
 *
 *   mac_n = HMAC-SHA-256(K_school(keyId_n), encode("linda-audit-v1", keyId_n,
 *             mac_{n-1}, seq_n, at_n, actor_n, action_n, entityType_n,
 *             entityId_n, payloadMac_n))
 *   payloadMac_n = HMAC-SHA-256(K_school, "payload|" + canonicalJson(payload))
 *
 * K_school = HMAC-SHA-256(K_master(keyId), "linda-audit-v1:" + schoolId). The
 * master keys live only in the backend's environment, so someone who can edit
 * the database but not read them cannot forge a chain or test guesses
 * against a payload MAC (a phone number's plain hash could be brute-forced).
 * `keyId` is inside the MAC, so old events still verify after rotation.
 * Pure Web Crypto: runs in Convex functions, the browser and tests.
 */

const enc = new TextEncoder();

export const FORMAT = "linda-audit-v1";
export const GENESIS = "genesis";

/** Byte arrays backed by a plain ArrayBuffer, as Web Crypto requires. */
type Bytes = Uint8Array<ArrayBuffer>;

export type AuditFields = {
  keyId: string;
  prevMac: string;
  seq: number;
  at: number;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  payloadHash: string;
};

/** Length-prefixed canonical encoding: no two field lists encode the same. */
export function encodeAudit(f: AuditFields): Bytes {
  const parts = [
    FORMAT,
    f.keyId,
    f.prevMac,
    String(f.seq),
    String(f.at),
    f.actor,
    f.action,
    f.entityType,
    f.entityId,
    f.payloadHash,
  ];
  return enc.encode(parts.map((p) => `${enc.encode(p).length}:${p}`).join("|"));
}

const hex = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

function fromBase64(b64: string): Bytes {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const importHmac = (raw: Bytes) =>
  crypto.subtle.importKey(
    "raw",
    raw,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

/** The per-school signing key, imported once and reused for many events. */
export async function schoolKey(
  masterB64: string,
  schoolId: string,
): Promise<CryptoKey> {
  const master = fromBase64(masterB64);
  if (master.length < 32)
    throw new Error("Audit keys must be at least 32 bytes (base64).");
  const derived = await crypto.subtle.sign(
    "HMAC",
    await importHmac(master),
    enc.encode(`${FORMAT}:${schoolId}`),
  );
  return importHmac(new Uint8Array(derived));
}

export async function auditMac(
  key: CryptoKey,
  fields: AuditFields,
): Promise<string> {
  return hex(await crypto.subtle.sign("HMAC", key, encodeAudit(fields)));
}

/** Keyed digest of an event's payload: comparable, but not reversible by guessing. */
export async function payloadMac(
  key: CryptoKey,
  payload: unknown,
): Promise<string> {
  return hex(
    await crypto.subtle.sign(
      "HMAC",
      key,
      enc.encode(`payload|${canonicalJson(payload ?? null)}`),
    ),
  );
}

/** Deterministic JSON (sorted keys) so equal payloads digest equally. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object")
    return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(",")}}`;
}

export type ChainEvent = Omit<AuditFields, "prevMac"> & { mac: string };

/** Where verification has reached; pass it back in to continue with the next page. */
export type ChainCursor = { prevMac: string; nextSeq: number };
export const START: ChainCursor = { prevMac: GENESIS, nextSeq: 1 };

/**
 * Verifies one page of events in sequence order, continuing from `cursor`.
 * `keyFor` returns the school key for an event's keyId (or null if that key
 * is unknown). Returns the first failing sequence number (a gap, an edit, a
 * deletion or an unknown key), or the cursor to continue from.
 */
export async function verifyPage(
  keyFor: (keyId: string) => Promise<CryptoKey | null>,
  events: ChainEvent[],
  cursor: ChainCursor = START,
): Promise<{ brokenAt: number } | { cursor: ChainCursor }> {
  let { prevMac, nextSeq } = cursor;
  for (const e of events) {
    if (e.seq !== nextSeq) return { brokenAt: nextSeq };
    const key = await keyFor(e.keyId);
    if (!key || (await auditMac(key, { ...e, prevMac })) !== e.mac)
      return { brokenAt: e.seq };
    prevMac = e.mac;
    nextSeq += 1;
  }
  return { cursor: { prevMac, nextSeq } };
}
