import {
  ArrowRight,
  Check,
  CircleDashed,
  FileCheck2,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import { type ReactNode } from "react";
import { Link } from "react-router";
import { ConsentStory } from "~/components/marketing/consent-story";
import { Faq, type FaqItem } from "~/components/marketing/faq";
import {
  Accent,
  Container,
  Eyebrow,
  Section,
} from "~/components/marketing/primitives";
import { Pricing } from "~/components/marketing/pricing";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/cn";
import { formatKes } from "~/lib/format";
import { PLANS, STACK, STACK_TOTAL } from "~/lib/pricing";
import { stagger } from "~/lib/stagger";
import { pageMeta } from "~/lib/site";

export const meta = () =>
  pageMeta(
    "Linda — Data protection your school can prove",
    "Linda is built to get private schools in Kenya registration-ready in 14 days, collect every parent's consent by SMS and prove it on demand. Now reserving places for founding schools.",
    "/",
  );

/* ------------------------------------------------------------------ Hero */

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div
        aria-hidden
        className="dot-field absolute inset-x-0 top-0 h-[44rem]"
      />
      <Container className="relative grid items-center gap-14 pt-10 pb-20 tablet:pt-16 laptop:grid-cols-[1.15fr_1fr] laptop:gap-10 laptop:pt-20 laptop:pb-28">
        <div>
          <p
            className="rise inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[0.8125rem] font-medium text-ink-2 ring-1 ring-line"
            style={stagger(0)}
          >
            <span className="size-1.5 rounded-full bg-brand" aria-hidden />
            For private schools in Kenya
            <span aria-hidden className="text-line-strong">
              ·
            </span>
            <span className="text-brand-ink">Founding places open</span>
          </p>
          <h1
            id="hero-title"
            className="rise-solid mt-6 text-[2.75rem] leading-[1.02] font-semibold tracking-[-0.04em] text-balance text-ink tablet:text-[4rem] desktop:text-[4.5rem]"
            style={stagger(1)}
          >
            Could you prove every parent said <Accent>yes</Accent>?
          </h1>
          <p
            className="rise-solid mt-6 max-w-xl text-lg leading-relaxed text-pretty text-ink-2 tablet:text-xl"
            style={stagger(2)}
          >
            In 2023 a Kenyan school was fined KES 4.55 million for posting
            pupils' photos without their parents' consent. Linda is built to get
            your school registration-ready in 14 days and to collect every
            parent's answer by SMS, even from a basic phone.
          </p>
          <div className="rise mt-9 flex flex-wrap gap-3" style={stagger(3)}>
            <Button asChild size="xl" className="w-full tablet:w-auto">
              <Link to="/health-check">
                Get your free Health Check
                <ArrowRight aria-hidden className="size-4.5" />
              </Link>
            </Button>
            <Button
              asChild
              size="xl"
              variant="secondary"
              className="w-full tablet:w-auto"
            >
              <Link to="/#pricing">See pricing</Link>
            </Button>
          </div>
          <ul
            className="rise mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted"
            style={stagger(4)}
          >
            {["5 minutes", "No sign-up", "Answers stay on your device"].map(
              (t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check
                    aria-hidden
                    className="size-4 text-brand"
                    strokeWidth={2.5}
                  />
                  {t}
                </li>
              ),
            )}
          </ul>
        </div>
        <div className="rise" style={stagger(3)}>
          <ConsentStory />
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------ Proof bar */

const FACTS = [
  {
    figure: "KES 4.55m",
    text: "The first ODPC fine against a school, for posting pupils' photos without consent (2023).",
  },
  {
    figure: "72 hours",
    text: "To report a personal data breach to the ODPC. Data Protection Act, s. 43.",
  },
  {
    figure: "7 days",
    text: "To give a parent a copy of their child's data. General Regulations 2021, reg. 9.",
  },
  {
    figure: "≈ 170",
    text: "School-like names among ≈ 15,800 organisations on the ODPC's public register (our count, October 2026).",
  },
] as const;

function ProofBar() {
  return (
    <section
      aria-labelledby="facts-title"
      className="border-y border-line bg-surface/50"
    >
      <h2 id="facts-title" className="sr-only">
        The facts
      </h2>
      <Container>
        <ul className="grid tablet:grid-cols-2 laptop:grid-cols-4">
          {FACTS.map((f, i) => (
            <li
              key={f.figure}
              data-reveal
              style={stagger(i)}
              className={cn(
                "border-line py-8 laptop:py-10",
                // Phone: hairlines between rows. Tablet: a 2×2 grid. Laptop: one row.
                i > 0 && "border-t",
                "tablet:border-t-0 tablet:odd:pr-6 tablet:even:border-l tablet:even:pl-6",
                i >= 2 && "tablet:border-t laptop:border-t-0",
                "laptop:border-l laptop:px-6 laptop:first:border-l-0 laptop:first:pl-0",
              )}
            >
              <p className="font-mono text-[1.75rem] font-medium tracking-[-0.02em] text-ink tabular-nums">
                {f.figure}
              </p>
              <p className="mt-2 text-[0.9375rem] text-pretty text-ink-2">
                {f.text}
              </p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

/* -------------------------------------------------------------- Problem */

const QUOTES = [
  "We post photos every week. I've never checked who said yes.",
  "Parents sign a slip in January and we never see it again.",
  "If the ODPC called tomorrow, I couldn't prove a thing.",
] as const;

function Problem() {
  return (
    <Section
      id="problem"
      eyebrow="The problem"
      title={
        <>
          You run a school, not a <Accent>law firm</Accent>.
        </>
      }
      intro="The law still expects you to prove consent for every child and every purpose, to answer parents within days, and to report a breach within hours."
    >
      <p data-reveal className="mt-12 text-sm font-medium text-muted">
        Sound familiar?
      </p>
      <ul className="mt-4 grid gap-4 laptop:grid-cols-3">
        {QUOTES.map((q, i) => (
          <li
            key={q}
            data-reveal
            style={stagger(i)}
            className="rounded-[22px] bg-surface p-7"
          >
            <p className="font-serif text-[1.5rem] leading-snug text-ink italic">
              {q}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* --------------------------------------------------------- How it works */

function Vignette({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="rounded-[18px] bg-white p-4 text-[0.8125rem] shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-12px_rgb(0_0_0/0.12)] ring-1 ring-line"
    >
      {children}
    </div>
  );
}

function ReadinessVignette() {
  const items = [
    ["School profile", true],
    ["Data inventory", true],
    ["Suppliers", true],
    ["Privacy notice approved", false],
  ] as const;
  return (
    <Vignette>
      <div className="flex items-center justify-between">
        <p className="font-medium text-ink">Registration readiness</p>
        <span className="font-mono text-brand-ink">86%</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full w-[86%] rounded-full bg-brand" />
      </div>
      <ul className="mt-3 space-y-2">
        {items.map(([label, done]) => (
          <li key={label} className="flex items-center gap-2 text-ink-2">
            {done ? (
              <span className="grid size-4 place-items-center rounded-full bg-brand">
                <Check className="size-2.5 text-white" strokeWidth={3.5} />
              </span>
            ) : (
              <CircleDashed className="size-4 text-muted" />
            )}
            {label}
          </li>
        ))}
      </ul>
    </Vignette>
  );
}

function ConsentVignette() {
  return (
    <Vignette>
      <div className="flex items-center justify-between">
        <p className="font-medium text-ink">Photos online · Grade 4</p>
        <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[0.6875rem] font-medium text-brand-ink">
          Live
        </span>
      </div>
      <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
        <div className="w-[85%] bg-brand" />
        <div className="w-[6%] bg-red" />
        <div className="flex-1 bg-surface-2" />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-ink-2">
        {[
          ["Yes", "29"],
          ["No", "2"],
          ["Waiting", "3"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted">{k}</dt>
            <dd className="font-mono text-[0.9375rem] text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 border-t border-line pt-3 text-muted">
        Reminder to 3 parents tomorrow, 08:00
      </p>
    </Vignette>
  );
}

function EvidenceVignette() {
  return (
    <Vignette>
      <p className="font-medium text-ink">Evidence pack</p>
      <dl className="mt-3 space-y-2">
        {[
          ["Consent records", "664"],
          ["Policies approved", "4 of 4"],
          ["Staff briefed", "38 of 41"],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between text-ink-2">
            <dt>{k}</dt>
            <dd className="font-mono text-ink">{v}</dd>
          </div>
        ))}
        <div className="flex justify-between text-ink-2">
          <dt>Audit trail</dt>
          <dd className="flex items-center gap-1 font-medium text-brand-ink">
            <ShieldCheck className="size-3.5" /> Verified
          </dd>
        </div>
      </dl>
      <div className="mt-3 rounded-[10px] bg-brand py-2 text-center font-medium text-white">
        Export for inspection
      </div>
    </Vignette>
  );
}

const STEPS = [
  {
    icon: FileCheck2,
    time: "20 minutes",
    title: "Answer plain questions",
    text: "Tell Linda what your school collects and why. It builds your data inventory, supplier list and registration pack, with school defaults filled in.",
    visual: <ReadinessVignette />,
  },
  {
    icon: MessageSquareText,
    time: "Same day",
    title: "Send consent by SMS",
    text: "Each parent gets a text per child and purpose. They reply LINDA 7KQ4MX 1 from any phone, or tap a secure link. Linda sends the reminders.",
    visual: <ConsentVignette />,
  },
  {
    icon: ShieldCheck,
    time: "Every day after",
    title: "Prove it on demand",
    text: "Class photo lists, deadlines and your evidence pack stay current by themselves. When someone asks, you export proof in one click.",
    visual: <EvidenceVignette />,
  },
] as const;

function HowItWorks() {
  return (
    <Section
      id="how"
      eyebrow="How it works"
      title={
        <>
          Compliant in three <Accent>plain</Accent> steps.
        </>
      }
      intro="How Linda works once your school is set up: no lawyer on retainer, no app for parents to install, no spreadsheets to keep up to date."
    >
      <ol className="mt-12 grid gap-4 laptop:grid-cols-3">
        {STEPS.map((s, i) => (
          <li
            key={s.title}
            data-reveal
            style={stagger(i)}
            className="flex flex-col rounded-[22px] bg-surface p-6 tablet:p-7"
          >
            <div className="flex items-center justify-between">
              <span className="grid size-10 place-items-center rounded-xl bg-white ring-1 ring-line">
                <s.icon
                  aria-hidden
                  className="size-5 text-brand"
                  strokeWidth={1.75}
                />
              </span>
              <span className="font-mono text-xs text-muted">
                Step {i + 1} · {s.time}
              </span>
            </div>
            <h3 className="mt-6 text-xl font-semibold tracking-tight text-ink">
              {s.title}
            </h3>
            <p className="mt-2 flex-1 text-[0.9375rem] text-pretty text-ink-2">
              {s.text}
            </p>
            <div className="mt-7">{s.visual}</div>
          </li>
        ))}
      </ol>
      <p data-reveal className="mt-8 text-[0.9375rem] text-ink-2">
        Want to see the real thing?{" "}
        <Link
          to="/app"
          className="inline-flex min-h-11 items-center gap-1 font-medium text-brand underline-offset-4 hover:underline"
        >
          Explore the demo school
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </p>
    </Section>
  );
}

/* ---------------------------------------------------------------- Stack */

const COMPLETE_ANNUAL = PLANS.find((p) => p.id === "complete")?.annual ?? 0;

function Stack() {
  return (
    <Section
      id="stack"
      eyebrow="What you get"
      title={
        <>
          Everything a school needs. <Accent>Nothing</Accent> it doesn't.
        </>
      }
      intro="Every plan includes the full product. Here is what it would take to put each part in place another way."
    >
      <div
        data-reveal
        className="mt-12 overflow-hidden rounded-[22px] ring-1 ring-line"
      >
        <ul className="divide-y divide-line">
          {STACK.map((item) => (
            <li
              key={item.name}
              className="grid gap-1 bg-white px-5 py-4 tablet:grid-cols-[1fr_auto] tablet:items-center tablet:gap-8 tablet:px-7"
            >
              <div>
                <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                  {item.name}
                  {item.bonus && (
                    <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[0.6875rem] font-medium text-brand-ink">
                      Bonus
                    </span>
                  )}
                </p>
                <p className="text-[0.9375rem] text-ink-2">{item.what}</p>
              </div>
              <p className="font-mono text-[0.9375rem] text-muted tabular-nums">
                <span className="sr-only">Estimated value </span>
                {formatKes(item.value)}
              </p>
            </li>
          ))}
        </ul>
        <div className="grid gap-4 bg-ink px-5 py-6 text-white tablet:grid-cols-[1fr_auto] tablet:items-end tablet:px-7">
          <div>
            <p className="text-sm text-white/65">Estimated total value</p>
            <p className="font-mono text-2xl tabular-nums">
              {formatKes(STACK_TOTAL)}
            </p>
          </div>
          <div className="tablet:text-right">
            <p className="text-sm text-white/65">Complete, per year</p>
            <p className="text-[2rem] leading-none font-semibold tracking-[-0.03em] tabular-nums">
              {formatKes(COMPLETE_ANNUAL)}
            </p>
          </div>
        </div>
      </div>
      <p className="mt-4 max-w-3xl text-[0.8125rem] text-pretty text-muted">
        Values are our estimates of what each part costs to have done
        separately. For example, one Kenyan advocates' practice publishes fixed
        fees of KES 15,000 to KES 55,000 for ODPC registration alone, before any
        policy, consent or breach work.
      </p>
    </Section>
  );
}

/* ------------------------------------------------------------ Guarantee */

function Guarantee() {
  return (
    <section
      id="guarantee"
      aria-labelledby="guarantee-title"
      className="scroll-mt-20 pb-16 tablet:pb-24"
    >
      <Container>
        <div
          data-reveal
          className="grid gap-8 rounded-[28px] bg-surface p-7 tablet:p-12 laptop:grid-cols-[auto_1fr] laptop:gap-14"
        >
          <svg
            viewBox="0 0 64 72"
            className="size-20 tablet:size-28"
            fill="none"
            aria-hidden
          >
            <path
              className="seal-path"
              pathLength={100}
              d="M32 3 6 12.5v20.8C6 49 17 62.6 32 68c15-5.4 26-19 26-34.7V12.5L32 3Z"
              stroke="var(--brand)"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path
              d="m21 36 7.5 7.5L44 28"
              stroke="var(--brand)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div>
            <Eyebrow>Our guarantee</Eyebrow>
            <h2
              id="guarantee-title"
              className="mt-3 text-[2rem] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-ink tablet:text-[2.75rem]"
            >
              The Ready-in-14 <Accent>Promise</Accent>.
            </h2>
            <p className="mt-5 max-w-2xl text-lg text-pretty text-ink-2">
              Finish the guided setup in your first 7 days, join one 30-minute
              onboarding call and complete each task within 2 working days of it
              appearing. If your school is not registration-ready within 14
              days, we keep working with you for free until it is, and add one
              free term to your plan.
            </p>
            <div className="mt-8 grid gap-6 border-t border-line pt-8 tablet:grid-cols-2">
              <div>
                <p className="font-medium text-ink">
                  The 30-Day Worth-It Refund
                </p>
                <p className="mt-1.5 text-[0.9375rem] text-ink-2">
                  If Linda is not worth it in your first 30 days, tell us and we
                  refund your first payment in full.
                </p>
              </div>
              <div>
                <p className="font-medium text-ink">What “ready” means</p>
                <p className="mt-1.5 text-[0.9375rem] text-ink-2">
                  Your readiness checklist, Registration Pack and approved
                  privacy notice are complete. The certificate itself is the
                  ODPC's decision. We only win when your school is protected.
                </p>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ FAQ */

const FAQ: readonly FaqItem[] = [
  {
    q: "Is this legal advice?",
    a: "No. Linda is a compliance workflow tool: it organises the work, drafts documents for you to approve and keeps the evidence. We recommend an advocate reviews your final policies before you publish them.",
  },
  {
    q: "We are a small school. Do we really need this?",
    a: "Yes. Education is one of the sectors that must register with the ODPC whatever the school's size or turnover, and the rules on children's data apply to every school. Essentials is built and priced for schools of up to 300 learners.",
  },
  {
    q: "Do parents need smartphones or an app?",
    a: "No. Parents reply to an SMS from any phone, including basic phones, or tap a secure link if they prefer. There is nothing to install.",
  },
  {
    q: "Where will our school's data be stored?",
    a: "In Kenya. The regulations require basic education data to be processed in Kenya, or at least to keep a serving copy here. Linda goes further: school data will be hosted in Nairobi, with encrypted backups in Kenya. We will not process any school's data until that hosting and our security checks are in place.",
  },
  {
    q: "Does AI see our learners' data?",
    a: "No. When Linda drafts your privacy notice and policies, the AI sees what kinds of data you hold and why, never learners' names or records. Every draft needs a person at your school to approve it.",
  },
  {
    q: "How long does setup take?",
    a: "About 20 minutes of plain questions, then a few short tasks over two weeks. With the Done-For-You Setup we do most of it with you on a call.",
  },
  {
    q: "What if it doesn't work for us?",
    a: "You are covered twice: the Ready-in-14 Promise (we work for free and add a free term if you are not registration-ready in 14 days) and the 30-Day Worth-It Refund.",
  },
  {
    q: "Can we pay by M-Pesa?",
    a: "Yes. Founding-school deposits and subscriptions will be paid by M-Pesa, annually or per term.",
  },
  {
    q: "When can we start?",
    a: "We are reserving places for founding schools now. Setup begins once our Kenyan hosting and security checks are complete; we will confirm your date when we call, then onboard five schools a week in the order places were reserved.",
  },
];

/* ------------------------------------------------------------ Final CTA */

function FinalCta() {
  return (
    <section aria-labelledby="final-title" className="pb-20 tablet:pb-28">
      <Container>
        <div
          data-reveal
          className="relative overflow-hidden rounded-[28px] bg-ink px-6 py-14 text-center text-white tablet:px-12 tablet:py-20"
        >
          <div
            aria-hidden
            className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgb(14_107_78/0.55),transparent_70%)]"
          />
          <div className="relative">
            <h2
              id="final-title"
              className="mx-auto max-w-2xl text-[2rem] leading-[1.08] font-semibold tracking-[-0.03em] text-balance tablet:text-[3rem]"
            >
              Find out where your school stands in{" "}
              <em className="font-serif font-normal italic">5 minutes</em>.
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-lg text-pretty text-white/75">
              Fifteen plain questions. A score, your top three fixes and what to
              do next. Free, and your answers stay on your device.
            </p>
            <Button asChild size="xl" variant="inverse" className="mt-9">
              <Link to="/health-check">
                Get your free Health Check
                <ArrowRight aria-hidden className="size-4.5" />
              </Link>
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <ProofBar />
      <Problem />
      <HowItWorks />
      <Stack />
      <Guarantee />
      <Section
        id="pricing"
        eyebrow="Pricing"
        title={
          <>
            Published prices. <Accent>No</Accent> hourly fees.
          </>
        }
        intro="Quoted per year and billed on the school calendar. Every plan includes the full product, the Ready-in-14 Promise and the 30-Day Worth-It Refund."
        className="border-t border-line"
      >
        <Pricing />
      </Section>
      <Section
        id="faq"
        eyebrow="Questions"
        title={
          <>
            Questions, <Accent>answered</Accent>.
          </>
        }
      >
        <Faq items={FAQ} />
      </Section>
      <FinalCta />
    </>
  );
}
