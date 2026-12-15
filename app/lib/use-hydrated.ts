import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * False while prerendering and hydrating, true after. Lets prerendered pages
 * read browser-only state (the query string) without a hydration mismatch.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
