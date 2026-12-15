import { Outlet, useLocation } from "react-router";
import newsreaderUrl from "~/assets/fonts/newsreader-italic-latin.woff2?url";
import { SiteFooter } from "~/components/marketing/site-footer";
import { SiteHeader } from "~/components/marketing/site-header";
import { useScrollReveal } from "~/lib/use-scroll-reveal";
import "~/styles/marketing.css";

// The accent face appears in the hero headline, so fetch it with the HTML.
export const links = () => [
  {
    rel: "preload",
    href: newsreaderUrl,
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  },
];

/** Public pages: prerendered, no Clerk, no Convex connection. */
export default function MarketingLayout() {
  const { pathname } = useLocation();
  useScrollReveal(pathname);
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <SiteFooter />
    </>
  );
}
