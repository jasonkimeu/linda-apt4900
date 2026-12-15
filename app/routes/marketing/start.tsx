import {
  CalendarCheck,
  MessageCircleQuestion,
  PhoneCall,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useParams, useSearchParams } from "react-router";
import { LeadForm, type Intent } from "~/components/marketing/lead-form";
import { Accent, Container, Eyebrow } from "~/components/marketing/primitives";
import { pageMeta } from "~/lib/site";
import { stagger } from "~/lib/stagger";
import { useHydrated } from "~/lib/use-hydrated";
import { PLANS, type Plan } from "../../../convex/lib/leads";
import type { Route } from "./+types/start";

type Step = { icon: typeof PhoneCall; title: string; text: string };

const COPY: Record<
  Intent,
  {
    path: string;
    meta: string;
    title: string;
    eyebrow: string;
    heading: ReactNode;
    intro: string;
    steps: Step[];
  }
> = {
  founding: {
    path: "/start",
    title: "Reserve a founding place · Linda",
    meta: "Reserve a founding place for your school. The first 20 schools keep founding pricing for 12 months.",
    eyebrow: "Founding schools",
    heading: (
      <>
        Let's protect your <Accent>school</Accent>.
      </>
    ),
    intro:
      "The first 20 schools keep founding pricing for 12 months. Setup starts once our Kenyan hosting is live; reserving now holds your place in the queue.",
    steps: [
      {
        icon: PhoneCall,
        title: "We aim to call you within one working day",
        text: "A short call with the founder to understand your school.",
      },
      {
        icon: CalendarCheck,
        title: "A 20-minute walkthrough",
        text: "See Linda on your school's situation, on a call or in person.",
      },
      {
        icon: Wallet,
        title: "Hold your place with a refundable deposit",
        text: "Paid by M-Pesa, and refunded in full if you change your mind before setup begins.",
      },
    ],
  },
  walkthrough: {
    path: "/start/walkthrough",
    title: "Book a free walkthrough · Linda",
    meta: "Book a free 20-minute walkthrough of Linda for your school, on a call or in person.",
    eyebrow: "Free walkthrough",
    heading: (
      <>
        See Linda on <Accent>your</Accent> school.
      </>
    ),
    intro:
      "Twenty minutes, on a call or in person. We look at your school's situation together, and you decide whether Linda is right for you.",
    steps: [
      {
        icon: PhoneCall,
        title: "We aim to call you within one working day",
        text: "To find a time that suits you.",
      },
      {
        icon: CalendarCheck,
        title: "A 20-minute walkthrough",
        text: "Your data, your consent forms, your deadlines: what to fix first.",
      },
      {
        icon: ShieldCheck,
        title: "No obligation",
        text: "Reserve a founding place only if it is right for your school.",
      },
    ],
  },
  question: {
    path: "/start/question",
    title: "Ask a question · Linda",
    meta: "Ask Linda a question about data protection for your school. We aim to reply within one working day.",
    eyebrow: "Questions",
    heading: (
      <>
        Ask us <Accent>anything</Accent>.
      </>
    ),
    intro:
      "About the law, about Linda, or about your school's situation. We aim to reply within one working day.",
    steps: [
      {
        icon: MessageCircleQuestion,
        title: "A reply from the founder",
        text: "Plain answers, no sales script. Privacy requests about your own data are welcome here too.",
      },
    ],
  },
};

const intentFrom = (param: string | undefined): Intent =>
  param === "walkthrough" || param === "question" ? param : "founding";

export const meta = ({ params }: Route.MetaArgs) => {
  const copy = COPY[intentFrom(params.intent)];
  return pageMeta(copy.title, copy.meta, copy.path);
};

/**
 * One prerendered page per intent (/start, /start/walkthrough,
 * /start/question), so each ships with the right copy and nothing swaps after
 * hydration. Only the optional `?plan=` preselection is read in the browser.
 */
export default function Start() {
  const routeIntent = intentFrom(useParams().intent);
  const [params] = useSearchParams();
  const planParam = useHydrated() ? params.get("plan") : null;
  const plan = PLANS.find((p): p is Plan => p === planParam);
  // Follows the choice in the form; resets when the route changes.
  const [chosen, setChosen] = useState<{ from: Intent; intent: Intent }>();
  const intent = chosen?.from === routeIntent ? chosen.intent : routeIntent;
  const copy = COPY[intent];

  return (
    <Container className="grid gap-12 pt-10 pb-20 tablet:pt-16 laptop:grid-cols-[1fr_1.15fr] laptop:gap-16 laptop:pb-28">
      <div>
        <Eyebrow className="rise">{copy.eyebrow}</Eyebrow>
        <h1
          className="rise-solid mt-3 text-[2.5rem] leading-[1.04] font-semibold tracking-[-0.035em] text-balance text-ink tablet:text-[3.25rem]"
          style={stagger(1)}
        >
          {copy.heading}
        </h1>
        <p
          className="rise-solid mt-5 max-w-md text-lg text-pretty text-ink-2"
          style={stagger(2)}
        >
          {copy.intro}
        </p>
        <ol className="rise mt-10 space-y-6" style={stagger(3)}>
          {copy.steps.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface ring-1 ring-line">
                <s.icon
                  aria-hidden
                  className="size-5 text-brand"
                  strokeWidth={1.75}
                />
              </span>
              <div>
                <p className="font-medium text-ink">
                  {copy.steps.length > 1 && (
                    <span className="sr-only">Step {i + 1}: </span>
                  )}
                  {s.title}
                </p>
                <p className="mt-0.5 text-[0.9375rem] text-ink-2">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div
        className="rise rounded-[28px] bg-white p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_24px_64px_-24px_rgb(0_0_0/0.18)] ring-1 ring-line tablet:p-8"
        style={stagger(2)}
      >
        {/* Remounts when the route or the ?plan= preselection changes. */}
        <LeadForm
          key={`${routeIntent}-${plan ?? ""}`}
          defaultIntent={routeIntent}
          defaultPlan={plan}
          onIntentChange={(i) => setChosen({ from: routeIntent, intent: i })}
        />
      </div>
    </Container>
  );
}
