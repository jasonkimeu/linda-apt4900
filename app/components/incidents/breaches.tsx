import { AlertTriangle, ClipboardCopy, Plus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Chips } from "~/components/ui/chips";
import { ConfirmButton } from "~/components/ui/confirm";
import { Countdown } from "~/components/ui/countdown";
import { useNow } from "~/lib/clock";
import { EmptyState } from "~/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "~/components/ui/field";
import { FormError } from "~/components/ui/form-error";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { Markdown } from "~/components/ui/markdown";
import { Segmented } from "~/components/ui/segmented";
import { Sheet } from "~/components/ui/sheet";
import { useIncidentActions, type Breach, type Incidents } from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import {
  BREACH_KIND_LABELS,
  BREACH_KINDS,
  DEFAULT_HARM,
  isLate,
  odpcReport,
  parentNotice,
  type BreachKind,
} from "../../../convex/lib/breach";
import { BREACH_HOURS, breachDue } from "../../../convex/lib/deadlines";
import {
  DATA_SUBJECT_LABELS,
  DATA_SUBJECTS,
  type DataSubject,
} from "../../../convex/lib/inventory";
import {
  breachReminder,
  copy,
  fromLocalInput,
  toLocalInput,
  when,
} from "./lib";

const WINDOW = BREACH_HOURS * 3_600_000;

/** Moves focus to a heading after the control that had it disappears. */
const focusLater = (id: string) =>
  requestAnimationFrame(() => document.getElementById(id)?.focus());

/** Open breaches whose ODPC clock is running come first, soonest deadline first. */
const clockOf = (b: Breach) =>
  b.status === "open" && b.realRiskOfHarm && b.notifiedOdpcAt === undefined
    ? breachDue(b.discoveredAt)
    : Infinity;

function LogBreachForm({ close }: { close: () => void }) {
  const { logBreach } = useIncidentActions();
  const { pending, error, run } = useRun(close);
  const now = useNow();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<BreachKind>("lost_device");
  const [description, setDescription] = useState("");
  // Follows the clock until edited, so it is never stale.
  const [foundInput, setFound] = useState<string>();
  const found = foundInput ?? toLocalInput(now);
  const [happened, setHappened] = useState("");
  const [data, setData] = useState("");
  const [subjects, setSubjects] = useState<DataSubject[]>([]);
  const [subjectsError, setSubjectsError] = useState<string>();
  const [count, setCount] = useState("");
  const [risk, setRisk] = useState<"yes" | "no">("yes");
  const [recipient, setRecipient] = useState("");
  const [harm, setHarm] = useState("");
  const [containment, setContainment] = useState("");
  const [remedy, setRemedy] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (subjects.length === 0) {
      setSubjectsError("Choose whose data was involved.");
      return;
    }
    void run(() =>
      logBreach({
        title,
        kind,
        description,
        discoveredAt: fromLocalInput(found),
        occurredAt: happened ? fromLocalInput(happened) : undefined,
        dataTypes: data
          .split(/\n|,/)
          .map((x) => x.trim())
          .filter(Boolean),
        subjects,
        affectedCount: Number(count || 0),
        realRiskOfHarm: risk === "yes",
        containment,
        potentialHarm: harm,
        remedy,
        recipient,
      }),
    );
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field
        label="Short title"
        hint="For example: Bursar's laptop stolen. Do not name the people affected."
      >
        {(ids) => (
          <Input
            {...ids}
            required
            minLength={3}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        )}
      </Field>
      <Field label="What kind of breach">
        {(ids) => (
          <Select
            {...ids}
            value={kind}
            onChange={(e) => setKind(e.target.value as BreachKind)}
          >
            {BREACH_KINDS.map((k) => (
              <option key={k} value={k}>
                {BREACH_KIND_LABELS[k]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field
        label="What happened"
        hint="Facts only, including how the school found out. Do not name the people affected."
      >
        {(ids) => (
          <Textarea
            {...ids}
            required
            minLength={10}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="When the school found out (East Africa Time)"
        hint="The 72 hours run from this moment (s. 43(1))."
      >
        {(ids) => (
          <Input
            {...ids}
            type="datetime-local"
            required
            value={found}
            onChange={(e) => setFound(e.target.value)}
          />
        )}
      </Field>
      <Field label="When it happened (East Africa Time)" optional>
        {(ids) => (
          <Input
            {...ids}
            type="datetime-local"
            value={happened}
            onChange={(e) => setHappened(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="Personal data involved"
        hint="One per line or separated by commas, for example: Names, Phone numbers."
      >
        {(ids) => (
          <Textarea
            {...ids}
            maxLength={1700}
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        )}
      </Field>
      <Chips
        legend="Whose data"
        options={DATA_SUBJECTS.map((d) => ({
          value: d,
          label: DATA_SUBJECT_LABELS[d],
        }))}
        value={subjects}
        onChange={(v) => {
          setSubjects(v);
          if (v.length > 0) setSubjectsError(undefined);
        }}
        error={subjectsError}
      />
      <Field label="Roughly how many people">
        {(ids) => (
          <Input
            {...ids}
            type="number"
            inputMode="numeric"
            min={0}
            required
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="Who may have the information"
        optional
        hint="Describe them without naming anyone, for example: a parent in another class. This text appears in the notice to families."
      >
        {(ids) => (
          <Input
            {...ids}
            maxLength={200}
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
          />
        )}
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">
          Is there a real risk of harm to them?
        </legend>
        <Segmented
          label="Real risk of harm"
          options={[
            { value: "yes", label: "Yes, or not sure" },
            { value: "no", label: "No" },
          ]}
          value={risk}
          onChange={setRisk}
        />
        <p className="text-[0.8125rem] text-pretty text-muted">
          Treat it as yes if names or ID numbers were exposed together with
          things like fee balances or debts, health or child-protection details,
          or account passwords (Data Protection (General) Regulations, reg. 37
          and the Second Schedule). If yes, the ODPC must be told within 72
          hours and the people affected in writing (s. 43). If you are not sure,
          treat it as yes.
        </p>
      </fieldset>
      <Field
        label="Potential harm"
        optional
        hint={`If left empty: "${DEFAULT_HARM[kind]}"`}
      >
        {(ids) => (
          <Textarea
            {...ids}
            maxLength={1000}
            value={harm}
            onChange={(e) => setHarm(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="What you have done to reduce the harm"
        optional
        hint="For example: passwords changed, device wiped, message deleted."
      >
        {(ids) => (
          <Textarea
            {...ids}
            maxLength={2000}
            value={containment}
            onChange={(e) => setContainment(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="What you will do so it cannot happen again"
        optional
        hint="For example: staff briefing, encryption on laptops."
      >
        {(ids) => (
          <Textarea
            {...ids}
            maxLength={2000}
            value={remedy}
            onChange={(e) => setRemedy(e.target.value)}
          />
        )}
      </Field>
      <FormError message={error} />
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Log the breach and start the clock
      </Button>
    </form>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState<boolean | null>(null);
  useEffect(() => {
    if (done === null) return;
    const t = setTimeout(() => setDone(null), 2500);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <>
      <Button variant="secondary" onClick={() => void copy(text).then(setDone)}>
        <ClipboardCopy aria-hidden className="size-4" />
        {done === null ? label : done ? "Copied" : "Copy failed"}
      </Button>
      <span role="status" className="sr-only">
        {done === null
          ? ""
          : done
            ? "Copied"
            : "Copy failed: select the text instead"}
      </span>
    </>
  );
}

function RecordOdpc({ b }: { b: Breach }) {
  const { recordOdpcNotice } = useIncidentActions();
  const { pending, error, run } = useRun(() => focusLater("step-odpc"));
  const now = useNow();
  // Follows the clock until edited: the report is often submitted minutes
  // after the sheet opened, and a stale default could hide a late report.
  const [atInput, setAt] = useState<string>();
  const at = atInput ?? toLocalInput(now);
  const [reference, setReference] = useState("");
  const [reasons, setReasons] = useState("");
  const time = fromLocalInput(at);
  const late =
    Number.isFinite(time) &&
    isLate({ discoveredAt: b.discoveredAt, notifiedOdpcAt: time }, 0);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() =>
      recordOdpcNotice({
        id: b._id,
        at: time,
        reference: reference || undefined,
        lateReasons: late ? reasons : undefined,
      }),
    );
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="When you submitted it (East Africa Time)">
        {(ids) => (
          <Input
            {...ids}
            type="datetime-local"
            required
            value={at}
            onChange={(e) => setAt(e.target.value)}
          />
        )}
      </Field>
      <Field label="ODPC reference" optional>
        {(ids) => (
          <Input
            {...ids}
            maxLength={80}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        )}
      </Field>
      {late && (
        <Field
          label="Reasons for the delay"
          hint="Required: the report is after 72 hours (s. 43(2))."
        >
          {(ids) => (
            <Textarea
              {...ids}
              required
              minLength={10}
              maxLength={1000}
              value={reasons}
              onChange={(e) => setReasons(e.target.value)}
            />
          )}
        </Field>
      )}
      <FormError message={error} />
      <Button type="submit" loading={pending}>
        Record the ODPC report
      </Button>
    </form>
  );
}

function RecordNotice({ b }: { b: Breach }) {
  const { recordSubjectsNotified } = useIncidentActions();
  const { pending, error, run } = useRun(() => focusLater("step-notice"));
  const now = useNow();
  const [atInput, setAt] = useState<string>();
  const at = atInput ?? toLocalInput(now);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() =>
      recordSubjectsNotified({ id: b._id, at: fromLocalInput(at) }),
    );
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="When you sent it (East Africa Time)">
        {(ids) => (
          <Input
            {...ids}
            type="datetime-local"
            required
            value={at}
            onChange={(e) => setAt(e.target.value)}
          />
        )}
      </Field>
      <FormError message={error} />
      <Button type="submit" loading={pending}>
        Record the notice as sent
      </Button>
    </form>
  );
}

const stepHeading =
  "text-[1.0625rem] font-semibold text-ink focus:outline-none";

function BreachDetail({
  b,
  contacts,
  canManage,
}: {
  b: Breach;
  contacts: Incidents["contacts"];
  canManage: boolean;
}) {
  const actions = useIncidentActions();
  const closing = useRun(() => focusLater("breach-status"));
  const now = useNow();
  const facts = { ...b, loggedAt: b._creationTime };
  const report = odpcReport(facts, contacts, now);
  const notice = parentNotice(facts, contacts);
  const open = b.status === "open";
  const needsReport = b.realRiskOfHarm && b.notifiedOdpcAt === undefined;
  const late = isLate(b, now);
  return (
    <div className="space-y-7">
      <div
        id="breach-status"
        tabIndex={-1}
        className="flex flex-wrap gap-2 focus:outline-none"
      >
        <Badge tone={open ? (b.realRiskOfHarm ? "red" : "amber") : "brand"}>
          {open ? "Open" : `Closed ${when(b.closedAt)}`}
        </Badge>
        <Badge>{BREACH_KIND_LABELS[b.kind]}</Badge>
      </div>
      {open && needsReport && (
        <Countdown deadline={breachDue(b.discoveredAt)} windowMs={WINDOW} />
      )}
      {!canManage && open && (
        <p className="text-sm text-muted">
          A data lead or owner records the report and the notice, and closes
          breaches.
        </p>
      )}
      {!contacts.dataLead && (
        <p className="rounded-group bg-amber-tint px-4 py-3 text-sm text-pretty text-ink">
          No data lead is named, so the report and the notice give only the
          school's office details. Name one in Settings.
        </p>
      )}

      <section aria-labelledby="step-odpc" className="space-y-3">
        <h3 id="step-odpc" tabIndex={-1} className={stepHeading}>
          1. Report to the ODPC
        </h3>
        <p className="text-[0.9375rem] text-pretty text-ink-2">
          {b.notifiedOdpcAt !== undefined
            ? `Reported ${when(b.notifiedOdpcAt)}${b.odpcReference ? `, reference ${b.odpcReference}` : ""}.${b.lateReasons ? ` Reasons for the delay: ${b.lateReasons}` : ""}`
            : !b.realRiskOfHarm
              ? "No report is required when there is no real risk of harm, but this record stays as evidence. Report anyway if the risk changes."
              : late
                ? "The 72 hours have passed. Submit the notification on the ODPC's portal now and give the reasons for the delay (s. 43(2)). Every field below is ready to copy, in the order of reg. 38(1)."
                : "Submit the breach notification on the ODPC's portal without delay, within 72 hours of finding out. Every field below is ready to copy, in the order of reg. 38(1)."}
        </p>
        <InsetGroup>
          {report.map((r) => (
            <InsetRow key={r.field} label={r.field} subtitle={r.value} />
          ))}
        </InsetGroup>
        <CopyButton
          label="Copy the report"
          text={report.map((r) => `${r.field}: ${r.value}`).join("\n")}
        />
        {canManage && open && b.notifiedOdpcAt === undefined && (
          <RecordOdpc b={b} />
        )}
      </section>

      <section aria-labelledby="step-notice" className="space-y-3">
        <h3 id="step-notice" tabIndex={-1} className={stepHeading}>
          2. Tell the people affected
        </h3>
        <p className="text-[0.9375rem] text-pretty text-ink-2">
          {b.subjectsNotifiedAt !== undefined
            ? `Written notice sent ${when(b.subjectsNotifiedAt)}.`
            : "Where there is a real risk of harm, the Act requires a written notice to the people affected within a reasonably practical time, unless they cannot be identified (s. 43(1)(b)). Review this draft, then send it by letter, email or the school's usual channel."}
        </p>
        <Card className="bg-white">
          <Markdown text={notice} level={4} />
        </Card>
        <CopyButton label="Copy the notice" text={notice} />
        {canManage && open && b.subjectsNotifiedAt === undefined && (
          <RecordNotice b={b} />
        )}
      </section>

      {canManage && open && (
        <section aria-labelledby="step-close" className="space-y-3">
          <h3 id="step-close" className={stepHeading}>
            3. Close the breach
          </h3>
          {needsReport ? (
            <p className="text-[0.9375rem] text-ink-2">
              Record the ODPC report first: there is a real risk of harm.
            </p>
          ) : (
            <>
              <p className="text-[0.9375rem] text-ink-2">
                Close it once it is contained and reported. It stays in the log.
              </p>
              <ConfirmButton
                tone="secondary"
                loading={closing.pending}
                title="Close this breach?"
                description={
                  b.realRiskOfHarm && b.subjectsNotifiedAt === undefined
                    ? "You have not recorded the notice to the people affected. The Act requires it unless they cannot be identified or the data was protected, for example encrypted (s. 43); give your grounds to the ODPC (reg. 38(2)). The breach moves to the closed log and cannot be changed."
                    : "It moves to the closed log. You cannot change it afterwards."
                }
                confirmLabel="Close breach"
                onConfirm={() =>
                  closing.run(() => actions.closeBreach({ id: b._id }))
                }
              >
                Close the breach
              </ConfirmButton>
              <FormError message={closing.error} />
            </>
          )}
        </section>
      )}

      <InsetGroup header="Logged" headerLevel="h3">
        <InsetRow label="Found out" subtitle={when(b.discoveredAt)} />
        <InsetRow label="What happened" subtitle={b.description} />
        <InsetRow
          label="People affected"
          subtitle={`About ${b.affectedCount}`}
        />
        <InsetRow
          label="Real risk of harm"
          subtitle={b.realRiskOfHarm ? "Yes" : "No"}
        />
      </InsetGroup>
    </div>
  );
}

export function BreachesPanel({
  data,
  canLog,
  canManage,
}: {
  data: Incidents;
  canLog: boolean;
  canManage: boolean;
}) {
  const [logging, setLogging] = useState(false);
  const [openId, setOpenId] = useState<Breach["_id"] | null>(null);
  const now = useNow();
  const open = data.breaches
    .filter((b) => b.status === "open")
    .sort((a, b) => clockOf(a) - clockOf(b) || b.discoveredAt - a.discoveredAt);
  const closed = data.breaches.filter((b) => b.status === "closed");
  const shown = data.breaches.find((b) => b._id === openId);

  return (
    <div className="space-y-6">
      <p className="text-[0.9375rem] text-pretty text-ink-2">
        Log a breach as soon as you find out. If there is a real risk of harm,
        the ODPC must be told within 72 hours, and the people affected in
        writing (Data Protection Act, s. 43). Linda keeps the clock and drafts
        both.
      </p>
      {canLog && data.enabled ? (
        <Button onClick={() => setLogging(true)}>
          <Plus aria-hidden className="size-4" />
          Log a breach
        </Button>
      ) : (
        !canLog && (
          <p className="text-sm text-muted">
            Viewers can read the log. Staff, data leads and owners log breaches.
          </p>
        )
      )}

      {open.length === 0 && closed.length === 0 ? (
        <EmptyState
          title="No breaches logged"
          description="Lost laptops, messages sent to the wrong parent, photos shared by mistake: log them here, even small ones."
        />
      ) : (
        open.length > 0 && (
          <section aria-labelledby="breaches-open" className="space-y-3">
            <h2
              id="breaches-open"
              className="px-4 text-xs font-medium tracking-wide text-muted uppercase"
            >
              Open
            </h2>
            <div className="grid gap-3 tablet:grid-cols-2">
              {open.map((b) => {
                const clock = clockOf(b) !== Infinity;
                const reminder = clock
                  ? breachReminder(b.discoveredAt, now)
                  : null;
                return (
                  <Card key={b._id} className="space-y-3 p-4">
                    <div className="flex flex-wrap gap-2">
                      <Badge tone={clock ? "red" : "amber"}>
                        {clock ? "Report to the ODPC" : "Open"}
                      </Badge>
                    </div>
                    <p className="text-[0.9375rem] font-medium text-ink">
                      {b.title}
                    </p>
                    {clock && (
                      <Countdown
                        deadline={breachDue(b.discoveredAt)}
                        windowMs={WINDOW}
                      />
                    )}
                    {reminder && (
                      <p className="flex gap-2 text-sm text-ink-2">
                        <AlertTriangle
                          aria-hidden
                          className="mt-0.5 size-4 shrink-0 text-amber"
                        />
                        {reminder}
                      </p>
                    )}
                    {!clock && (
                      <p className="text-sm text-muted">
                        {b.notifiedOdpcAt !== undefined
                          ? `Reported to the ODPC ${when(b.notifiedOdpcAt)}`
                          : "No real risk of harm recorded"}
                      </p>
                    )}
                    <Button
                      variant="secondary"
                      onClick={() => setOpenId(b._id)}
                    >
                      Open the response
                    </Button>
                  </Card>
                );
              })}
            </div>
          </section>
        )
      )}

      {closed.length > 0 && (
        <InsetGroup header="Closed" headerLevel="h2">
          {closed.map((b) => (
            <InsetRow
              key={b._id}
              label={b.title}
              subtitle={`Found ${when(b.discoveredAt)} · closed ${when(b.closedAt)}`}
              onPress={() => setOpenId(b._id)}
            />
          ))}
        </InsetGroup>
      )}

      <Sheet open={logging} onOpenChange={setLogging} title="Log a breach">
        {logging && <LogBreachForm close={() => setLogging(false)} />}
      </Sheet>
      <Sheet
        open={!!shown}
        onOpenChange={(o) => !o && setOpenId(null)}
        title={shown?.title ?? "Breach"}
      >
        {shown && (
          <BreachDetail
            key={shown._id}
            b={shown}
            contacts={data.contacts}
            canManage={canManage && data.enabled}
          />
        )}
      </Sheet>
    </div>
  );
}
