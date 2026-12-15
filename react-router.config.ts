import type { Config } from "@react-router/dev/config";

/**
 * Static-first: `ssr: false` + `prerender` gives real, crawlable HTML for the
 * marketing pages at build time, with no server runtime to operate or secure
 * (docs/ARCHITECTURE.md §3).
 *
 * The staff app under `/app` is client-rendered. Its URLs are not prerendered;
 * Cloudflare rewrites them to React Router's route-agnostic SPA shell
 * (`__spa-fallback.html`, see `public/_redirects`), which hydrates correctly at
 * whatever URL was requested. No school data is ever compiled into a static
 * file: everything private arrives from Convex behind authenticated queries.
 */
export default {
  ssr: false,
  prerender: [
    "/",
    "/health-check",
    "/start",
    "/start/walkthrough",
    "/start/question",
    "/privacy",
    "/terms",
    "/design",
    "/live",
  ],
} satisfies Config;
