import { ClerkProvider, useAuth } from "@clerk/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { type ReactNode } from "react";
import { useNavigate } from "react-router";
import { getConvex } from "./convex-client";
import { IS_DEMO } from "./env";

const CONVEX_URL = import.meta.env.VITE_CONVEX_URL;
const CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

/**
 * Auth and data providers for the staff app only. Marketing pages never load
 * Clerk or open a Convex connection.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  const navigate = useNavigate();

  if (IS_DEMO) return <>{children}</>;

  if (!CLERK_KEY || !CONVEX_URL) {
    // Unreachable in production (postbuild fails the build first); in development it
    // explains the missing configuration instead of crashing inside Clerk.
    return (
      <main className="mx-auto grid min-h-dvh max-w-md place-content-center gap-2 px-6 text-center">
        <h1 className="text-xl font-semibold">Linda is not configured</h1>
        <p className="text-muted">
          Set VITE_CLERK_PUBLISHABLE_KEY and VITE_CONVEX_URL, or VITE_DEMO=1 for
          synthetic demo data.
        </p>
      </main>
    );
  }

  return (
    <ClerkProvider
      publishableKey={CLERK_KEY}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      afterSignOutUrl="/"
    >
      <ConvexProviderWithClerk client={getConvex(CONVEX_URL)} useAuth={useAuth}>
        {children}
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
