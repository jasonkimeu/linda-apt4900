import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Countdown } from "~/components/ui/countdown";
import { useNow } from "~/lib/clock";
import { EmptyState } from "~/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "~/components/ui/field";
import { FormError } from "~/components/ui/form-error";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { Segmented } from "~/components/ui/segmented";
import { Sheet } from "~/components/ui/sheet";
import {
  useIncidentActions,
  type DataRequest,
  type Incidents,
} from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import {
  deadlineState,
  eatDate,
  REQUEST_RULES,
  REQUEST_TYPES,
  type RequestType,
} from "../../../convex/lib/deadlines";
import {
  DATA_SUBJECT_LABELS,
  DATA_SUBJECTS,
  type DataSubject,
} from "../../../convex/lib/inventory";
import {
  REQUEST_CHANNEL_LABELS,
  REQUEST_CHANNELS,
  type RequestChannel,
} from "../../../convex/lib/requests";
import { day, fromLocalInput, STATE, toLocalInput, when } from "./lib";

function LogRequestForm({ close }: { close: () => void }) {
  const { logRequest } = useIncidentActions();
  const { pending, error, run } = useRun(close);
  const [type, setType] = useState<RequestType>("access");
  const [subject, setSubject] = useState<DataSubject>("parents_guardians");
  const [channel, setChannel] = useState<RequestChannel>("in_person");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [details, setDetails] = useState("");
  const now = useNow();
  const [receivedInput, setReceived] = useState<string>();
  const received = receivedInput ?? toLocalInput(now);
  const rule = REQUEST_RULES[type];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() =>
      logRequest({
        type,
        subject,
        channel,
        requesterName: name,
        contact,
        details,
        receivedAt: fromLocalInput(received),
      }),
    );
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field
        label="What they are asking for"
        hint={`Answer within ${rule.days} days of receipt (Data Protection (General) Regulations, 2021, ${rule.source}). The day it arrives does not count, and a deadline on a Sunday or public holiday moves to the next day that is neither. ${type === "portability" ? "The 30 days run once any fee the school charges is paid." : "This request is free of charge."}`}
      >
        {(ids) => (
          <Select
            {...ids}
            value={type}
            onChange={(e) => setType(e.target.value as RequestType)}
          >
            {REQUEST_TYPES.map((t) => (
              <option key={t} value={t}>
                {REQUEST_RULES[t].label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Whose data">
        {(ids) => (
          <Select
            {...ids}
            value={subject}
            onChange={(e) => setSubject(e.target.value as DataSubject)}
          >
            {DATA_SUBJECTS.map((d) => (
              <option key={d} value={d}>
                {DATA_SUBJECT_LABELS[d]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Name of the person asking">
        {(ids) => (
          <Input
            {...ids}
            required
            minLength={2}
            maxLength={80}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <Field label="Phone or email to reply to">
        {(ids) => (
          <Input
            {...ids}
            required
            minLength={5}
            maxLength={120}
            autoComplete="off"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
          />
        )}
      </Field>
      <Field label="How it arrived">
        {(ids) => (
          <Select
            {...ids}
            value={channel}
            onChange={(e) => setChannel(e.target.value as RequestChannel)}
          >
            {REQUEST_CHANNELS.map((c) => (
              <option key={c} value={c}>
                {REQUEST_CHANNEL_LABELS[c]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="When it arrived (East Africa Time)">
        {(ids) => (
          <Input
            {...ids}
            type="datetime-local"
            required
            value={received}
            onChange={(e) => setReceived(e.target.value)}
          />
        )}
      </Field>
      <Field label="Details" optional>
        {(ids) => (
          <Textarea
            {...ids}
            maxLength={1000}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        )}
      </Field>
      <FormError message={error} />
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Log the request
      </Button>
    </form>
  );
}

function CloseRequestForm({ r }: { r: DataRequest }) {
  const { closeRequest } = useIncidentActions();
  const { pending, error, run } = useRun(() =>
    requestAnimationFrame(() =>
      document.getElementById("request-status")?.focus(),
    ),
  );
  const [status, setStatus] = useState<"completed" | "refused">("completed");
  const [outcome, setOutcome] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => closeRequest({ id: r._id, status, outcome }));
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">Outcome</legend>
        <Segmented
          label="Outcome"
          options={[
            { value: "completed", label: "Done" },
            { value: "refused", label: "Refused" },
          ]}
          value={status}
          onChange={setStatus}
        />
      </fieldset>
      <Field
        label={status === "completed" ? "What you did" : "Why you refused"}
        hint={
          status === "refused"
            ? "Tell the person in writing, with the reason, within 7 days (14 for a restriction request), and that they can complain to the ODPC."
            : "For example: gave a printed copy at the office."
        }
      >
        {(ids) => (
          <Textarea
            {...ids}
            required
            minLength={3}
            maxLength={1000}
            value={outcome}
            onChange={(e) => setOutcome(e.target.value)}
          />
        )}
      </Field>
      <FormError message={error} />
      <Button type="submit" loading={pending}>
        Close the request
      </Button>
    </form>
  );
}

function stateOf(r: DataRequest, now: number) {
  return deadlineState(r.receivedAt, r.dueAt, now, r.closedAt);
}

/** The legal deadline, saying when it moved past a Sunday or public holiday. */
function deadlineText(r: DataRequest) {
  const rule = REQUEST_RULES[r.type];
  const moved =
    eatDate(r.dueAt) !== eatDate(r.receivedAt + rule.days * 86_400_000);
  return `${day(r.dueAt)}, end of day (${rule.days} days, ${rule.source}${moved ? "; moved past a Sunday or public holiday" : ""})`;
}

export function RequestsPanel({
  data,
  canLog,
  canManage,
}: {
  data: Incidents;
  canLog: boolean;
  canManage: boolean;
}) {
  const [logging, setLogging] = useState(false);
  const [openId, setOpenId] = useState<DataRequest["_id"] | null>(null);
  const now = useNow();
  const open = data.requests
    .filter((r) => r.status === "open")
    .sort((a, b) => a.dueAt - b.dueAt);
  const closed = data.requests.filter((r) => r.status !== "open");
  const shown = data.requests.find((r) => r._id === openId);

  return (
    <div className="space-y-6">
      <p className="text-[0.9375rem] text-pretty text-ink-2">
        Parents, learners and staff can ask to see, correct or delete their
        information, or object to its use (Data Protection Act, s. 26). Log each
        request the day it arrives: Linda sets the legal deadline.
      </p>
      {canLog && data.enabled ? (
        <Button onClick={() => setLogging(true)}>
          <Plus aria-hidden className="size-4" />
          Log a request
        </Button>
      ) : (
        !canLog && (
          <p className="text-sm text-muted">
            Viewers can read the log. Staff, data leads and owners log requests.
          </p>
        )
      )}

      {data.requests.length === 0 ? (
        <EmptyState
          title="No requests logged"
          description="When a parent asks for their child's records, or to correct or delete something, log it here."
        />
      ) : (
        <>
          {open.length > 0 && (
            <InsetGroup header="Open" headerLevel="h2">
              {open.map((r) => {
                const st = STATE[stateOf(r, now)];
                return (
                  <InsetRow
                    key={r._id}
                    label={`${REQUEST_RULES[r.type].label}: ${r.requesterName}`}
                    subtitle={`Due ${day(r.dueAt)} · ${REQUEST_RULES[r.type].source}`}
                    accessory={<Badge tone={st.tone}>{st.label}</Badge>}
                    onPress={() => setOpenId(r._id)}
                  />
                );
              })}
            </InsetGroup>
          )}
          {closed.length > 0 && (
            <InsetGroup header="Closed" headerLevel="h2">
              {closed.map((r) => (
                <InsetRow
                  key={r._id}
                  label={`${REQUEST_RULES[r.type].label}: ${r.requesterName}`}
                  subtitle={`${r.status === "completed" ? "Done" : "Refused"} ${day(r.closedAt)}${r.closedAt && r.closedAt > r.dueAt ? " · after the deadline" : ""}`}
                  onPress={() => setOpenId(r._id)}
                />
              ))}
            </InsetGroup>
          )}
        </>
      )}

      <Sheet open={logging} onOpenChange={setLogging} title="Log a request">
        {logging && <LogRequestForm close={() => setLogging(false)} />}
      </Sheet>
      <Sheet
        open={!!shown}
        onOpenChange={(o) => !o && setOpenId(null)}
        title={shown ? REQUEST_RULES[shown.type].label : "Request"}
      >
        {shown && (
          <div className="space-y-6">
            <div
              id="request-status"
              tabIndex={-1}
              className="focus:outline-none"
            >
              <Badge tone={STATE[stateOf(shown, now)].tone}>
                {shown.status === "open"
                  ? STATE[stateOf(shown, now)].label
                  : shown.status === "completed"
                    ? "Done"
                    : "Refused"}
              </Badge>
            </div>
            {shown.status === "open" && (
              <Countdown
                deadline={shown.dueAt}
                windowMs={shown.dueAt - shown.receivedAt}
              />
            )}
            <InsetGroup>
              <InsetRow label="From" subtitle={shown.requesterName} />
              <InsetRow
                label="Reply to"
                subtitle={shown.contact || "Visible to staff"}
              />
              <InsetRow
                label="Whose data"
                subtitle={DATA_SUBJECT_LABELS[shown.subject]}
              />
              <InsetRow
                label="Received"
                subtitle={`${when(shown.receivedAt)} · ${REQUEST_CHANNEL_LABELS[shown.channel]}`}
              />
              <InsetRow label="Legal deadline" subtitle={deadlineText(shown)} />
              {shown.status !== "open" && (
                <InsetRow
                  label={shown.status === "completed" ? "Done" : "Refused"}
                  subtitle={`${when(shown.closedAt)}${shown.closedAt && shown.closedAt > shown.dueAt ? ", after the deadline" : ""}`}
                />
              )}
              {shown.details && (
                <InsetRow label="Details" subtitle={shown.details} />
              )}
              {shown.outcome && (
                <InsetRow label="Outcome" subtitle={shown.outcome} />
              )}
            </InsetGroup>
            {shown.status === "open" && canManage && data.enabled && (
              <CloseRequestForm key={shown._id} r={shown} />
            )}
            {shown.status === "open" && !canManage && (
              <p className="text-sm text-muted">
                A data lead or owner closes requests.
              </p>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
