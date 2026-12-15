/**
 * Consent by SMS (docs/ARCHITECTURE.md §6.2): reference codes, consent-link
 * tokens and the reply parser. Pure functions, shared by Convex functions
 * and tests.
 *
 * Reply grammar (case-insensitive, tolerant of extra spaces, commas and a
 * missing space between number and answer):
 *   LINDA <REF> <n> <YES|NO|Y|N|NDIO|HAPANA> [<n> <answer> ...]
 *   LINDA <REF> ALL <YES|NO|...>
 *   LINDA <REF> ONDOA | WITHDRAW          (withdraw everything)
 * The LINDA keyword routes the message on the shared shortcode; it is
 * optional here because some gateways strip it. "STOP" is never used: carriers
 * treat it as a bulk-SMS opt-out.
 */

/** Crockford base32: no I, L, O or U, so codes read unambiguously aloud and on screen. */
export const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const REF_LENGTH = 6;

/** A random reference code from a cryptographically secure generator (use only in actions). */
export function newRefCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(REF_LENGTH));
  return [...bytes].map((b) => CROCKFORD[b & 31]).join("");
}

/** Accepts the look-alikes people type: O→0, I/L→1, lower case. */
export function normaliseRef(input: string): string | null {
  const s = input.toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== REF_LENGTH) return null;
  for (const ch of s) if (!CROCKFORD.includes(ch)) return null;
  return s;
}

/** A 128-bit consent-link token, base64url (use only in actions). */
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Tokens are stored only as SHA-256 hashes, so a database read cannot be replayed as a link. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** The reference code at the start of a reply (after the optional LINDA keyword). */
export function refOf(text: string): string | null {
  const words = text
    .toUpperCase()
    .split(/[\s.,;:!?()-]+/)
    .filter(Boolean);
  if (words[0] === "LINDA") words.shift();
  // "7KQ4MX1YES": the code is the first six characters.
  return words[0] ? normaliseRef(words[0].slice(0, REF_LENGTH)) : null;
}

/** The reminder and resend SMS: reply instructions only (the link token is never stored). */
export function reminderMessage(o: {
  school: string;
  child: string;
  ref: string;
  purposes: string[];
}): string {
  const school = clip(o.school, SMS_SCHOOL_MAX);
  const child = clipChild(o.child);
  const items = o.purposes.map((p, i) => `${i + 1} ${p}`).join(". ");
  const reply =
    o.purposes.length === 1
      ? `Reply LINDA ${o.ref} YES or LINDA ${o.ref} NO`
      : `Reply e.g. LINDA ${o.ref} 1 YES 2 NO`;
  return toGsm(
    `Reminder: ${school} asks your consent for ${child}: ${items}. ${reply}. Or use the link in our first message.`,
  );
}

/** Sent when a reply from a known parent cannot be read. */
export function helpMessage(ref: string, items: number): string {
  return items === 1
    ? `Sorry, we could not read your reply. Reply LINDA ${ref} YES or LINDA ${ref} NO. To withdraw reply LINDA ${ref} ONDOA.`
    : `Sorry, we could not read your reply. Reply e.g. LINDA ${ref} 1 YES 2 NO, or LINDA ${ref} ALL YES. To withdraw reply LINDA ${ref} ONDOA.`;
}

export type Answer = "granted" | "refused";

export type ParsedReply =
  | {
      ok: true;
      ref: string;
      kind: "answers";
      answers: { item: number; answer: Answer }[];
    }
  | { ok: true; ref: string; kind: "all"; answer: Answer }
  | { ok: true; ref: string; kind: "withdraw" }
  | { ok: false; reason: "no_ref" | "no_answer" | "conflicting" | "bad_item" };

const YES = new Set(["YES", "Y", "NDIO", "NDIYO"]);
const NO = new Set(["NO", "N", "HAPANA", "LA"]);
const WITHDRAW = new Set(["ONDOA", "WITHDRAW", "TOA"]);

function answerOf(word: string): Answer | null {
  if (YES.has(word)) return "granted";
  if (NO.has(word)) return "refused";
  return null;
}

/**
 * Parses one inbound SMS. `items` is how many purposes the request asked
 * about, so "3 YES" on a two-purpose request is rejected rather than ignored.
 */
export function parseReply(text: string, items: number): ParsedReply {
  const words = text
    .toUpperCase()
    .replace(/[-.,;:!?()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words[0] === "LINDA") words.shift();
  // "7KQ4MX1YES": the code is the first six characters, as refOf reads it.
  const first = words[0];
  if (
    first &&
    first.length > REF_LENGTH &&
    normaliseRef(first.slice(0, REF_LENGTH))
  )
    words.splice(0, 1, first.slice(0, REF_LENGTH), first.slice(REF_LENGTH));
  const ref = words[0] ? normaliseRef(words[0]) : null;
  if (!ref) return { ok: false, reason: "no_ref" };
  // After the reference code, "1YES" means "1 YES".
  const rest = words.slice(1).flatMap((w) => w.split(/(\d+)/).filter(Boolean));
  if (rest.length === 0) return { ok: false, reason: "no_answer" };

  // Withdrawal and ALL must stand alone: "ALL YES 1 NO" or "ONDOA 1 YES"
  // mixes two intentions, so the parent is asked again rather than guessed.
  if (WITHDRAW.has(rest[0]!))
    return rest.length === 1
      ? { ok: true, ref, kind: "withdraw" }
      : { ok: false, reason: "conflicting" };
  if (rest[0] === "ALL") {
    const a = rest[1] ? answerOf(rest[1]) : null;
    if (!a) return { ok: false, reason: "no_answer" };
    return rest.length === 2
      ? { ok: true, ref, kind: "all", answer: a }
      : { ok: false, reason: "conflicting" };
  }

  const answers = new Map<number, Answer>();
  for (let i = 0; i < rest.length; i++) {
    const n = Number(rest[i]);
    if (!Number.isInteger(n)) {
      // A bare YES/NO on a one-purpose request means item 1.
      const a = answerOf(rest[i]!);
      if (a && items === 1 && rest.length === 1)
        return { ok: true, ref, kind: "all", answer: a };
      return { ok: false, reason: "no_answer" };
    }
    const a = rest[i + 1] ? answerOf(rest[i + 1]!) : null;
    if (!a) return { ok: false, reason: "no_answer" };
    if (n < 1 || n > items) return { ok: false, reason: "bad_item" };
    if (answers.has(n) && answers.get(n) !== a)
      return { ok: false, reason: "conflicting" };
    answers.set(n, a);
    i += 1;
  }
  if (answers.size === 0) return { ok: false, reason: "no_answer" };
  return {
    ok: true,
    ref,
    kind: "answers",
    answers: [...answers]
      .sort(([a], [b]) => a - b)
      .map(([item, answer]) => ({ item, answer })),
  };
}

/** The decision recorded for each purpose when guardians disagree: any refusal wins (most protective). */
export function mostProtective(
  decisions: ("granted" | "refused" | "withdrawn")[],
): "granted" | "refused" | null {
  if (decisions.length === 0) return null;
  return decisions.every((d) => d === "granted") ? "granted" : "refused";
}

/** Shortens at a word boundary, so long names never push an SMS into a third segment. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf("-"));
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[ ,.;:-]+$/, "")}.`;
}
/** In SMS: school names up to 40 characters, a child's name up to 24. */
/** "Christabel-Wanjiru Achieng N." → "Christabel-Wanjiru N.": the last initial is kept. */
export function clipChild(name: string): string {
  if (name.length <= SMS_CHILD_MAX) return name;
  const initial = / [A-Z]\.$/.exec(name)?.[0] ?? "";
  return (
    clip(
      name.slice(0, name.length - initial.length),
      SMS_CHILD_MAX - initial.length,
    ).replace(/\.$/, "") + initial
  );
}
export const SMS_SCHOOL_MAX = 40;
export const SMS_CHILD_MAX = 24;

/**
 * The consent request SMS. Kept within two GSM-7 segments (306 characters):
 * the child's first name and last initial only, numbered purposes, the reply
 * format and the link.
 */
export function requestMessage(o: {
  school: string;
  child: string;
  ref: string;
  purposes: string[];
  link: string;
}): string {
  const school = clip(o.school, SMS_SCHOOL_MAX);
  const child = clipChild(o.child);
  const items = o.purposes.map((p, i) => `${i + 1} ${p}`).join(". ");
  const reply =
    o.purposes.length === 1
      ? `Reply LINDA ${o.ref} YES or LINDA ${o.ref} NO`
      : `Reply e.g. LINDA ${o.ref} 1 YES 2 NO`;
  return toGsm(
    `${school} asks your consent for ${child}: ${items}. ${reply}, or open ${o.link}`,
  );
}

export function confirmationMessage(o: {
  child: string;
  ref: string;
  summary: string;
}): string {
  return toGsm(
    `Thank you. Recorded for ${o.child}: ${o.summary}. To withdraw at any time reply LINDA ${o.ref} ONDOA.`,
  );
}

/**
 * Plain ASCII, so every message stays in the GSM-7 alphabet (160 characters
 * a segment). One curly apostrophe or accent in a school or child's name
 * would switch the whole SMS to UCS-2 (70 a segment) and treble its cost.
 */
const GSM_SWAPS: Record<number, string> = {
  0x2018: "'", // left single quote
  0x2019: "'", // right single quote, apostrophe
  0x02bc: "'",
  0x00b4: "'",
  0x201c: '"',
  0x201d: '"',
  0x2013: "-",
  0x2014: "-",
  0x2026: "...",
  // ASCII that GSM-7 lacks (`) or charges two septets for ({ } [ ] \ ^ | ~).
  0x60: "'",
  0x7b: "(",
  0x7d: ")",
  0x5b: "(",
  0x5d: ")",
  0x5c: "/",
  0x5e: "'",
  0x7c: "/",
  0x7e: "-",
};

export function toGsm(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFD")) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x300 && c <= 0x36f) continue; // accents: "é" becomes "e"
    out += GSM_SWAPS[c] ?? ((c >= 0x20 && c <= 0x7e) || c === 10 ? ch : "?");
  }
  return out;
}

/** GSM-7 segments for a plain-ASCII message (UCS-2 messages are not sent). */
export function segments(text: string): number {
  return text.length <= 160 ? 1 : Math.ceil(text.length / 153);
}
