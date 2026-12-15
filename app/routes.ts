import {
  type RouteConfig,
  index,
  layout,
  route,
} from "@react-router/dev/routes";

export default [
  // Marketing (prerendered; no Clerk, no Convex connection).
  layout("routes/marketing/layout.tsx", [
    index("routes/marketing/home.tsx"),
    route("health-check", "routes/marketing/health-check.tsx"),
    route("start/:intent?", "routes/marketing/start.tsx"),
    route("privacy", "routes/marketing/privacy.tsx"),
    route("terms", "routes/marketing/terms.tsx"),
    route("*", "routes/marketing/not-found.tsx"),
  ]),
  // Design-system preview (prerendered, noindex).
  route("design", "routes/design.tsx"),
  // Parent Trust page: public, client-rendered, school-level data only (M7).
  route("trust/:schoolId", "routes/trust.tsx"),
  // Live statistics from GET /api/stats (the backend demonstration).
  route("live", "routes/live.tsx"),

  // Staff app (client-rendered, behind sign-in once Clerk is configured).
  route("app", "routes/app/layout.tsx", [
    route("setup", "routes/app/setup.tsx"),
    layout("routes/app/shell.tsx", [
      index("routes/app/home.tsx"),
      route("consent", "routes/app/consent.tsx"),
      route("documents", "routes/app/documents.tsx"),
      route("documents/:kind", "routes/app/document.tsx"),
      route("incidents", "routes/app/incidents.tsx"),
      route("evidence", "routes/app/evidence.tsx"),
      route("evidence/pack", "routes/app/evidence-pack.tsx"),
      route("evidence/board", "routes/app/evidence-board.tsx"),
      route("inventory", "routes/app/inventory.tsx"),
      route("registration", "routes/app/registration.tsx"),
      route("settings", "routes/app/settings.tsx"),
      route("more", "routes/app/more.tsx"),
    ]),
  ]),
] satisfies RouteConfig;
