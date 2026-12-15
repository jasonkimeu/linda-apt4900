import { describe, expect, it } from "vitest";
import {
  auditMac,
  canonicalJson,
  encodeAudit,
  GENESIS,
  payloadMac,
  schoolKey,
  START,
  verifyPage,
  type ChainEvent,
} from "./audit";

const KEY = btoa(
  String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i + 1)),
);
const dec = new TextDecoder();

async function chain(n: number, schoolId = "s1") {
  const key = await schoolKey(KEY, schoolId);
  const events: ChainEvent[] = [];
  let prevMac = GENESIS;
  for (let seq = 1; seq <= n; seq++) {
    const e = {
      keyId: "k1",
      seq,
      at: 1_000 + seq,
      actor: "m1",
      action: "x.done",
      entityType: "x",
      entityId: `e${seq}`,
      payloadHash: "h",
    };
    const mac = await auditMac(key, { ...e, prevMac });
    events.push({ ...e, mac });
    prevMac = mac;
  }
  return {
    key,
    events,
    keyFor: async (id: string) => (id === "k1" ? key : null),
  };
}

const base = {
  keyId: "k1",
  prevMac: "p",
  seq: 1,
  at: 1,
  actor: "ab",
  action: "c",
  entityType: "t",
  entityId: "i",
  payloadHash: "h",
};

describe("encodeAudit", () => {
  it("length-prefixes fields so different splits never collide", () => {
    const shifted = { ...base, actor: "a", action: "bc" };
    expect(dec.decode(encodeAudit(base))).not.toBe(
      dec.decode(encodeAudit(shifted)),
    );
  });
  it("binds the format version and the key id", () => {
    const text = dec.decode(encodeAudit(base));
    expect(text.startsWith("14:linda-audit-v1|2:k1|")).toBe(true);
  });
});

describe("canonicalJson and payloadMac", () => {
  it("sorts keys and drops undefined values", () => {
    expect(canonicalJson({ b: 1, a: [2, { d: undefined, c: "x" }] })).toBe(
      '{"a":[2,{"c":"x"}],"b":1}',
    );
  });
  it("keys the payload digest, so a phone number cannot be guessed from it", async () => {
    const payload = { phone: "+254712345678" };
    const a = await payloadMac(await schoolKey(KEY, "s1"), payload);
    const b = await payloadMac(await schoolKey(KEY, "s2"), payload);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
    const plain = [
      ...new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(canonicalJson(payload)),
        ),
      ),
    ]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
    expect(a).not.toBe(plain);
  });
});

describe("verifyPage", () => {
  it("accepts an intact chain and returns where it ended", async () => {
    const { events, keyFor } = await chain(5);
    expect(await verifyPage(keyFor, events)).toEqual({
      cursor: { prevMac: events[4]!.mac, nextSeq: 6 },
    });
  });
  it("continues across pages", async () => {
    const { events, keyFor } = await chain(6);
    const first = await verifyPage(keyFor, events.slice(0, 3), START);
    expect("cursor" in first).toBe(true);
    if (!("cursor" in first)) return;
    expect(await verifyPage(keyFor, events.slice(3), first.cursor)).toEqual({
      cursor: { prevMac: events[5]!.mac, nextSeq: 7 },
    });
  });
  it("detects an edited event", async () => {
    const { events, keyFor } = await chain(5);
    events[2] = { ...events[2]!, action: "x.undone" };
    expect(await verifyPage(keyFor, events)).toEqual({ brokenAt: 3 });
  });
  it("detects a deleted event", async () => {
    const { events, keyFor } = await chain(5);
    events.splice(1, 1);
    expect(await verifyPage(keyFor, events)).toEqual({ brokenAt: 2 });
  });
  it("detects a changed key id", async () => {
    const { events, key } = await chain(3);
    events[1] = { ...events[1]!, keyId: "k2" };
    expect(await verifyPage(async () => key, events)).toEqual({ brokenAt: 2 });
  });
  it("fails on an unknown key or another school's key", async () => {
    const { events } = await chain(3, "s1");
    expect(await verifyPage(async () => null, events)).toEqual({ brokenAt: 1 });
    const other = await schoolKey(KEY, "s2");
    expect(await verifyPage(async () => other, events)).toEqual({
      brokenAt: 1,
    });
  });
  it("refuses short master keys", async () => {
    await expect(schoolKey(btoa("short"), "s1")).rejects.toThrow();
  });
});
