import { type ReactNode } from "react";
import { Container, Eyebrow } from "./primitives";

/**
 * Long-form legal text: one readable column (68 characters), numbered
 * sections, and a visible draft notice until an advocate signs off
 *.
 */
export function LegalPage({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  updated: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <Container className="pt-10 pb-24 tablet:pt-16">
      <article className="mx-auto max-w-[68ch]">
        <Eyebrow>Legal</Eyebrow>
        <h1 className="mt-3 text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.035em] text-ink tablet:text-[3rem]">
          {title}
        </h1>
        <p className="mt-3 text-sm text-muted">Last updated {updated}</p>
        <p
          role="note"
          className="mt-6 rounded-group bg-amber-tint px-4 py-3 text-[0.9375rem] text-amber"
        >
          Draft for review by a Kenyan advocate. It describes how we work today;
          we will update it before Linda processes any school's data.
        </p>
        <div className="mt-8 text-lg text-pretty text-ink-2">{intro}</div>
        <div className="mt-10 space-y-10 text-[1.0625rem] leading-relaxed text-ink-2 [&_a]:text-brand [&_a]:underline [&_a]:underline-offset-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-ink [&_li]:mt-2 [&_section>*+*]:mt-4 [&_strong]:font-medium [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
      </article>
    </Container>
  );
}
