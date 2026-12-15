import { Smartphone } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Field, Input } from "~/components/ui/field";
import { FormError } from "~/components/ui/form-error";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { Segmented } from "~/components/ui/segmented";
import { useBilling, useBillingActions } from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import { useNow } from "~/lib/clock";
import {
  PLAN_NAMES,
  PRICES,
  type Billing,
  type SelfServePlan,
} from "../../../convex/lib/billing";

/** Non-breaking, so "KES" never wraps away from its amount. */
const NBSP = String.fromCharCode(160);
const kes = (n: number) => `KES${NBSP}${n.toLocaleString("en")}`;
const date = (at: number) =>
  new Date(at).toLocaleDateString("en-KE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Nairobi",
  });

const BADGE = {
  paid: { tone: "brand", label: "Paid" },
  failed: { tone: "red", label: "Failed" },
  requested: { tone: "amber", label: "Waiting" },
  unconfirmed: { tone: "amber", label: "Checking" },
} as const;

/** Plan and billing (docs/ARCHITECTURE.md §6.7): pay by M-Pesa STK Push. */
export function BillingSection({ isOwner }: { isOwner: boolean }) {
  const status = useBilling();
  const { pay } = useBillingActions();
  const now = useNow();
  const { pending, error, run, clearError } = useRun();
  const [planChoice, setPlan] = useState<SelfServePlan>("essentials");
  const [billing, setBilling] = useState<Billing>("annual");
  const [phone, setPhone] = useState("");
  if (!status) return null;
  const sub = status.subscription;
  const active = !!sub && sub.termEnd > now;
  // A paid term is not re-priced: while active, only the current plan renews.
  const plan = active ? sub.plan : planChoice;
  const waiting = status.payments.find((p) => p.status === "requested");
  const checking = status.payments.find((p) => p.status === "unconfirmed");
  const latest = status.payments[0];
  const phoneError =
    error && /M-Pesa number|phone/i.test(error) ? error : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => pay({ plan, billing, phone }));
  };

  return (
    <section aria-labelledby="settings-billing" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2
          id="settings-billing"
          className="text-lg font-semibold tracking-tight text-ink"
        >
          Plan and billing
        </h2>
        <Badge tone={active ? "brand" : sub ? "red" : "neutral"}>
          {active ? "Active" : sub ? "Lapsed" : "No plan yet"}
        </Badge>
      </div>
      <p className="text-sm text-pretty text-muted">
        {active
          ? `${PLAN_NAMES[sub.plan]}, paid ${sub.billing === "annual" ? "annually" : "per term"}, active until ${date(sub.termEnd)}. Paying again extends it; you can change plan when the term ends.`
          : sub
            ? `${PLAN_NAMES[sub.plan]} lapsed on ${date(sub.termEnd)}. Renew to keep using Linda.`
            : "Pay by M-Pesa: the owner gets a prompt on their phone and enters their PIN. Linda activates the plan once M-Pesa confirms."}
      </p>
      {status.simulated && (
        <p className="rounded-group bg-amber-tint px-4 py-3 text-sm text-pretty text-ink">
          M-Pesa is simulated here: no prompt is sent and no money moves. The
          payment is confirmed a few seconds later with a SIM receipt.
        </p>
      )}

      {/* Always mounted, so each change is announced. */}
      <div role="status">
        {waiting ? (
          <div className="flex items-start gap-3 rounded-group bg-surface px-4 py-3">
            <Smartphone
              aria-hidden
              className="mt-0.5 size-5 shrink-0 animate-pulse text-brand"
            />
            <p className="text-[0.9375rem] text-pretty text-ink">
              Check the phone ({waiting.phone}): enter your M-Pesa PIN to pay{" "}
              {kes(waiting.amountKes)}. This page updates by itself.
            </p>
          </div>
        ) : checking ? (
          <p className="rounded-group bg-amber-tint px-4 py-3 text-[0.9375rem] text-pretty text-ink">
            Linda could not confirm your payment of {kes(checking.amountKes)}{" "}
            with M-Pesa yet. Please do not pay again: Linda keeps checking and
            updates this page.
          </p>
        ) : (
          latest &&
          now - latest.at < 10 * 60_000 && (
            <p
              className={`rounded-group px-4 py-3 text-[0.9375rem] ${latest.status === "paid" ? "bg-brand-tint text-brand-ink" : "bg-red-tint text-red"}`}
            >
              {latest.status === "paid"
                ? `Paid ${kes(latest.amountKes)}. M-Pesa receipt ${latest.receipt ?? "confirmed"}. A receipt is sent by SMS.`
                : `The payment did not go through${latest.resultDesc ? `: ${latest.resultDesc}` : ""}. You can try again.`}
            </p>
          )
        )}
      </div>

      {!status.available ? (
        <p className="text-sm text-pretty text-muted">
          M-Pesa payments are not open yet. Founding schools pay their deposit
          by Lipa na M-Pesa; we will tell you when you can pay here.
        </p>
      ) : isOwner ? (
        !waiting &&
        !checking && (
          <form
            onSubmit={submit}
            className="space-y-4 rounded-card bg-white p-5 ring-1 ring-line"
          >
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-ink">Plan</legend>
              <Segmented
                label="Plan"
                options={
                  active
                    ? [
                        {
                          value: sub.plan,
                          label: `${PLAN_NAMES[sub.plan]} (current plan)`,
                        },
                      ]
                    : [
                        {
                          value: "essentials",
                          label: `Essentials, up to${NBSP}300 learners`,
                        },
                        {
                          value: "complete",
                          label: `Complete, up to${NBSP}1,000`,
                        },
                      ]
                }
                value={plan}
                onChange={(v) => {
                  setPlan(v);
                  clearError();
                }}
              />
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-ink">
                How to pay
              </legend>
              <Segmented
                label="How to pay"
                options={[
                  {
                    value: "annual",
                    label: `Annually, ${kes(PRICES[plan].annual)}`,
                  },
                  {
                    value: "termly",
                    label: `Per term, ${kes(PRICES[plan].termly)}`,
                  },
                ]}
                value={billing}
                onChange={(v) => {
                  setBilling(v);
                  clearError();
                }}
              />
            </fieldset>
            <Field
              label="M-Pesa phone number"
              hint="A Safaricom mobile. The prompt goes to this phone."
              error={phoneError}
            >
              {(ids) => (
                <Input
                  {...ids}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    clearError();
                  }}
                />
              )}
            </Field>
            {!phoneError && <FormError message={error} />}
            <Button type="submit" loading={pending}>
              Pay {kes(PRICES[plan][billing])} with M-Pesa
            </Button>
          </form>
        )
      ) : (
        <p className="text-sm text-muted">
          The school's owner manages the plan and payments.
        </p>
      )}

      {status.payments.length > 0 && (
        <InsetGroup header="Payments" headerLevel="h3">
          {status.payments.map((p) => (
            <InsetRow
              key={p.id}
              label={`${PLAN_NAMES[p.plan]}, ${p.billing === "annual" ? "annual" : "one term"} · ${kes(p.amountKes)}`}
              subtitle={`${date(p.at)} · ${p.phone}${p.receipt ? ` · receipt ${p.receipt}` : ""}`}
              accessory={
                <Badge tone={BADGE[p.status].tone}>
                  {BADGE[p.status].label}
                </Badge>
              }
            />
          ))}
        </InsetGroup>
      )}
    </section>
  );
}
