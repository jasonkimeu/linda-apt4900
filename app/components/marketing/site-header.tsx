import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Logo } from "~/components/brand/logo";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/cn";
import { Container } from "./primitives";

const NAV = [
  { to: "/#how", label: "How it works" },
  { to: "/#pricing", label: "Pricing" },
  { to: "/#faq", label: "FAQ" },
  { to: "/app", label: "Demo school" },
] as const;

/**
 * Transparent over the hero, then a translucent white bar with a hairline once
 * the page scrolls (the same treatment as the app's navigation bar).
 */
export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] transition-[background-color,border-color] duration-(--dur-2) print:hidden",
        scrolled
          ? "border-line bg-bg/80 backdrop-blur-xl backdrop-saturate-150"
          : "border-transparent bg-bg/0",
      )}
    >
      <Container className="flex h-16 items-center gap-6">
        <Link
          to="/"
          aria-label="Linda home"
          className="-m-2 rounded-control p-2"
        >
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden flex-1 laptop:block">
          <ul className="flex items-center gap-1">
            {NAV.map((n) => (
              <li key={n.to}>
                <Link
                  to={n.to}
                  className="rounded-control px-3 py-2 text-[0.9375rem] text-ink-2 transition-colors duration-(--dur-1) hover:bg-surface hover:text-ink"
                >
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link
            to="/#pricing"
            className="hidden rounded-control px-3 py-2 text-[0.9375rem] text-ink-2 hover:bg-surface hover:text-ink tablet:block laptop:hidden"
          >
            Pricing
          </Link>
          <Button asChild>
            <Link to="/health-check">
              <span className="tablet:hidden">Health Check</span>
              <span className="hidden tablet:inline">Free Health Check</span>
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </Button>
        </div>
      </Container>
    </header>
  );
}
