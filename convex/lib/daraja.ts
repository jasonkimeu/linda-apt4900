/**
 * M-Pesa Daraja (Safaricom) for STK Push and STK Push Query
 * (docs/ARCHITECTURE.md §6.7, ADR-8). Call only from actions.
 *
 * Environment:
 *   DARAJA_ENV              "sandbox" (default) or "production"
 *   DARAJA_CONSUMER_KEY     app consumer key
 *   DARAJA_CONSUMER_SECRET  app consumer secret
 *   DARAJA_SHORTCODE        Paybill number, or the store number for a Till
 *   DARAJA_PASSKEY          Lipa na M-Pesa Online passkey
 *   DARAJA_TILL             the Till number, for Buy Goods (omit for a Paybill)
 *   DARAJA_CALLBACK_SECRET  random path secret (32+ characters)
 *   CONVEX_SITE_URL         set by Convex; the callback base
 *   BILLING_SIMULATE        "1" on development deployments only: without
 *                           credentials, payments are simulated
 */
import { darajaPassword, darajaTimestamp, msisdn } from "./billing";

export function darajaConfigured(): boolean {
  return !!(
    process.env.DARAJA_CONSUMER_KEY &&
    process.env.DARAJA_CONSUMER_SECRET &&
    process.env.DARAJA_SHORTCODE &&
    process.env.DARAJA_PASSKEY &&
    (process.env.DARAJA_CALLBACK_SECRET?.length ?? 0) >= 32
  );
}

/** Simulation is an explicit opt-in, never the fallback for missing settings. */
export const billingSimulated = () =>
  !darajaConfigured() && process.env.BILLING_SIMULATE === "1";

const base = () =>
  process.env.DARAJA_ENV === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";

/** Reads a response body as JSON when it is JSON, never throwing on an error page. */
async function body<T>(res: Response): Promise<Partial<T>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Partial<T>;
  } catch {
    return {};
  }
}

let cached: { token: string; until: number } | null = null;

async function token(): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.token;
  const auth = btoa(
    `${process.env.DARAJA_CONSUMER_KEY}:${process.env.DARAJA_CONSUMER_SECRET}`,
  );
  const res = await fetch(
    `${base()}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${auth}` } },
  );
  const b = await body<{ access_token: string; expires_in: string }>(res);
  if (!res.ok || !b.access_token)
    throw new Error(`Daraja sign-in failed (HTTP ${res.status})`);
  // Tokens last an hour; refresh a few minutes early.
  cached = { token: b.access_token, until: Date.now() + 55 * 60_000 };
  return b.access_token;
}

function signed() {
  const shortcode = process.env.DARAJA_SHORTCODE!;
  const timestamp = darajaTimestamp(Date.now());
  return {
    BusinessShortCode: shortcode,
    Password: darajaPassword(shortcode, process.env.DARAJA_PASSKEY!, timestamp),
    Timestamp: timestamp,
  };
}

async function post<T>(
  path: string,
  payload: unknown,
): Promise<{ status: number; body: Partial<T> }> {
  const res = await fetch(`${base()}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await token()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  return { status: res.status, body: await body<T>(res) };
}

/** Sends the payment prompt to the payer's phone. */
export async function stkPush(o: {
  phone: string;
  amount: number;
  reference: string;
  description: string;
}): Promise<{ checkoutRequestId: string }> {
  const s = signed();
  const till = process.env.DARAJA_TILL;
  const r = await post<{
    ResponseCode: string;
    CheckoutRequestID: string;
    ResponseDescription: string;
    errorMessage: string;
  }>("/mpesa/stkpush/v1/processrequest", {
    ...s,
    TransactionType: till ? "CustomerBuyGoodsOnline" : "CustomerPayBillOnline",
    Amount: Math.round(o.amount),
    PartyA: msisdn(o.phone),
    PartyB: till ?? s.BusinessShortCode,
    PhoneNumber: msisdn(o.phone),
    // No "mpesa", "safaricom" or "query" in callback URLs (Daraja's rule).
    CallBackURL: `${process.env.CONVEX_SITE_URL}/pay/callback/${process.env.DARAJA_CALLBACK_SECRET}`,
    AccountReference: o.reference.slice(0, 12),
    TransactionDesc: o.description.slice(0, 13),
  });
  if (String(r.body.ResponseCode) !== "0" || !r.body.CheckoutRequestID)
    throw new Error(
      r.body.ResponseDescription ??
        r.body.errorMessage ??
        `M-Pesa did not accept the request (HTTP ${r.status})`,
    );
  return { checkoutRequestId: r.body.CheckoutRequestID };
}

/**
 * The outcome of a payment request (ADR-8: callbacks are unsigned, so never
 * trusted alone). Only Daraja's "still processing" answers count as pending;
 * any other error is unknown, never a failure, so a real payment is never
 * written off because Linda could not ask.
 */
export type StkOutcome =
  | { state: "paid" | "failed"; resultDesc: string }
  | { state: "pending" | "unknown"; resultDesc: string };

type QueryBody = {
  ResultCode: string | number;
  ResultDesc: string;
  errorCode: string;
  errorMessage: string;
};

export async function stkQuery(checkoutRequestId: string): Promise<StkOutcome> {
  let r: { status: number; body: Partial<QueryBody> };
  try {
    r = await post<QueryBody>("/mpesa/stkpushquery/v1/query", {
      ...signed(),
      CheckoutRequestID: checkoutRequestId,
    });
  } catch (err) {
    return {
      state: "unknown",
      resultDesc: err instanceof Error ? err.message : "Network error",
    };
  }
  const { ResultCode, ResultDesc, errorCode, errorMessage } = r.body;
  if (errorCode === "500.001.1001" || String(ResultCode) === "4999")
    return { state: "pending", resultDesc: errorMessage ?? ResultDesc ?? "" };
  if (ResultCode === undefined || ResultCode === null || ResultCode === "")
    return {
      state: "unknown",
      resultDesc: errorMessage ?? `HTTP ${r.status}`,
    };
  return {
    state: Number(ResultCode) === 0 ? "paid" : "failed",
    resultDesc: ResultDesc ?? "",
  };
}
