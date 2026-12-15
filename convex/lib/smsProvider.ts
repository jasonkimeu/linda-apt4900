/**
 * Outbound SMS through Africa's Talking (docs/ARCHITECTURE.md §3). Call only
 * from actions. Without AT_API_KEY (development, the demo, and production
 * until the account is set up) messages are simulated: recorded with status
 * "simulated" and never sent, so the whole flow can be tested end to end.
 *
 * Environment:
 *   AT_USERNAME  account username ("sandbox" for the sandbox)
 *   AT_API_KEY   API key
 *   AT_SENDER    optional sender ID or shortcode
 */
export type SendResult =
  | { status: "sent"; providerMessageId: string; costKes?: number }
  | { status: "simulated"; providerMessageId: string }
  | { status: "failed"; reason: string };

type AtResponse = {
  SMSMessageData?: {
    Recipients?: {
      status?: string;
      statusCode?: number;
      messageId?: string;
      cost?: string;
    }[];
  };
};

export function smsConfigured(): boolean {
  return !!process.env.AT_API_KEY && !!process.env.AT_USERNAME;
}

/** "KES 0.8000" → 0.8 */
const parseCost = (cost?: string) => {
  const n = Number(cost?.replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && cost ? n : undefined;
};

export async function sendSms(
  to: string,
  message: string,
): Promise<SendResult> {
  const username = process.env.AT_USERNAME;
  const apiKey = process.env.AT_API_KEY;
  if (!username || !apiKey)
    return {
      status: "simulated",
      providerMessageId: `sim_${crypto.randomUUID()}`,
    };
  const host =
    username === "sandbox"
      ? "https://api.sandbox.africastalking.com"
      : "https://api.africastalking.com";
  const body = new URLSearchParams({ username, to, message });
  if (process.env.AT_SENDER) body.set("from", process.env.AT_SENDER);
  try {
    const res = await fetch(`${host}/version1/messaging`, {
      method: "POST",
      headers: {
        apiKey,
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    if (!res.ok) return { status: "failed", reason: `HTTP ${res.status}` };
    const data = (await res.json()) as AtResponse;
    const r = data.SMSMessageData?.Recipients?.[0];
    // 100 Processed, 101 Sent, 102 Queued.
    if (!r?.messageId || !r.statusCode || r.statusCode > 102)
      return { status: "failed", reason: r?.status ?? "No recipient" };
    return {
      status: "sent",
      providerMessageId: r.messageId,
      costKes: parseCost(r.cost),
    };
  } catch (err) {
    return {
      status: "failed",
      reason: err instanceof Error ? err.message : "Network error",
    };
  }
}

/** Constant-time comparison for webhook secrets. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
