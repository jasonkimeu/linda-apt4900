import { useEffect } from "react";

/**
 * Scroll reveals for `[data-reveal]` elements (styles in styles/marketing.css).
 *
 * Only elements that start below the fold are hidden, and only after
 * hydration, so content on screen at load never flashes and nothing stays
 * hidden if JavaScript fails. Skipped entirely for reduced motion.
 * `key` re-scans after client navigation.
 */
export function useScrollReveal(key: string) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = [
      ...document.querySelectorAll<HTMLElement>(
        "[data-reveal]:not([data-reveal-state])",
      ),
    ].filter((el) => el.getBoundingClientRect().top > window.innerHeight);
    if (els.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.revealState = "in";
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    for (const el of els) {
      el.dataset.revealState = "pending";
      io.observe(el);
    }
    return () => {
      io.disconnect();
      // Un-mark anything still waiting: it shows immediately, and a re-run
      // (React StrictMode, client navigation) can pick it up again.
      for (const el of els)
        if (el.dataset.revealState === "pending") delete el.dataset.revealState;
    };
  }, [key]);
}
