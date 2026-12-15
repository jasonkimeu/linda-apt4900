import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { Accent, Container, Eyebrow } from "~/components/marketing/primitives";
import { Button } from "~/components/ui/button";

export const meta = () => [
  { title: "Page not found · Linda" },
  { name: "robots", content: "noindex" },
];

/** Served for any unknown URL (Cloudflare returns 404.html with status 404). */
export default function NotFound() {
  return (
    <Container className="grid min-h-[60dvh] place-content-center py-20 text-center">
      <Eyebrow>404</Eyebrow>
      <h1 className="mt-3 text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.035em] text-ink tablet:text-[3.25rem]">
        This page is <Accent>missing</Accent>.
      </h1>
      <p className="mx-auto mt-4 max-w-md text-lg text-pretty text-ink-2">
        The link may be old or mistyped. Everything else is where you left it.
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-3">
        <Button asChild size="lg">
          <Link to="/">Go to the home page</Link>
        </Button>
        <Button asChild size="lg" variant="secondary">
          <Link to="/health-check">
            Take the Health Check
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </Button>
      </div>
    </Container>
  );
}
