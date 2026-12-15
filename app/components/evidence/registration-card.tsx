import { BadgeCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Field, Input } from "~/components/ui/field";
import { Sheet } from "~/components/ui/sheet";
import { useActions, useSchoolState } from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import { useNow } from "~/lib/clock";
import {
  registrationStatus,
  type RegistrationStatus,
} from "../../../convex/lib/evidence";
import { ROLE_RANK } from "../../../convex/lib/inventory";
import { dayEat, STATUS } from "./lib";

/** The expiry date as YYYY-MM-DD in East Africa Time, for a date input. */
const toDateInput = (at?: number) =>
  at === undefined
    ? ""
    : new Date(at + 3 * 3_600_000).toISOString().slice(0, 10);

function RegistrationForm({ close }: { close: () => void }) {
  const state = useSchoolState();
  const school = state.status === "ready" ? state.info.school : undefined;
  const { setRegistration } = useActions();
  const { pending, error, run } = useRun(close);
  const [certificate, setCertificate] = useState(school?.odpcCertificate ?? "");
  const [expires, setExpires] = useState(toDateInput(school?.odpcExpiresAt));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() =>
      setRegistration({
        certificate,
        // The end of the expiry day, East Africa Time.
        expiresAt: expires
          ? Date.parse(`${expires}T23:59:59+03:00`)
          : undefined,
      }),
    );
  };
  // Put the server's message on the field it is about.
  const dateError = error && /expiry/i.test(error) ? error : undefined;
  const numberError = error && !dateError ? error : undefined;
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field
        label="Certificate number"
        hint="As printed on the ODPC certificate of registration. Leave both fields empty to remove the certificate."
        error={numberError}
      >
        {(ids) => (
          <Input
            {...ids}
            maxLength={40}
            value={certificate}
            onChange={(e) => setCertificate(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="Expiry date"
        hint="Linda reminds you from 60 days before it. The ODPC expects the renewal application at least 30 days before it."
        error={dateError}
      >
        {(ids) => (
          <Input
            {...ids}
            type="date"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
        )}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Save
      </Button>
    </form>
  );
}

function explain(s: RegistrationStatus, certificate?: string) {
  switch (s.state) {
    case "none":
      return "Once the ODPC registers your school, record the certificate here so Linda can remind you to renew.";
    case "current":
      return `Certificate ${certificate}, valid until ${dayEat(s.expiresAt)}. Apply to renew by ${dayEat(s.renewBy)}.`;
    case "renew_soon":
      return `Certificate ${certificate} expires on ${dayEat(s.expiresAt)}. Apply to renew on the ODPC's portal by ${dayEat(s.renewBy)}, at least 30 days before it expires.`;
    case "renew_overdue":
      return `Certificate ${certificate} expires on ${dayEat(s.expiresAt)}, and the ODPC expected the renewal application by ${dayEat(s.renewBy)}. Apply now.`;
    case "expired":
      return `Certificate ${certificate} expired on ${dayEat(s.expiresAt)}. Renew the registration on the ODPC's portal now.`;
  }
}

/** The school's ODPC registration: certificate, expiry and renewal reminder (FR19). */
export function RegistrationCard() {
  const state = useSchoolState();
  const now = useNow();
  const [editing, setEditing] = useState(false);
  if (state.status !== "ready") return null;
  const { school, me } = state.info;
  const status = registrationStatus(school.odpcExpiresAt, now);
  const canEdit = ROLE_RANK[me.role] >= ROLE_RANK.data_lead;
  return (
    <section
      aria-labelledby="odpc-registration"
      className="space-y-3 rounded-card bg-white p-5 ring-1 ring-line tablet:p-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <BadgeCheck aria-hidden className="size-5 text-brand" />
        <h2
          id="odpc-registration"
          className="text-lg font-semibold tracking-tight text-ink"
        >
          ODPC registration
        </h2>
        <Badge tone={STATUS[status.state].tone}>
          {STATUS[status.state].label}
        </Badge>
      </div>
      <p className="text-[0.9375rem] text-pretty text-ink-2">
        {explain(status, school.odpcCertificate)}
      </p>
      {canEdit && (
        <Button
          variant="secondary"
          className="print:hidden"
          onClick={() => setEditing(true)}
        >
          {status.state === "none"
            ? "Record the certificate"
            : "Update the certificate"}
        </Button>
      )}
      <Sheet
        open={editing}
        onOpenChange={setEditing}
        title="ODPC registration certificate"
      >
        {editing && <RegistrationForm close={() => setEditing(false)} />}
      </Sheet>
    </section>
  );
}
