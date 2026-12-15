import { ArrowRight, Check } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Button } from "~/components/ui/button";
import {
  Checkbox,
  Field,
  Input,
  Select,
  Textarea,
} from "~/components/ui/field";
import { cn } from "~/lib/cn";
import { LEAD_ERRORS, submitLead } from "~/lib/submit-lead";
import { Turnstile } from "./turnstile";
import type { Answers } from "../../../convex/lib/healthCheck";
import {
  clean,
  isEmail,
  LIMITS,
  normaliseKenyanPhone,
  type LeadKind,
  type LearnerBand,
  type Plan,
} from "../../../convex/lib/leads";

export type Intent = Exclude<LeadKind, "health_check">;

const INTENTS: { value: Intent; label: string; detail: string }[] = [
  {
    value: "founding",
    label: "Reserve a founding place",
    detail: "Keep founding pricing for 12 months",
  },
  {
    value: "walkthrough",
    label: "Book a walkthrough",
    detail: "20 minutes, on a call or in person",
  },
  {
    value: "question",
    label: "Ask a question",
    detail: "We aim to reply within one working day",
  },
];

const PLAN_LABELS: Record<Plan, string> = {
  complete: "Complete (up to 1,000 learners)",
  essentials: "Essentials (up to 300 learners)",
  concierge: "Concierge for School Groups",
};

const LEARNER_LABELS: Record<LearnerBand, string> = {
  under_300: "Under 300",
  "300_1000": "300 to 1,000",
  over_1000: "Over 1,000",
  group: "A group of schools",
};

type Fields = "name" | "school" | "phone" | "email" | "message";

const CHECK_PENDING =
  "Just a moment: we are checking this request comes from a person. Try again in a few seconds.";
const CHECK_FAILED =
  "Our spam check could not load. Turn off any content blocker for this page, or try another browser.";

/** "+254712345678" → "+254 712 345 678". */
const formatPhone = (e164: string) =>
  e164.replace(/^\+254(\d{3})(\d{3})(\d{3})$/, "+254 $1 $2 $3");
type Errors = Partial<Record<Fields | "form", string>>;

/**
 * The one form behind every call to action: founding reservations,
 * walkthroughs, questions and Health Check reports. Validates with the same
 * rules as the server (convex/lib/leads.ts) and shows plain-language errors.
 */
export function LeadForm({
  defaultIntent = "founding",
  defaultPlan,
  answers,
  onIntentChange,
  className,
}: {
  defaultIntent?: Intent;
  /** Lets the page follow the visitor's choice (for example /start's copy). */
  onIntentChange?: (intent: Intent) => void;
  defaultPlan?: Plan;
  /** When set, this is a Health Check report and the intent picker is hidden. */
  answers?: Answers;
  className?: string;
}) {
  const fromHealthCheck = answers !== undefined;
  const [intent, setIntent] = useState<Intent>(defaultIntent);
  const [plan, setPlan] = useState<Plan | "">(defaultPlan ?? "");
  const [learners, setLearners] = useState<LearnerBand | "">("");
  const [values, setValues] = useState<Record<Fields, string>>({
    name: "",
    school: "",
    phone: "",
    email: "",
    message: "",
  });
  const [marketing, setMarketing] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState<{ name: string; phone: string } | null>(
    null,
  );
  // Turnstile hands back a single-use token; remounting it gets a fresh one.
  const [token, setToken] = useState<string | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [checkKey, setCheckKey] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  const set = (k: Fields) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [k]: e.target.value }));

  function validate(): Errors {
    const e: Errors = {};
    if (clean(values.name).length < 2) e.name = LEAD_ERRORS.invalid_name;
    if (clean(values.school).length < 2) e.school = LEAD_ERRORS.invalid_school;
    if (!normaliseKenyanPhone(values.phone))
      e.phone = LEAD_ERRORS.invalid_phone;
    if (values.email.trim() && !isEmail(values.email.trim()))
      e.email = LEAD_ERRORS.invalid_email;
    if (values.message.length > LIMITS.message)
      e.message = LEAD_ERRORS.invalid_message;
    if (intent === "question" && !fromHealthCheck && !values.message.trim())
      e.message = "Please write your question.";
    return e;
  }

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      // After the errors render, move focus to the first field that needs attention.
      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>("[aria-invalid='true']")
          ?.focus(),
      );
      return;
    }
    if (!token) {
      setErrors({ form: checkFailed ? CHECK_FAILED : CHECK_PENDING });
      return;
    }
    setSending(true);
    const result = await submitLead({
      lead: {
        kind: fromHealthCheck ? "health_check" : intent,
        name: values.name,
        school: values.school,
        phone: values.phone,
        email: values.email.trim() || undefined,
        learners: learners || undefined,
        plan: intent === "founding" && plan ? plan : undefined,
        message: values.message.trim() || undefined,
        answers,
        marketingConsent: marketing,
      },
      turnstileToken: token,
      website:
        (
          formRef.current?.elements.namedItem(
            "website",
          ) as HTMLInputElement | null
        )?.value || undefined,
    });
    setSending(false);
    // Each token works once.
    setToken(null);
    setCheckKey((k) => k + 1);
    if (result.ok) {
      setSentTo({
        name: clean(values.name).split(" ")[0] ?? "",
        phone: formatPhone(normaliseKenyanPhone(values.phone) ?? values.phone),
      });
      requestAnimationFrame(() => doneRef.current?.focus());
      return;
    }
    const message = LEAD_ERRORS[result.code];
    const field = result.code.replace("invalid_", "");
    setErrors(
      field in values ? { [field as Fields]: message } : { form: message },
    );
  }

  if (sentTo) {
    return (
      <div className={cn("story-fade py-2 text-ink", className)}>
        <span className="grid size-12 place-items-center rounded-full bg-brand">
          <Check aria-hidden className="size-6 text-white" strokeWidth={2.5} />
        </span>
        <h2
          ref={doneRef}
          tabIndex={-1}
          className="mt-5 text-2xl font-semibold tracking-tight outline-none"
        >
          Thank you{sentTo.name ? `, ${sentTo.name}` : ""}.
        </h2>
        <p className="mt-2 text-[0.9375rem] text-pretty">
          We aim to call you on{" "}
          <span className="font-mono">{sentTo.phone}</span> within one working
          day
          {intent === "founding" && !fromHealthCheck
            ? plan === "concierge"
              ? " to talk through your group's application."
              : " to confirm your founding place and explain the refundable deposit."
            : "."}
        </p>
        <p className="mt-4 text-sm text-ink-2">
          While you wait, you can{" "}
          <Link to="/app" className="font-medium underline underline-offset-4">
            explore the demo school
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={onSubmit}
      className={cn("space-y-5", className)}
    >
      {!fromHealthCheck && (
        <fieldset>
          <legend className="text-sm font-medium text-ink">
            What would you like to do?
          </legend>
          <div className="mt-2 grid gap-2 tablet:grid-cols-3">
            {INTENTS.map((o) => (
              <label
                key={o.value}
                className={cn(
                  "relative flex min-h-11 cursor-pointer flex-col rounded-control bg-white px-3.5 py-3 ring-1 transition-colors duration-(--dur-1) ring-inset has-focus-visible:ring-2 has-focus-visible:ring-brand",
                  intent === o.value
                    ? "bg-brand-tint ring-2 ring-brand"
                    : "ring-line-strong hover:bg-surface",
                )}
              >
                <input
                  type="radio"
                  name="intent"
                  value={o.value}
                  checked={intent === o.value}
                  onChange={() => {
                    setIntent(o.value);
                    onIntentChange?.(o.value);
                  }}
                  className="sr-only"
                />
                <span className="text-[0.9375rem] font-medium text-ink">
                  {o.label}
                </span>
                <span className="text-[0.8125rem] text-ink-2">{o.detail}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {intent === "founding" && !fromHealthCheck && (
        <Field label="Plan" optional>
          {(ids) => (
            <Select
              {...ids}
              value={plan}
              onChange={(e) => setPlan(e.target.value as Plan | "")}
            >
              <option value="">Not sure yet</option>
              {(Object.keys(PLAN_LABELS) as Plan[]).map((p) => (
                <option key={p} value={p}>
                  {PLAN_LABELS[p]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}

      <div className="grid gap-5 tablet:grid-cols-2">
        <Field label="Your name" error={errors.name}>
          {(ids) => (
            <Input
              {...ids}
              autoComplete="name"
              maxLength={LIMITS.name}
              value={values.name}
              onChange={set("name")}
            />
          )}
        </Field>
        <Field label="School" error={errors.school}>
          {(ids) => (
            <Input
              {...ids}
              autoComplete="organization"
              maxLength={LIMITS.school}
              value={values.school}
              onChange={set("school")}
            />
          )}
        </Field>
        <Field
          label="Phone"
          hint="We call from a Kenyan number."
          error={errors.phone}
        >
          {(ids) => (
            <Input
              {...ids}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="0712 345 678"
              value={values.phone}
              onChange={set("phone")}
            />
          )}
        </Field>
        <Field label="Email" optional error={errors.email}>
          {(ids) => (
            <Input
              {...ids}
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={LIMITS.email}
              value={values.email}
              onChange={set("email")}
            />
          )}
        </Field>
      </div>

      <Field label="How many learners?" optional>
        {(ids) => (
          <Select
            {...ids}
            value={learners}
            onChange={(e) => setLearners(e.target.value as LearnerBand | "")}
          >
            <option value="">Choose</option>
            {(Object.keys(LEARNER_LABELS) as LearnerBand[]).map((b) => (
              <option key={b} value={b}>
                {LEARNER_LABELS[b]}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <Field
        label={
          intent === "question" && !fromHealthCheck
            ? "Your question"
            : "Anything we should know?"
        }
        optional={intent !== "question" || fromHealthCheck}
        error={errors.message}
      >
        {(ids) => (
          <Textarea
            {...ids}
            maxLength={LIMITS.message}
            value={values.message}
            onChange={set("message")}
          />
        )}
      </Field>

      {/* Honeypot: hidden from people and assistive tech; bots fill it in. */}
      <div
        aria-hidden
        className="absolute -left-[9999px] h-px w-px overflow-hidden"
      >
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <Checkbox
        checked={marketing}
        onChange={(e) => setMarketing(e.target.checked)}
        label="Send me occasional data protection tips for schools by email or SMS. I can stop them at any time."
      />

      <Turnstile
        key={checkKey}
        onToken={(t) => {
          setToken(t);
          if (!t) return;
          setCheckFailed(false);
          // The "still checking" note is obsolete once the token arrives.
          setErrors((e) => (e.form === CHECK_PENDING ? {} : e));
        }}
        onError={() => setCheckFailed(true)}
      />

      {errors.form && (
        <p
          role="alert"
          className="rounded-control bg-red-tint px-4 py-3 text-[0.9375rem] text-red"
        >
          {errors.form}
        </p>
      )}

      <Button type="submit" size="lg" loading={sending} className="w-full">
        {sending
          ? "Sending"
          : fromHealthCheck
            ? "Book my free walkthrough"
            : intent === "founding"
              ? plan === "concierge"
                ? "Send my application"
                : "Reserve my place"
              : intent === "walkthrough"
                ? "Book my walkthrough"
                : "Send my question"}
        {!sending && <ArrowRight aria-hidden className="size-4" />}
      </Button>

      <p className="text-[0.8125rem] text-pretty text-muted">
        We use these details to reply to you
        {fromHealthCheck ? " and prepare your walkthrough" : ""}, and to send
        tips only if you ticked the box. We delete them after 12 months unless
        your school becomes a customer. See our{" "}
        <Link
          to="/privacy"
          className="underline underline-offset-4 hover:text-ink"
        >
          privacy notice
        </Link>
        .
      </p>
    </form>
  );
}
