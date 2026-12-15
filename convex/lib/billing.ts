/**
 * Billing (docs/ARCHITECTURE.md §6.7, ADR-8): self-serve plans paid by M-Pesa
 * STK Push, activated only after STK Push Query confirms the payment. Pure
 * logic shared by Convex functions, the demo and tests; the Daraja calls are
 * in ./daraja.
 */

/** Concierge is sold by application, not by STK Push (and exceeds M-Pesa limits). */
export const SELF_SERVE_PLANS = ["essentials", "complete"] as const;
export type SelfServePlan = (typeof SELF_SERVE_PLANS)[number];
export const BILLINGS = ["annual", "termly"] as const;
export type Billing = (typeof BILLINGS)[number];

/** Published prices in KES (docs/OFFER.md §3; app/lib/pricing.ts, checked by a test). */
export const PRICES: Record<SelfServePlan, Record<Billing, number>> = {
  essentials: { annual: 39_900, termly: 14_900 },
  complete: { annual: 94_900, termly: 34_900 },
};

export const PLAN_NAMES: Record<SelfServePlan, string> = {
  essentials: "Essentials",
  complete: "Complete",
};

/** A termly payment covers one school term, about four months. */
const MONTHS: Record<Billing, number> = { annual: 12, termly: 4 };

/** Adds calendar months, clamping to the month's last day (31 Jan + 1 → 28/29 Feb). */
export function addMonths(at: number, months: number): number {
  const d = new Date(at);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

/** A renewal paid early extends the current term rather than overlapping it. */
export function nextTerm(
  current: { termEnd: number } | null,
  billing: Billing,
  now: number,
): { termStart: number; termEnd: number } {
  const termStart = current && current.termEnd > now ? current.termEnd : now;
  return { termStart, termEnd: addMonths(termStart, MONTHS[billing]) };
}

// ------------------------------------------------------------- Daraja

/** Daraja's timestamp: YYYYMMDDHHmmss in East Africa Time. */
export function darajaTimestamp(at: number): string {
  return new Date(at + 3 * 3_600_000)
    .toISOString()
    .replace(/[-:T]/g, "")
    .slice(0, 14);
}

/** The STK password: base64(shortcode + passkey + timestamp). */
export const darajaPassword = (
  shortcode: string,
  passkey: string,
  timestamp: string,
) => btoa(`${shortcode}${passkey}${timestamp}`);

/** A Kenyan mobile that M-Pesa can prompt (07… or 01…), as +254…, or null. */
export function mpesaPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  const m = /^(?:\+?254|0)?([17]\d{8})$/.exec(digits);
  return m ? `+254${m[1]}` : null;
}

/** "+254712345678" → "+254 7•• ••• 678". */
export const maskPhone = (e164: string) =>
  `${e164.slice(0, 4)} ${e164.slice(4, 5)}•• ••• ${e164.slice(-3)}`;

/** Limits on payment prompts, so nobody can flood a phone (§11). */
export const PROMPTS_PER_PHONE_PER_DAY = 5;
export const PROMPTS_PER_SCHOOL_PER_DAY = 10;

/** "+254712345678" → "254712345678", as Daraja expects. */
export const msisdn = (e164: string) => e164.replace(/^\+/, "");

export type StkResult = {
  checkoutRequestId: string;
  ok: boolean;
  resultDesc: string;
  receipt?: string;
  amount?: number;
};

/** Reads Daraja's STK callback; null when the body is not one. */
export function parseStkCallback(body: unknown): StkResult | null {
  const cb = (body as { Body?: { stkCallback?: Record<string, unknown> } })
    ?.Body?.stkCallback;
  if (!cb || typeof cb.CheckoutRequestID !== "string") return null;
  const items =
    (cb.CallbackMetadata as { Item?: { Name?: string; Value?: unknown }[] })
      ?.Item ?? [];
  const item = (name: string) => items.find((i) => i.Name === name)?.Value;
  const receipt = item("MpesaReceiptNumber");
  const amount = item("Amount");
  return {
    checkoutRequestId: cb.CheckoutRequestID,
    ok: Number(cb.ResultCode) === 0,
    resultDesc: String(cb.ResultDesc ?? ""),
    receipt: typeof receipt === "string" ? receipt : undefined,
    amount: typeof amount === "number" ? amount : undefined,
  };
}

/** The receipt SMS, within one segment. */
export const receiptMessage = (o: {
  school: string;
  plan: SelfServePlan;
  amount: number;
  receipt: string;
  until: string;
}) =>
  `Linda: payment received for ${o.school.slice(0, 40)}. ${PLAN_NAMES[o.plan]}, KES ${o.amount.toLocaleString("en")}, M-Pesa ${o.receipt}. Active until ${o.until}.`;
