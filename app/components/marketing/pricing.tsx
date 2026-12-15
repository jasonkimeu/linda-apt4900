import { Check } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/cn";
import { stagger } from "~/lib/stagger";
import { formatKes } from "~/lib/format";
import {
  DONE_FOR_YOU,
  FOUNDING_PLACES,
  ONBOARDING_FEE,
  PLANS,
  type PlanInfo,
} from "~/lib/pricing";

type Cycle = "annual" | "termly";

function Price({ plan, cycle }: { plan: PlanInfo; cycle: Cycle }) {
  const perTerm = cycle === "termly" ? plan.termly : undefined;
  const termly = perTerm !== undefined;
  const amount = perTerm ?? plan.annual;
  let detail: string;
  if (termly) {
    const yearly = perTerm * 3;
    detail = `${formatKes(yearly)} a year. Pay annually and save ${formatKes(yearly - plan.annual)}.`;
  } else if (plan.termly !== undefined) {
    detail = `Or ${formatKes(plan.termly)} a term.`;
  } else {
    detail = "Billed annually.";
  }
  return (
    // Keyed so the figure fades in when the billing cycle changes.
    <div key={cycle} className="story-fade">
      <p className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="text-[2rem] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums desktop:text-[2.25rem]">
          {formatKes(amount)}
        </span>
        <span className="text-[0.9375rem] text-muted">
          / {termly ? "term" : "year"}
        </span>
      </p>
      <p className="mt-2 min-h-10 text-sm text-ink-2">{detail}</p>
    </div>
  );
}

export function Pricing() {
  const [cycle, setCycle] = useState<Cycle>("annual");

  return (
    <div className="mt-12 space-y-8">
      <div
        role="group"
        aria-label="Billing"
        className="relative inline-grid grid-cols-2 rounded-full bg-surface p-1 ring-1 ring-line"
      >
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.1)] ring-1 ring-line transition-transform duration-(--dur-3) ease-(--ease-out)",
            cycle === "termly" && "translate-x-full",
          )}
        />
        {(["annual", "termly"] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={cycle === c}
            onClick={() => setCycle(c)}
            className={cn(
              "relative z-10 h-11 rounded-full px-5 text-[0.9375rem] font-medium transition-colors duration-(--dur-1)",
              cycle === c ? "text-ink" : "text-muted hover:text-ink-2",
            )}
          >
            {c === "annual" ? "Pay annually" : "Pay per term"}
          </button>
        ))}
      </div>

      <ul className="grid gap-4 laptop:grid-cols-3">
        {PLANS.map((plan, i) => (
          <li
            key={plan.id}
            data-reveal
            style={stagger(i)}
            className={cn(
              "relative flex flex-col rounded-[22px] bg-white p-6 ring-1 ring-line tablet:p-7",
              plan.highlight &&
                "shadow-[0_24px_64px_-24px_rgb(8_69_47/0.35)] ring-2 ring-brand",
            )}
          >
            {plan.highlight && (
              <span className="absolute -top-3 left-6 rounded-full bg-brand px-3 py-1 text-xs font-medium text-white">
                Recommended
              </span>
            )}
            <h3 className="text-lg font-semibold tracking-tight text-ink">
              {plan.name}
            </h3>
            <p className="mt-1 text-sm text-muted">{plan.forWhom}</p>
            <div className="mt-6">
              <Price plan={plan} cycle={cycle} />
            </div>
            <p className="mt-1 min-h-5 text-[0.8125rem] font-medium text-brand-ink">
              {cycle === "termly" && plan.noteIsAnnual ? "" : plan.note}
            </p>
            <ul className="mt-6 flex-1 space-y-2.5 border-t border-line pt-6">
              {plan.features.map((f) => (
                <li
                  key={f}
                  className="flex gap-2.5 text-[0.9375rem] text-ink-2"
                >
                  <Check
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-brand"
                    strokeWidth={2.5}
                  />
                  {f}
                </li>
              ))}
            </ul>
            <Button
              asChild
              size="lg"
              variant={plan.highlight ? "primary" : "secondary"}
              className="mt-8 w-full"
            >
              <Link to={`/start?plan=${plan.id}`}>{plan.cta}</Link>
            </Button>
          </li>
        ))}
      </ul>

      <div className="grid gap-4 tablet:grid-cols-2">
        <div data-reveal className="rounded-[22px] bg-brand-tint p-6">
          <p className="font-medium text-brand-ink">
            Founding Schools: the first {FOUNDING_PLACES} keep their price for
            12 months.
          </p>
          <p className="mt-2 text-[0.9375rem] text-brand-ink/80">
            The founder sets up every school personally, so once our Kenyan
            hosting is live we onboard five schools a week, in the order places
            were reserved. A fully refundable deposit holds your place.
          </p>
        </div>
        <div
          data-reveal
          style={stagger(1)}
          className="rounded-[22px] bg-surface p-6"
        >
          <p className="font-medium text-ink">
            Done-For-You Setup, {formatKes(DONE_FOR_YOU)} one-time
          </p>
          <p className="mt-2 text-[0.9375rem] text-ink-2">
            We build your data inventory, supplier list and first consent
            campaign with you. Onboarding fee {formatKes(ONBOARDING_FEE)},
            waived on annual plans.
          </p>
        </div>
      </div>
    </div>
  );
}
