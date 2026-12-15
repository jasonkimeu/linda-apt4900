import { useEffect, useRef } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { LogoMark } from "~/components/brand/logo";
import { Sidebar } from "~/components/shell/sidebar";
import { TabBar } from "~/components/shell/tab-bar";
import { useSchoolState } from "~/lib/backend";
import { ShellProvider } from "~/lib/shell";

/**
 * The signed-in shell: sidebar on tablets and desktops, tab bar on phones.
 * A person who belongs to no school yet is sent to guided setup.
 */
export default function AppShell() {
  const state = useSchoolState();
  const { pathname } = useLocation();
  const first = useRef(true);
  // After in-app navigation, move focus to the new page's heading (or main),
  // as a full page load would, so screen readers announce the new screen.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const target =
      document.querySelector<HTMLElement>("#main h1") ??
      document.getElementById("main");
    if (!target) return;
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }, [pathname]);
  if (state.status === "none") return <Navigate to="/app/setup" replace />;
  if (state.status === "loading")
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true">
        <LogoMark className="size-9 animate-pulse" />
        <span className="sr-only">Loading your school</span>
      </div>
    );
  return (
    <ShellProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <div className="min-h-dvh laptop:grid laptop:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]">
        <Sidebar />
        <main
          id="main"
          tabIndex={-1}
          className="min-w-0 pb-[calc(var(--tabbar-height)+env(safe-area-inset-bottom)+1.5rem)] tablet:pb-10"
        >
          <Outlet />
        </main>
      </div>
      <TabBar />
    </ShellProvider>
  );
}
