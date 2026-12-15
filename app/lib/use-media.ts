import { useSyncExternalStore } from "react";

/** Breakpoints from docs/DESIGN.md §5 (must match app.css). */
export const BREAKPOINTS = {
  tablet: "(min-width: 744px)",
  laptop: "(min-width: 1024px)",
  desktop: "(min-width: 1280px)",
} as const;

/**
 * Subscribe to a media query. Prerendered pages render `false` and hydrate
 * with `false` before updating, so they always agree; client-only screens
 * (/app) read the real value immediately. Layout that must be right before any
 * JavaScript runs uses CSS breakpoints instead.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
