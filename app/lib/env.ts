/**
 * Build-time flags with no dependencies, safe to import anywhere (marketing
 * pages included) without pulling in Clerk or Convex.
 *
 * Demo mode is an explicit opt-in (`VITE_DEMO=1`): the staff app runs on an
 * in-memory synthetic school with no sign-in. A production build without it
 * must have both public keys; scripts/postbuild.mjs fails the build otherwise.
 */
export const IS_DEMO = import.meta.env.VITE_DEMO === "1";
