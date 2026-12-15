import { type ReactNode } from "react";
import { cn } from "~/lib/cn";

export function Container({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-6xl px-5 tablet:px-8", className)}>
      {children}
    </div>
  );
}

/** One or two words per headline in Newsreader italic (docs/DESIGN.md §3.2). */
export function Accent({ children }: { children: ReactNode }) {
  return (
    <em className="font-serif font-normal tracking-[-0.01em] text-brand italic">
      {children}
    </em>
  );
}

export function Eyebrow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "text-[0.8125rem] font-medium tracking-[0.08em] text-brand uppercase",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** A page section with the shared rhythm and an optional heading block. */
export function Section({
  id,
  eyebrow,
  title,
  intro,
  children,
  className,
}: {
  id?: string;
  eyebrow?: string;
  title?: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={title ? headingId : undefined}
      className={cn("scroll-mt-20 py-16 tablet:py-24", className)}
    >
      <Container>
        {title && (
          <div data-reveal className="max-w-2xl">
            {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
            <h2
              id={headingId}
              className="mt-3 text-[2rem] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-ink tablet:text-[2.75rem]"
            >
              {title}
            </h2>
            {intro && (
              <p className="mt-4 text-lg text-pretty text-ink-2">{intro}</p>
            )}
          </div>
        )}
        {children}
      </Container>
    </section>
  );
}
