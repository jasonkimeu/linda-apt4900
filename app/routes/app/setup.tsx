import { ArrowLeft, Check } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { Logo, LogoMark } from "~/components/brand/logo";
import { Button } from "~/components/ui/button";
import { Chips } from "~/components/ui/chips";
import { Field, Input, Select } from "~/components/ui/field";
import { FormError } from "~/components/ui/form-error";
import { ProgressRing } from "~/components/ui/progress-ring";
import {
  useActions,
  useCreateSchool,
  useReadiness,
  useSchoolState,
} from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import { cn } from "~/lib/cn";
import { IS_DEMO } from "~/lib/env";
import {
  ACTIVITY_TEMPLATES,
  COUNTIES,
  LEGAL_ESTABLISHMENT_LABELS,
  LEGAL_ESTABLISHMENTS,
  MEASURE_TEMPLATES,
  SUPPLIER_TEMPLATES,
  TURNOVER_BANDS,
  TURNOVER_LABELS,
  type LegalEstablishment,
  type TurnoverBand,
} from "../../../convex/lib/inventory";

export const meta = () => [{ title: "Set up your school · Linda" }];

const STEPS = [
  "School",
  "Profile",
  "Data",
  "Suppliers",
  "Safeguards",
  "Done",
] as const;

/** What most Kenyan private schools do; the school unticks what does not apply. */
const DEFAULT_ACTIVITIES = [
  "admissions",
  "learner_records",
  "national_reporting",
  "fees",
  "health",
  "photos",
  "parent_communication",
  "staff_hr",
];
const DEFAULT_SUPPLIERS = ["sms_system", "mpesa", "bulk_sms"];
const DEFAULT_MEASURES = [
  "unauthorised_access",
  "lost_device",
  "paper_files",
  "photos_without_consent",
];

function Step({
  title,
  intro,
  children,
  headingRef,
}: {
  title: string;
  intro: ReactNode;
  children: ReactNode;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-[1.75rem] leading-tight font-bold tracking-tight text-balance text-ink outline-none tablet:text-[2rem]"
        >
          {title}
        </h1>
        <p className="text-[0.9375rem] text-pretty text-ink-2">{intro}</p>
      </div>
      {children}
    </div>
  );
}

/** Shown when the person comes back to a step they already saved. */
function AlreadyAdded({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p className="rounded-control bg-surface px-3 py-2 text-sm text-ink-2">
      These are already in your inventory. Unticking here does not remove them;
      remove extras later in Inventory.
    </p>
  );
}

/**
 * Guided setup (docs/ARCHITECTURE.md §6.1): about 20 minutes of plain
 * questions that pre-fill the inventory from Kenyan school templates.
 */
export default function Setup() {
  const navigate = useNavigate();
  const createSchool = useCreateSchool();
  const actions = useActions();
  const readiness = useReadiness();
  const state = useSchoolState();
  const [step, setStep] = useState(0);
  /** Steps already saved: going back to one cannot undo what it added. */
  const [saved, setSaved] = useState<number[]>([]);
  const { pending: saving, error, run: save, clearError } = useRun();
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  /** Set once this wizard has created the school, so it never redirects itself away. */
  const [created, setCreated] = useState(false);

  const [school, setSchool] = useState({
    name: "",
    county: "Nairobi City",
    yourName: "",
  });
  const [profile, setProfile] = useState({
    legalEstablishment: "company" as LegalEstablishment,
    staffCount: "",
    turnoverBand: "" as TurnoverBand | "",
    learnerCount: "",
    postalAddress: "",
    phone: "",
    email: "",
  });
  const [activities, setActivities] = useState<string[]>(DEFAULT_ACTIVITIES);
  const [suppliers, setSuppliers] = useState<string[]>(DEFAULT_SUPPLIERS);
  const [measures, setMeasures] = useState<string[]>(DEFAULT_MEASURES);

  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  const run = async (fn: () => Promise<unknown>) => {
    if (await save(fn)) {
      moved.current = true;
      setSaved((d) => (d.includes(step) ? d : [...d, step]));
      setStep((s) => s + 1);
    }
  };

  // Someone who already has a school (a reload mid-setup, or an old link)
  // goes to Home rather than creating a second school by accident. The demo
  // lets visitors try setup, which replaces the demo school.
  // Convex shows the new school in `mine` before `create` resolves, hence `saving`.
  if (step === 0 && !IS_DEMO && !saving && !created) {
    if (state.status === "ready") return <Navigate to="/app" replace />;
    if (state.status === "loading")
      return (
        <div className="grid min-h-dvh place-items-center" aria-busy="true">
          <LogoMark className="size-9 animate-pulse" />
          <span className="sr-only">Loading</span>
        </div>
      );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === 0)
      void run(async () => {
        await createSchool(school);
        setCreated(true);
      });
    else if (step === 1)
      void run(() =>
        actions.updateProfile({
          legalEstablishment: profile.legalEstablishment,
          staffCount:
            profile.staffCount === "" ? undefined : Number(profile.staffCount),
          turnoverBand: profile.turnoverBand || undefined,
          learnerCount:
            profile.learnerCount === ""
              ? undefined
              : Number(profile.learnerCount),
          postalAddress: profile.postalAddress,
          phone: profile.phone,
          email: profile.email,
        }),
      );
    else if (step === 2)
      void run(() =>
        actions.addTemplates({
          activityKeys: activities,
          supplierKeys: [],
          measureKeys: [],
        }),
      );
    else if (step === 3)
      void run(() =>
        actions.addTemplates({
          activityKeys: [],
          supplierKeys: suppliers,
          measureKeys: [],
        }),
      );
    else if (step === 4)
      void run(() =>
        actions.addTemplates({
          activityKeys: [],
          supplierKeys: [],
          measureKeys: measures,
        }),
      );
  };

  const back = () => {
    clearError();
    moved.current = true;
    setStep((s) => Math.max(1, s - 1));
  };

  let body: ReactNode;
  if (step === 0)
    body = (
      <Step
        headingRef={heading}
        title="Let's set up your school"
        intro="About 20 minutes of plain questions. You can change every answer later."
      >
        {IS_DEMO && (
          <p className="rounded-control bg-amber-tint px-3 py-2 text-sm text-ink-2">
            This is the demo: a new school replaces Mwangaza Academy until you
            reload the page. Nothing is saved.
          </p>
        )}
        <Field label="School name">
          {(ids) => (
            <Input
              {...ids}
              required
              autoComplete="organization"
              value={school.name}
              onChange={(e) => setSchool({ ...school, name: e.target.value })}
            />
          )}
        </Field>
        <Field label="County">
          {(ids) => (
            <Select
              {...ids}
              value={school.county}
              onChange={(e) => setSchool({ ...school, county: e.target.value })}
            >
              {COUNTIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Your name" hint="You become the school's owner in Linda.">
          {(ids) => (
            <Input
              {...ids}
              required
              autoComplete="name"
              value={school.yourName}
              onChange={(e) =>
                setSchool({ ...school, yourName: e.target.value })
              }
            />
          )}
        </Field>
      </Step>
    );
  else if (step === 1)
    body = (
      <Step
        headingRef={heading}
        title="A few details for registration"
        intro="The ODPC's registration form asks for these. Staff count and turnover set your fee category."
      >
        <div className="grid gap-5 tablet:grid-cols-2">
          <Field label="Legal form">
            {(ids) => (
              <Select
                {...ids}
                value={profile.legalEstablishment}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    legalEstablishment: e.target.value as LegalEstablishment,
                  })
                }
              >
                {LEGAL_ESTABLISHMENTS.map((l) => (
                  <option key={l} value={l}>
                    {LEGAL_ESTABLISHMENT_LABELS[l]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Learners" optional>
            {(ids) => (
              <Input
                {...ids}
                type="number"
                inputMode="numeric"
                min={0}
                value={profile.learnerCount}
                onChange={(e) =>
                  setProfile({ ...profile, learnerCount: e.target.value })
                }
              />
            )}
          </Field>
          <Field label="Staff, all employees">
            {(ids) => (
              <Input
                {...ids}
                required
                type="number"
                inputMode="numeric"
                min={0}
                value={profile.staffCount}
                onChange={(e) =>
                  setProfile({ ...profile, staffCount: e.target.value })
                }
              />
            )}
          </Field>
          <Field label="Last year's turnover">
            {(ids) => (
              <Select
                {...ids}
                required
                value={profile.turnoverBand}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    turnoverBand: e.target.value as TurnoverBand,
                  })
                }
              >
                <option value="">Choose</option>
                {TURNOVER_BANDS.map((b) => (
                  <option key={b} value={b}>
                    {TURNOVER_LABELS[b]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Postal address" className="tablet:col-span-2">
            {(ids) => (
              <Input
                {...ids}
                required
                autoComplete="street-address"
                value={profile.postalAddress}
                onChange={(e) =>
                  setProfile({ ...profile, postalAddress: e.target.value })
                }
                placeholder="P.O. Box 12345-00100, Nairobi"
              />
            )}
          </Field>
          <Field label="School phone">
            {(ids) => (
              <Input
                {...ids}
                required
                type="tel"
                inputMode="tel"
                value={profile.phone}
                onChange={(e) =>
                  setProfile({ ...profile, phone: e.target.value })
                }
                placeholder="020 123 4567"
              />
            )}
          </Field>
          <Field label="School email">
            {(ids) => (
              <Input
                {...ids}
                required
                type="email"
                inputMode="email"
                value={profile.email}
                onChange={(e) =>
                  setProfile({ ...profile, email: e.target.value })
                }
              />
            )}
          </Field>
        </div>
      </Step>
    );
  else if (step === 2)
    body = (
      <Step
        headingRef={heading}
        title="What does your school collect?"
        intro="Untick anything your school does not do. Each one becomes an editable record in your inventory."
      >
        <AlreadyAdded show={saved.includes(2)} />
        <Chips
          legend="Processing activities"
          options={ACTIVITY_TEMPLATES.map((t) => ({
            value: t.key,
            label: t.name,
          }))}
          value={activities}
          onChange={setActivities}
        />
      </Step>
    );
  else if (step === 3)
    body = (
      <Step
        headingRef={heading}
        title="Who do you share it with?"
        intro="Apps and companies that hold your school's data. You can add others later."
      >
        <AlreadyAdded show={saved.includes(3)} />
        <Chips
          legend="Suppliers"
          options={SUPPLIER_TEMPLATES.map((t) => ({
            value: t.key,
            label: t.name,
          }))}
          value={suppliers}
          onChange={setSuppliers}
        />
      </Step>
    );
  else if (step === 4)
    body = (
      <Step
        headingRef={heading}
        title="How do you keep it safe?"
        intro="Choose the risks your school guards against. The ODPC's form asks for these (Section 5)."
      >
        <AlreadyAdded show={saved.includes(4)} />
        <Chips
          legend="Risks and safeguards"
          options={MEASURE_TEMPLATES.map((t) => ({
            value: t.key,
            label: t.risk,
          }))}
          value={measures}
          onChange={setMeasures}
        />
      </Step>
    );
  else
    body = (
      <Step
        headingRef={heading}
        title="Your school is set up"
        intro="Here is where you stand. Home shows the steps that remain before you register."
      >
        <div className="flex items-start gap-5 rounded-card bg-surface p-5">
          {readiness && (
            <ProgressRing
              value={readiness.score / 100}
              label="Registration readiness"
            />
          )}
          {readiness && (
            <div className="min-w-0 space-y-1.5">
              <p className="text-[0.9375rem] font-medium text-ink">
                {readiness.items.some((i) => !i.done)
                  ? "Still to do"
                  : "Ready to register"}
              </p>
              <ul className="space-y-1 text-[0.9375rem] text-pretty text-ink-2">
                {readiness.items
                  .filter((i) => !i.done)
                  .map((i) => (
                    <li key={i.key}>{i.title}</li>
                  ))}
              </ul>
            </div>
          )}
        </div>
        <Button size="lg" className="w-full" onClick={() => navigate("/app")}>
          Go to Home
        </Button>
      </Step>
    );

  return (
    <div className="min-h-dvh bg-bg pt-[env(safe-area-inset-top)]">
      <header className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
        {step > 1 && step < 5 ? (
          <button
            type="button"
            onClick={back}
            className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-[1.0625rem] text-brand"
          >
            <ArrowLeft aria-hidden className="size-5" />
            Back
          </button>
        ) : (
          <Link
            to="/"
            aria-label="Linda home"
            className="inline-flex min-h-11 items-center"
          >
            <Logo />
          </Link>
        )}
        <p
          className={cn(
            "font-mono text-sm text-muted tabular-nums",
            step === 5 && "invisible",
          )}
        >
          <span aria-hidden>{Math.min(step + 1, 5)} / 5</span>
          <span className="sr-only">Step {Math.min(step + 1, 5)} of 5</span>
        </p>
      </header>
      <ol
        aria-label="Setup progress"
        className="mx-auto flex max-w-xl gap-1.5 px-4"
      >
        {STEPS.slice(0, 5).map((s, i) => (
          <li
            key={s}
            aria-current={i === step ? "step" : undefined}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors duration-(--dur-3)",
              i <= step ? "bg-brand" : "bg-surface-2",
            )}
          >
            <span className="sr-only">
              {s}
              {i < step ? ", done" : ""}
            </span>
          </li>
        ))}
      </ol>
      <main className="mx-auto max-w-xl px-4 pt-8 pb-[calc(env(safe-area-inset-bottom)+2rem)]">
        <form onSubmit={submit} className="space-y-6" key={step}>
          {body}
          <FormError message={error} />
          {step < 5 && (
            <Button type="submit" size="lg" className="w-full" loading={saving}>
              {step === 0 ? "Create school" : "Continue"}
              {step > 0 && !saving && <Check aria-hidden className="size-4" />}
            </Button>
          )}
        </form>
      </main>
    </div>
  );
}
