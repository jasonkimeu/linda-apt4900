import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";
import type { Route } from "./+types/root";
import { LogoMark } from "~/components/brand/logo";
import geistUrl from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
  // Body text face: preloaded so first paint uses Geist, not a fallback swap.
  {
    rel: "preload",
    href: geistUrl,
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  },
];

export const meta: Route.MetaFunction = () => [
  { title: "Linda — Data protection your school can prove" },
  {
    name: "description",
    content:
      "Linda helps private schools in Kenya become registration-ready, collect every parent's consent by SMS and prove it.",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <meta name="theme-color" content="#ffffff" />
        <meta name="format-detection" content="telephone=no" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

/** Shown while the client-rendered app boots (the SPA shell). */
export function HydrateFallback() {
  return (
    <div className="grid min-h-dvh place-items-center" aria-busy="true">
      <LogoMark className="size-9 animate-pulse" />
      <span className="sr-only">Loading Linda</span>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = "Something went wrong";
  let detail = "Please refresh the page. If it keeps happening, contact us.";
  if (isRouteErrorResponse(error) && error.status === 404) {
    title = "Page not found";
    detail = "The page you are looking for does not exist.";
  }
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-content-center gap-3 px-6 text-center">
      <LogoMark className="mx-auto size-9" />
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted">{detail}</p>
      <a
        href="/"
        className="font-medium text-brand underline-offset-4 hover:underline"
      >
        Go to the home page
      </a>
    </main>
  );
}
