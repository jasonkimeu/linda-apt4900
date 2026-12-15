/**
 * The Consent Worker (docs/ARCHITECTURE.md §3, ADR-10). Runs only for /c/*
 * and /api/stats (`run_worker_first`); every other path is a static asset.
 * For /c/* it rate-limits by client IP, forwards the request to the Convex
 * HTTP action that renders the zero-JavaScript consent page, adds the shared
 * secret Convex checks, and sets the page's security headers (`_headers`
 * covers assets only). /api/stats is a rate-limited, read-only GET proxy.
 */
type Fetcher = { fetch(request: Request): Promise<Response> };
type RateLimit = { limit(o: { key: string }): Promise<{ success: boolean }> };

type Env = {
  ASSETS: Fetcher;
  /** For example https://<deployment>.convex.site */
  CONVEX_SITE_URL: string;
  CONSENT_PROXY_SECRET?: string;
  CONSENT_LIMITER?: RateLimit;
};

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

const page = (status: number, title: string, text: string) =>
  new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font:16px/1.5 system-ui,sans-serif;max-width:34rem;margin:0 auto;padding:24px 16px"><h1 style="font-size:1.5rem">${title}</h1><p>${text}</p></body></html>`,
    { status, headers: HEADERS },
  );

/** Same-origin proxy for the live statistics (convex/stats.ts), read-only. */
async function stats(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD")
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (env.CONSENT_LIMITER) {
    const { success } = await env.CONSENT_LIMITER.limit({ key: `stats:${ip}` });
    if (!success)
      return Response.json({ error: "rate_limited" }, { status: 429 });
  }
  try {
    const upstream = await fetch(new URL("/api/stats", env.CONVEX_SITE_URL));
    if (upstream.status >= 500) throw new Error(String(upstream.status));
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 502 });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/stats") return stats(request, env);
    if (!url.pathname.startsWith("/c/")) return env.ASSETS.fetch(request);
    if (request.method !== "GET" && request.method !== "POST")
      return page(405, "Not allowed", "Open the link from your SMS.");

    const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
    if (env.CONSENT_LIMITER) {
      const { success } = await env.CONSENT_LIMITER.limit({ key: ip });
      if (!success)
        return page(
          429,
          "Please wait a minute",
          "Too many attempts from this connection. Try again in a minute. Tafadhali subiri dakika moja.",
        );
    }

    const headers = new Headers({
      "X-Linda-Proxy": env.CONSENT_PROXY_SECRET ?? "",
    });
    const type = request.headers.get("Content-Type");
    if (type) headers.set("Content-Type", type);
    const body = request.method === "POST" ? await request.text() : "";
    if (body.length > 4000)
      return page(413, "Too much data", "Open the link from your SMS again.");
    let upstream: Response;
    try {
      upstream = await fetch(new URL(url.pathname, env.CONVEX_SITE_URL), {
        method: request.method,
        headers,
        body: request.method === "POST" ? body : undefined,
        redirect: "manual",
      });
    } catch {
      return page(
        502,
        "Linda is unavailable",
        "Please try again in a few minutes. Your earlier answers are safe.",
      );
    }
    if (upstream.status >= 500)
      return page(
        502,
        "Linda is unavailable",
        "Please try again in a few minutes. Your earlier answers are safe.",
      );
    return new Response(upstream.body, {
      status: upstream.status,
      headers: HEADERS,
    });
  },
};
