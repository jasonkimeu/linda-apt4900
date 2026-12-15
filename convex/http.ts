/**
 * HTTP endpoints (docs/ARCHITECTURE.md §6.2, §11):
 *
 * - POST /sms/inbound/<AT_WEBHOOK_SECRET>   Africa's Talking incoming SMS
 * - POST /sms/delivery/<AT_WEBHOOK_SECRET>  Africa's Talking delivery reports
 * - GET|POST /c/<token>                     the parent consent page, reached
 *   through the Consent Worker, which adds the X-Linda-Proxy header
 * - GET /api/stats                         school-level statistics for the
 *   school named by STATS_SCHOOL_ID (convex/stats.ts), the backend demo
 * - POST /pay/callback/<DARAJA_CALLBACK_SECRET>  M-Pesa STK results; recorded
 *   only, then confirmed with STK Push Query before anything is activated
 *
 * Africa's Talking callbacks are unsigned, so they carry a long random path
 * secret, are idempotent on the message id, and only act when the sender's
 * phone matches the guardian and an open reference code.
 */
import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { httpAction, type ActionCtx } from "./_generated/server";
import {
  readForm,
  renderConsentPage,
  renderNotFound,
  renderThanks,
} from "./lib/consentPage";
import { parseStkCallback } from "./lib/billing";
import { hashToken } from "./lib/sms";
import { safeEqual, sendSms } from "./lib/smsProvider";

const http = httpRouter();

/** The secret path segment, or null when webhooks are not configured. */
function webhookSecretOk(request: Request, prefix: string): boolean {
  const secret = process.env.AT_WEBHOOK_SECRET;
  if (!secret || secret.length < 32) return false;
  const given = new URL(request.url).pathname.slice(prefix.length);
  return safeEqual(given, secret);
}

const ok = () => new Response(null, { status: 200 });
const notFound = () => new Response("Not found", { status: 404 });

http.route({
  pathPrefix: "/pay/callback/",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.DARAJA_CALLBACK_SECRET;
    const given = new URL(request.url).pathname.slice("/pay/callback/".length);
    if (!secret || secret.length < 32 || !safeEqual(given, secret))
      return notFound();
    let body: unknown = null;
    try {
      body = await request.json();
    } catch {
      // Not JSON: acknowledged and ignored.
    }
    const r = parseStkCallback(body);
    if (
      r &&
      (await ctx.runMutation(internal.billing.recordCallback, {
        checkoutRequestId: r.checkoutRequestId,
        receipt: r.ok ? r.receipt : undefined,
      }))
    )
      await ctx.scheduler.runAfter(0, internal.billing.confirm, {
        checkoutRequestId: r.checkoutRequestId,
      });
    return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }),
});

http.route({
  pathPrefix: "/sms/inbound/",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if (!webhookSecretOk(request, "/sms/inbound/")) return notFound();
    const form = new URLSearchParams(await request.text());
    const from = form.get("from") ?? "";
    const text = form.get("text") ?? "";
    const id = form.get("id") ?? "";
    if (!from || !id) return ok();
    const reply = await ctx.runMutation(internal.consent.receiveSms, {
      from,
      text,
      providerMessageId: id,
    });
    if (reply?.schoolId) {
      const res = await sendSms(reply.phone, reply.body);
      await ctx.runMutation(internal.campaigns.recordOutbound, {
        schoolId: reply.schoolId,
        requestId: reply.requestId,
        phone: reply.phone,
        body: reply.body,
        status: res.status,
        providerMessageId:
          res.status === "failed" ? undefined : res.providerMessageId,
        costKes: res.status === "sent" ? res.costKes : undefined,
        kind: "reply",
      });
    }
    return ok();
  }),
});

http.route({
  pathPrefix: "/sms/delivery/",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if (!webhookSecretOk(request, "/sms/delivery/")) return notFound();
    const form = new URLSearchParams(await request.text());
    const id = form.get("id");
    const status = form.get("status");
    if (id && status)
      await ctx.runMutation(internal.consent.deliveryReport, {
        providerMessageId: id,
        status,
      });
    return ok();
  }),
});

// ------------------------------------------------------------ Consent page

const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

const html = (body: string, status = 200) =>
  new Response(body, { status, headers: PAGE_HEADERS });

/**
 * Only the Consent Worker may call these routes. Fails closed: a deployment
 * without CONSENT_PROXY_SECRET refuses, unless ALLOW_DIRECT_CONSENT=1 (tests).
 */
function fromProxy(request: Request): boolean {
  const secret = process.env.CONSENT_PROXY_SECRET;
  if (!secret) return process.env.ALLOW_DIRECT_CONSENT === "1";
  return safeEqual(request.headers.get("X-Linda-Proxy") ?? "", secret);
}

async function tokenHashOf(request: Request): Promise<string | null> {
  const token = new URL(request.url).pathname.slice("/c/".length);
  return /^[A-Za-z0-9_-]{22}$/.test(token) ? await hashToken(token) : null;
}

async function page(ctx: ActionCtx, tokenHash: string) {
  return await ctx.runQuery(internal.consent.pageContext, { tokenHash });
}

http.route({
  pathPrefix: "/c/",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    if (!fromProxy(request)) return new Response("Forbidden", { status: 403 });
    const hash = await tokenHashOf(request);
    const model = hash ? await page(ctx, hash) : null;
    return model ? html(renderConsentPage(model)) : html(renderNotFound(), 404);
  }),
});

http.route({
  pathPrefix: "/c/",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    if (!fromProxy(request)) return new Response("Forbidden", { status: 403 });
    const hash = await tokenHashOf(request);
    const model = hash ? await page(ctx, hash) : null;
    if (!hash || !model) return html(renderNotFound(), 404);
    const body = await request.text();
    if (body.length > 4000) return html(renderNotFound(), 413);
    const ids = model.purposes.map((p) => p.id as string);
    const form = readForm(new URLSearchParams(body), ids);
    const answers = form.withdraw
      ? model.purposes.map((p) => ({
          purposeId: p.id,
          decision: "withdrawn" as const,
        }))
      : form.answers.map((a) => ({
          purposeId: a.purposeId as Id<"purposes">,
          decision: a.decision,
        }));
    const result = await ctx.runMutation(internal.consent.answerByLink, {
      tokenHash: hash,
      answers,
    });
    const after = await page(ctx, hash);
    return after && result.ok
      ? html(renderThanks(after, result.written))
      : html(renderNotFound(), 404);
  }),
});

http.route({
  path: "/api/stats",
  method: "GET",
  handler: httpAction(async (ctx) => {
    const schoolId = process.env.STATS_SCHOOL_ID;
    const stats = schoolId
      ? await ctx.runQuery(internal.stats.forSchool, {
          schoolId,
          now: Date.now(),
        })
      : null;
    return new Response(
      JSON.stringify(stats ?? { error: "not_found" }, null, 2),
      {
        status: stats ? 200 : 404,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "Access-Control-Allow-Origin": "*",
        },
      },
    );
  }),
});

export default http;
