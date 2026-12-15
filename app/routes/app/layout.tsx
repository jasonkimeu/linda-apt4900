import { RedirectToSignIn, Show, SignOutButton } from "@clerk/react";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { Outlet } from "react-router";
import { LogoMark } from "~/components/brand/logo";
import { AppProviders } from "~/lib/app-providers";
import { SchoolProvider } from "~/lib/backend";
import { IS_DEMO } from "~/lib/env";

export const meta = () => [
  { title: "Linda" },
  { name: "robots", content: "noindex" },
];

/**
 * The staff app. With Clerk configured, signed-out visitors are sent to sign
 * in; without it (the public demo) the app runs on an in-memory synthetic
 * school. Authorisation is enforced server-side by every Convex function, so
 * this gate is a convenience, not the control.
 */
export default function AppLayout() {
  return (
    <AppProviders>
      {IS_DEMO ? (
        <Outlet />
      ) : (
        <>
          <Show when="signed-in">
            {/* Wait for Convex to hold the Clerk token, so no query or
                mutation runs signed out and nobody is sent to setup by mistake. */}
            <AuthLoading>
              <div
                className="grid min-h-dvh place-items-center"
                aria-busy="true"
              >
                <LogoMark className="size-9 animate-pulse" />
                <span className="sr-only">Signing you in</span>
              </div>
            </AuthLoading>
            <Authenticated>
              <SchoolProvider>
                <Outlet />
              </SchoolProvider>
            </Authenticated>
            {/* Signed in to Clerk but Convex rejected the token (for example a
                missing JWT template): say so rather than show a blank page. */}
            <Unauthenticated>
              <div className="grid min-h-dvh place-items-center px-4">
                <div className="max-w-sm space-y-3 text-center">
                  <h1 className="text-xl font-semibold text-ink">
                    We couldn't sign you in
                  </h1>
                  <p className="text-[0.9375rem] text-ink-2">
                    Please sign out and sign in again. If this keeps happening,
                    contact Linda support.
                  </p>
                  <SignOutButton>
                    <button
                      type="button"
                      className="min-h-11 rounded-control bg-brand px-4 font-medium text-white"
                    >
                      Sign out
                    </button>
                  </SignOutButton>
                </div>
              </div>
            </Unauthenticated>
          </Show>
          <Show when="signed-out">
            <RedirectToSignIn />
          </Show>
        </>
      )}
    </AppProviders>
  );
}
