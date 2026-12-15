import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// The "production build needs both public keys or VITE_DEMO=1" guard lives in
// scripts/postbuild.mjs: `react-router typegen` also resolves this config in
// production build mode, so a guard here would fail typechecking.
export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  resolve: {
    tsconfigPaths: true,
  },
  // Pre-bundle the client-only app's dependencies at dev-server start. Left to
  // on-demand discovery, opening /app re-optimises mid-session and the page
  // briefly mixes two React copies ("Invalid hook call").
  optimizeDeps: {
    include: [
      "@clerk/react",
      "convex/react",
      "convex/react-clerk",
      "convex/browser",
      "convex/values",
      "motion/react",
      "radix-ui",
      "lucide-react",
      "clsx",
      "tailwind-merge",
    ],
  },
  build: {
    // Marketing pages must stay light; warn early if a chunk passes 250 kB.
    chunkSizeWarningLimit: 250,
    // Never inline assets as data: URIs. Inlined fonts would be blocked by the
    // `font-src 'self'` CSP and re-downloaded with every stylesheet change.
    assetsInlineLimit: 0,
  },
});
