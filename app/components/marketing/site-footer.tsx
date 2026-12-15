import { Link } from "react-router";
import { Logo } from "~/components/brand/logo";
import { SITE } from "~/lib/site";
import { Container } from "./primitives";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { to: "/health-check", label: "Free Health Check" },
      { to: "/#how", label: "How it works" },
      { to: "/#pricing", label: "Pricing" },
      { to: "/app", label: "Demo school" },
    ],
  },
  {
    title: "Company",
    links: [
      { to: "/start", label: "Reserve a founding place" },
      { to: "/start/question", label: "Ask a question" },
      { to: "/privacy", label: "Privacy notice" },
      { to: "/terms", label: "Terms" },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface/60 pb-[env(safe-area-inset-bottom)] print:hidden">
      <Container className="grid gap-10 py-14 tablet:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-xs space-y-3">
          <Logo />
          <p className="text-[0.9375rem] text-ink-2">{SITE.tagline}</p>
          <p className="text-sm text-muted">Built in {SITE.city}.</p>
        </div>
        {COLUMNS.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <h2 className="text-sm font-medium text-ink">{c.title}</h2>
            <ul className="mt-3 space-y-1">
              {c.links.map((l) => (
                <li key={l.to}>
                  <Link
                    to={l.to}
                    className="-mx-1 inline-flex min-h-11 items-center rounded px-1 text-[0.9375rem] text-ink-2 hover:text-ink tablet:min-h-9"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </Container>
      <Container className="space-y-2 border-t border-line py-6 text-[0.8125rem] text-muted">
        <p className="max-w-3xl text-pretty">{SITE.disclaimer}</p>
        <p>© 2026 {SITE.operator}. All rights reserved.</p>
      </Container>
    </footer>
  );
}
