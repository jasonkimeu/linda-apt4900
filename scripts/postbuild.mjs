/**
 * Post-build steps (run by `bun run build`):
 *
 *  1. Give Cloudflare a real 404 page (`not_found_handling: "404-page"`).
 *  2. Generate `_headers` with a strict Content-Security-Policy whose
 *     `script-src` is pinned to the SHA-256 of every inline script we ship.
 *
 * One policy at `/*`, covering every prerendered page, the SPA shell served for
 * /app/* and the 404 page. Cloudflare *appends* matching `_headers` rules, so
 * per-page policies alongside a `/*` policy would be intersected by the browser;
 * a single rule avoids that and leaves no URL without a CSP. The build fails if
 * the policy outgrows Cloudflare's 2,000-character line limit (switch to
 * per-page rules then, as hekopay-web does).
 *
 * The Clerk and Convex origins are derived from the build's own public
 * configuration, so the policy names exact hosts rather than wildcards whenever
 * it can.
 */
import { createHash } from "node:crypto";
import { access, readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { loadEnv } from "vite";

const CLIENT_DIR = join(process.cwd(), "build", "client");
const FALLBACK = join(CLIENT_DIR, "__spa-fallback.html");
const NOT_FOUND = join(CLIENT_DIR, "404.html");
const HEADERS_FILE = join(CLIENT_DIR, "_headers");
const CSP_LIMIT = 2000;

function fail(message) {
  console.error(`postbuild: ${message}`);
  process.exit(1);
}

/* 0. Configuration guard --------------------------------------------------- */

// A production build is either an explicit demo (synthetic data, no sign-in) or
// has both public keys. Failing the build means a forgotten variable can never
// ship an unauthenticated app (docs/ARCHITECTURE.md §11). Variables are read
// with Vite's own loader, so this sees exactly what the bundle was built with
// (.env files plus real environment variables from CI or Cloudflare).
const env = loadEnv("production", process.cwd(), "VITE_");
if (
  env.VITE_DEMO !== "1" &&
  (!env.VITE_CLERK_PUBLISHABLE_KEY || !env.VITE_CONVEX_URL)
) {
  fail(
    "production build needs VITE_CLERK_PUBLISHABLE_KEY and VITE_CONVEX_URL, or VITE_DEMO=1.",
  );
}

/* 1. 404 page -------------------------------------------------------------- */

try {
  await access(FALLBACK);
} catch {
  fail(
    "expected build/client/__spa-fallback.html. React Router emits it for ssr:false " +
      "builds; without it /app/* and unknown URLs would break.",
  );
}
// The SPA shell carries the home page's <title>; give the 404 its own before
// JavaScript runs (the not-found route sets the same title after hydration).
const fallbackHtml = await readFile(FALLBACK, "utf8");
const notFoundHtml = fallbackHtml.replace(
  /<title>[^<]*<\/title>/,
  '<title>Page not found · Linda</title><meta name="robots" content="noindex"/>',
);
if (notFoundHtml === fallbackHtml) fail("could not set the 404 page title.");
await writeFile(NOT_FOUND, notFoundHtml, "utf8");

/* 2. Inline-script hashes -------------------------------------------------- */

async function collectHtml(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await collectHtml(full)));
    else if (entry.name.endsWith(".html")) found.push(full);
  }
  return found;
}

const ANY_SCRIPT_TAG = /<script[\s>]/gi;
const INLINE_SCRIPT =
  /<script(?![^>]*\ssrc\s*=)[^>]*>([\s\S]*?)<\/script\s*>/gi;
const EXTERNAL_SCRIPT = /<script[^>]*\ssrc\s*=\s*"(\/[^"]*)"[^>]*>/gi;

const hashes = new Set();
const htmlFiles = await collectHtml(CLIENT_DIR);
let totalTags = 0;
let accounted = 0;

for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  totalTags += (html.match(ANY_SCRIPT_TAG) ?? []).length;
  for (const match of html.matchAll(INLINE_SCRIPT)) {
    accounted += 1;
    // Browsers normalise CRLF to LF before hashing; a Windows build must match.
    const body = match[1].replace(/\r\n/g, "\n");
    if (body.trim() === "") continue;
    hashes.add(
      `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`,
    );
  }
  // Same-origin module scripts are allowed by 'self'.
  accounted += [...html.matchAll(EXTERNAL_SCRIPT)].length;
}

if (hashes.size === 0)
  fail("found no inline scripts to hash; the matcher is broken.");
if (accounted !== totalTags) {
  fail(
    `${totalTags} <script> tags but only ${accounted} accounted for. An unhashed ` +
      "inline script would be blocked by CSP in production.",
  );
}

/* 3. Origins from public configuration ------------------------------------- */

/**
 * Clerk publishable keys encode the Frontend API host: pk_test_<base64(host$)>.
 * Without a key (demo mode) nothing loads Clerk, so the policy allows none of it.
 */
function clerkOrigin() {
  const key = env.VITE_CLERK_PUBLISHABLE_KEY;
  if (!key) return null;
  const encoded = key.split("_").slice(2).join("_");
  const host = Buffer.from(encoded, "base64")
    .toString("utf8")
    .replace(/\$$/, "");
  if (!/^[a-z0-9.-]+$/i.test(host))
    fail(`could not decode Clerk host from key (${host}).`);
  return `https://${host}`;
}

function convexOrigins() {
  const url = env.VITE_CONVEX_URL;
  if (!url) return ["https://*.convex.cloud", "wss://*.convex.cloud"];
  const { host } = new URL(url);
  return [`https://${host}`, `wss://${host}`];
}

const CLERK_HOST = clerkOrigin();
const CLERK = CLERK_HOST ? [CLERK_HOST] : [];
const CLERK_IMG = CLERK_HOST ? ["https://img.clerk.com"] : [];
const CLERK_TELEMETRY = CLERK_HOST ? ["https://clerk-telemetry.com"] : [];
const TURNSTILE = "https://challenges.cloudflare.com";

const csp = [
  "default-src 'self'",
  ["script-src", "'self'", ...hashes, ...CLERK, TURNSTILE].join(" "),
  "worker-src 'self' blob:",
  // Motion and React write element style attributes.
  "style-src 'self' 'unsafe-inline'",
  // Fonts are self-hosted and never inlined (vite.config.ts assetsInlineLimit).
  "font-src 'self'",
  ["img-src", "'self'", "data:", "blob:", ...CLERK_IMG].join(" "),
  [
    "connect-src",
    "'self'",
    ...convexOrigins(),
    ...CLERK,
    ...CLERK_TELEMETRY,
  ].join(" "),
  ["frame-src", ...CLERK, TURNSTILE].join(" "),
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

// The bundle is the ground truth: every Convex host compiled into it must be
// allowed by connect-src, or forms and the app would fail only in production.
// (Run with `bun --no-env-file`: Bun's automatic .env.local loading would
// otherwise override .env.production here and point the CSP at the wrong host.)
const bundledHosts = new Set();
for (const entry of await readdir(join(CLIENT_DIR, "assets"))) {
  if (!entry.endsWith(".js")) continue;
  const js = await readFile(join(CLIENT_DIR, "assets", entry), "utf8");
  for (const m of js.matchAll(/https:\/\/([a-z0-9-]+\.convex\.cloud)/g))
    bundledHosts.add(m[1]);
}
for (const host of bundledHosts) {
  if (
    !csp.includes(`https://${host}`) &&
    !csp.includes("https://*.convex.cloud")
  )
    fail(`the bundle calls https://${host} but connect-src does not allow it.`);
}

if (csp.length + "  Content-Security-Policy: ".length > CSP_LIMIT) {
  fail(
    `CSP is ${csp.length} characters, past Cloudflare's ${CSP_LIMIT}-character line limit. ` +
      "Switch to per-page rules.",
  );
}

const headers = `# Generated by scripts/postbuild.mjs. Do not edit by hand.
/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=63072000; includeSubDomains
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Cross-Origin-Resource-Policy: same-origin
  Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()

# HTML keeps Cloudflare's default (public, max-age=0, must-revalidate). Setting
# Cache-Control at /* as well would be *appended* to this rule, not replaced.
# Fingerprinted assets are safe to cache forever.
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;

await writeFile(HEADERS_FILE, headers, "utf8");
const pages = htmlFiles.map((f) =>
  relative(CLIENT_DIR, f).split(/[\\/]/).join("/"),
);
console.log(
  `postbuild: 404.html written; CSP pins ${hashes.size} inline script(s) across ${pages.length} file(s) (${csp.length} chars)`,
);
