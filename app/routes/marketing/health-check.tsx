import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Lock,
  Printer,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type RefObject } from "react";
import { LeadForm } from "~/components/marketing/lead-form";
import { Accent, Container, Eyebrow } from "~/components/marketing/primitives";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/cn";
import { stagger } from "~/lib/stagger";
import { pageMeta } from "~/lib/site";
import {
  QUESTIONS,
  scoreHealthCheck,
  type Answer,
  type Answers,
} from "../../../convex/lib/healthCheck";

export const meta = () =>
  pageMeta(
    "Free 5-Minute School Data Protection Health Check · Linda",
    "Fifteen plain questions. Get your school's data protection score, your top three fixes and what to do next. Free, and your answers stay on your device.",
    "/health-check",
  );

const CHOICES: { value: Answer; label: string }[] = [
  { value: "yes", label: "Yes" },
  { value: "partly", label: "Partly" },
  { value: "no", label: "No" },
  { value: "unsure", label: "Not sure" },
];

type Stage = "intro" | "questions" | "results";

export default function HealthCheck() {
  const [stage, setStage] = useState<Stage>("intro");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  // The pending "next question" timer; while set, other input is ignored.
  const advancing = useRef<number | null>(null);
  useEffect(
    () => () => window.clearTimeout(advancing.current ?? undefined),
    [],
  );

  // After every step the user takes, move focus (and the view) to the new heading.
  useEffect(() => {
    if (!moved.current) return;
    headingRef.current?.focus({ preventScroll: true });
    topRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [stage, index]);

  const go = (next: Stage, i = 0) => {
    moved.current = true;
    setStage(next);
    setIndex(i);
  };

  const answer = (value: Answer) => {
    if (advancing.current !== null) return;
    const q = QUESTIONS[index];
    if (!q) return;
    setAnswers((a) => ({ ...a, [q.id]: value }));
    // A beat of press feedback before the next question slides in.
    advancing.current = window.setTimeout(() => {
      advancing.current = null;
      if (index + 1 < QUESTIONS.length) go("questions", index + 1);
      else go("results");
    }, 180);
  };

  return (
    <div ref={topRef} className="scroll-mt-20">
      <Container className="pt-8 pb-20 tablet:pt-14 laptop:pb-28">
        {stage === "intro" && (
          <Intro headingRef={headingRef} onStart={() => go("questions", 0)} />
        )}
        {stage === "questions" && (
          <QuestionStep
            index={index}
            selected={answers[QUESTIONS[index]?.id ?? ""]}
            headingRef={headingRef}
            onAnswer={answer}
            onBack={() => {
              if (advancing.current !== null) return;
              if (index === 0) go("intro");
              else go("questions", index - 1);
            }}
          />
        )}
        {stage === "results" && (
          <Results
            answers={answers}
            headingRef={headingRef}
            onRetake={() => {
              setAnswers({});
              go("questions", 0);
            }}
          />
        )}
      </Container>
    </div>
  );
}

/* ---------------------------------------------------------------- Intro */

function Intro({
  headingRef,
  onStart,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  onStart: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <Eyebrow className="rise">Free · 5 minutes</Eyebrow>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="rise-solid mt-4 text-[2.5rem] leading-[1.04] font-semibold tracking-[-0.035em] text-balance text-ink outline-none tablet:text-[3.5rem]"
        style={stagger(1)}
      >
        The School Data Protection <Accent>Health Check</Accent>
      </h1>
      <p
        className="rise-solid mx-auto mt-5 max-w-xl text-lg text-pretty text-ink-2"
        style={stagger(2)}
      >
        Fifteen plain questions about how your school handles learners' data.
        You get a score, your top three fixes, and the law behind each one.
      </p>
      <div className="rise mt-9" style={stagger(3)}>
        <Button size="xl" onClick={onStart}>
          Start the Health Check
          <ArrowRight aria-hidden className="size-4.5" />
        </Button>
      </div>
      <ul
        className="rise mx-auto mt-12 grid max-w-xl gap-3 text-left tablet:grid-cols-3"
        style={stagger(4)}
      >
        {[
          { icon: Clock, text: "About 5 minutes, no sign-up" },
          {
            icon: Lock,
            text: "Answers stay on this device unless you send them",
          },
          { icon: Check, text: "Every question cites the law" },
        ].map(({ icon: Icon, text }) => (
          <li
            key={text}
            className="flex gap-2.5 rounded-2xl bg-surface p-4 text-sm text-ink-2"
          >
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------- Question */

function QuestionStep({
  index,
  selected,
  headingRef,
  onAnswer,
  onBack,
}: {
  index: number;
  selected: Answer | undefined;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onAnswer: (a: Answer) => void;
  onBack: () => void;
}) {
  const q = QUESTIONS[index];
  if (!q) return null;
  const progress = index / QUESTIONS.length;

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="sr-only">School Data Protection Health Check</h1>
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-[0.9375rem] text-brand"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Back
        </button>
        <p className="font-mono text-sm text-muted tabular-nums">
          {index + 1} / {QUESTIONS.length}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Health Check progress"
        aria-valuemin={0}
        aria-valuemax={QUESTIONS.length}
        aria-valuenow={index}
        className="mt-3 h-1 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className="h-full origin-left rounded-full bg-brand transition-transform duration-(--dur-3) ease-(--ease-out)"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>

      <div key={q.id} className="question-in mt-10">
        <p className="text-sm font-medium text-brand">{q.area}</p>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="mt-2 text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.025em] text-balance text-ink outline-none tablet:text-[2rem]"
        >
          {q.text}
        </h2>
        <p className="mt-3 text-[0.9375rem] text-pretty text-ink-2">{q.why}</p>

        <div
          role="group"
          aria-label="Your answer"
          className="mt-8 overflow-hidden rounded-group bg-surface ring-1 ring-line"
        >
          {CHOICES.map((c, i) => {
            const isSelected = selected === c.value;
            return (
              <button
                key={c.value}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onAnswer(c.value)}
                className={cn(
                  "flex min-h-14 w-full items-center justify-between px-4 text-left text-[1.0625rem] text-ink transition-colors duration-(--dur-1) hover:bg-surface-2 focus-visible:-outline-offset-2 active:bg-surface-2",
                  i > 0 && "border-t border-line",
                  isSelected &&
                    "bg-brand-tint font-medium text-brand-ink hover:bg-brand-tint",
                )}
              >
                {c.label}
                {isSelected && (
                  <Check
                    aria-hidden
                    className="size-5 text-brand"
                    strokeWidth={2.5}
                  />
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-[0.8125rem] text-muted">Based on {q.source}.</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- Results */

const DIY = [
  "Read the Act, the regulations and the ODPC's guidance yourself",
  "Build your inventory, notices and policies from blank pages",
  "Send paper slips home and chase replies by hand",
  "Track breach and request deadlines in a diary",
  "Rebuild your evidence every time someone asks",
];

const WITH_LINDA = [
  "Plain questions, with school defaults filled in",
  "Registration-ready in 14 days, or we work free and add a term",
  "Every parent's answer by SMS, with automatic reminders",
  "Deadlines counted down and flagged for you",
  "An evidence pack ready in one click, any day",
];

function Results({
  answers,
  headingRef,
  onRetake,
}: {
  answers: Answers;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onRetake: () => void;
}) {
  const r = scoreHealthCheck(answers);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="sr-only">Your Health Check result</h1>

      {/* Score */}
      <section className="rise grid items-center gap-8 rounded-[28px] bg-surface p-7 tablet:grid-cols-[auto_1fr] tablet:gap-10 tablet:p-10">
        <div
          role="meter"
          aria-label="Health Check score"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={r.score}
          aria-valuetext={`${r.score} out of 100, ${r.band.label}`}
          className="relative mx-auto grid size-44 place-items-center"
        >
          <svg
            viewBox="0 0 120 120"
            className="absolute inset-0 -rotate-90"
            aria-hidden
          >
            <circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="var(--surface-2)"
              strokeWidth="10"
            />
            <circle
              className="story-ring"
              style={{ animationDelay: "0.3s" }}
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke={`var(--${r.band.tone})`}
              strokeWidth="10"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="100"
              strokeDashoffset={100 - r.score}
            />
          </svg>
          <p className="text-center leading-none">
            <span className="font-mono text-5xl font-medium tracking-[-0.04em] text-ink tabular-nums">
              {r.score}
            </span>
            <span className="mt-1 block text-sm text-muted">out of 100</span>
          </p>
        </div>
        <div>
          <Badge tone={r.band.tone}>{r.band.label}</Badge>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="mt-3 text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.025em] text-balance text-ink outline-none tablet:text-[2.25rem]"
          >
            {r.score === 100
              ? "Every basic is in place. Now keep the evidence current every term."
              : r.band.summary}
          </h2>
          <ul className="mt-6 space-y-2.5">
            {r.areas.map((a) => (
              <li
                key={a.area}
                className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 text-sm"
              >
                <span className="text-ink-2">{a.area}</span>
                <span className="font-mono text-ink tabular-nums">
                  {a.score}%
                </span>
                <span
                  aria-hidden
                  className="col-span-2 h-1.5 overflow-hidden rounded-full bg-surface-2"
                >
                  <span
                    className="story-slide block h-full origin-left rounded-full bg-ink"
                    style={{ width: `${a.score}%`, animationDelay: "0.5s" }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Top fixes */}
      <section aria-labelledby="fixes-title" className="mt-14">
        <h2
          id="fixes-title"
          className="text-2xl font-semibold tracking-tight text-ink"
        >
          {r.topFixes.length > 0 ? "Your top three fixes" : "Keep it current"}
        </h2>
        {r.topFixes.length > 0 ? (
          <ol className="mt-6 grid gap-4 laptop:grid-cols-3">
            {r.topFixes.map((q, i) => (
              <li
                key={q.id}
                className="rise flex flex-col rounded-[22px] p-6 ring-1 ring-line"
                style={stagger(i + 2)}
              >
                <span className="font-mono text-sm text-muted">0{i + 1}</span>
                <p className="mt-3 text-sm font-medium text-brand">{q.area}</p>
                <p className="mt-1 font-medium text-pretty text-ink">{q.fix}</p>
                <p className="mt-3 flex-1 text-[0.9375rem] text-pretty text-ink-2">
                  {q.why}
                </p>
                <p className="mt-4 border-t border-line pt-3 text-[0.8125rem] text-muted">
                  {q.source}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 max-w-2xl text-ink-2">
            You answered yes to everything. The hard part now is keeping
            consent, staff and suppliers current every term, and being able to
            prove it on the day someone asks.
          </p>
        )}
      </section>

      {/* DIY vs Linda */}
      <section aria-labelledby="paths-title" className="mt-14">
        <h2
          id="paths-title"
          className="text-2xl font-semibold tracking-tight text-ink"
        >
          {r.topFixes.length > 0
            ? "Two ways to close the gaps"
            : "Two ways to keep it that way"}
        </h2>
        <div className="mt-6 grid gap-4 tablet:grid-cols-2">
          <div className="rounded-[22px] bg-surface p-6">
            <p className="font-medium text-ink">Do it yourself</p>
            <p className="text-sm text-muted">
              Free, slow, and easy to let slip
            </p>
            <ul className="mt-5 space-y-3">
              {DIY.map((t) => (
                <li
                  key={t}
                  className="flex gap-2.5 text-[0.9375rem] text-ink-2"
                >
                  <X
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-muted"
                  />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-[22px] bg-white p-6 ring-2 ring-brand">
            <p className="font-medium text-ink">With Linda</p>
            <p className="text-sm text-muted">From KES 39,900 a year</p>
            <ul className="mt-5 space-y-3">
              {WITH_LINDA.map((t) => (
                <li
                  key={t}
                  className="flex gap-2.5 text-[0.9375rem] text-ink-2"
                >
                  <Check
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-brand"
                    strokeWidth={2.5}
                  />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Next step */}
      <section
        aria-labelledby="walkthrough-title"
        className="mt-14 grid gap-8 rounded-[28px] p-6 ring-1 ring-line tablet:p-10 laptop:grid-cols-[1fr_1.3fr] print:hidden"
      >
        <div>
          <h2
            id="walkthrough-title"
            className="text-2xl font-semibold tracking-tight text-ink"
          >
            Talk it through, free
          </h2>
          <p className="mt-3 text-[0.9375rem] text-pretty text-ink-2">
            Book a 20-minute walkthrough. We go through your answers, show you
            how to fix the top three, and you decide whether Linda is right for
            your school. No pressure, no obligation.
          </p>
          <p className="mt-4 text-sm text-muted">
            Sending this form shares your answers with us so we can prepare.
          </p>
        </div>
        <LeadForm answers={answers} />
      </section>

      <div className="mt-8 flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer aria-hidden className="size-4" />
          Print or save as PDF
        </Button>
        <Button variant="ghost" onClick={onRetake}>
          <RotateCcw aria-hidden className="size-4" />
          Retake
        </Button>
      </div>
      <p className="mt-6 max-w-2xl text-[0.8125rem] text-pretty text-muted">
        This Health Check is a self-assessment to help you prioritise. It is not
        legal advice or an audit.
      </p>
    </div>
  );
}
