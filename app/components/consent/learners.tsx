import { FileUp, Search, Users } from "lucide-react";
import { useDeferredValue, useMemo, useState, type FormEvent } from "react";
import { Button } from "~/components/ui/button";
import { ConfirmButton } from "~/components/ui/confirm";
import { EmptyState, Skeleton } from "~/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "~/components/ui/field";
import { FormError } from "~/components/ui/form-error";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { Segmented } from "~/components/ui/segmented";
import {
  useConsentActions,
  useLearner,
  type ConsentData,
  type ImportResult,
  type LearnerDetail,
  type LearnerRow,
} from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import { useCanManageConsent, useCanSeeFamily } from "./lib";
import { StatusBadge, StatusDots } from "./shared";

const SAMPLE = `First name,Surname,Class,Admission number,Parent name,Parent phone,Relationship,Guardian 2 name,Guardian 2 phone
Amani,Wanjiru,Grade 4,ADM-001,Mary Wanjiru,0712 345 678,Mother,John Wanjiru,0722 000 111`;

/** Learners by class, with each purpose's answer at a glance. */
export function LearnerList({
  data,
  onOpen,
  onImport,
}: {
  data: ConsentData;
  onOpen: (l: LearnerRow) => void;
  onImport: () => void;
}) {
  const canManage = useCanManageConsent();
  const seeFamily = useCanSeeFamily();
  const [q, setQ] = useState("");
  // Typing stays responsive with 2,000 learners: the list catches up after.
  const query = useDeferredValue(q);
  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const byClass = new Map<string, LearnerRow[]>();
    for (const l of data.learners)
      if (
        !needle ||
        l.name.toLowerCase().includes(needle) ||
        l.className.toLowerCase().includes(needle) ||
        (l.admissionRef ?? "").toLowerCase().includes(needle)
      ) {
        const rows = byClass.get(l.className);
        if (rows) rows.push(l);
        else byClass.set(l.className, [l]);
      }
    return [...byClass].map(([className, rows]) => ({ className, rows }));
  }, [data.learners, query]);

  if (data.learners.length === 0)
    return (
      <EmptyState
        icon={<Users className="size-5" aria-hidden />}
        title="No class list yet"
        description="Import your class list as a CSV file from your school system or a spreadsheet. Linda keeps only first names, last initials, classes and guardians' phone numbers."
        action={
          canManage && (
            <Button onClick={onImport}>
              <FileUp aria-hidden className="size-4" />
              Import class list
            </Button>
          )
        }
      />
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search learners</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name, class or admission number"
            className="pl-9"
          />
        </label>
        {canManage && (
          <Button variant="secondary" onClick={onImport}>
            <FileUp aria-hidden className="size-4" />
            Import class list
          </Button>
        )}
      </div>
      {groups.length === 0 && (
        <p className="text-[0.9375rem] text-ink-2">No learner matches “{q}”.</p>
      )}
      {groups.map((g) => (
        <InsetGroup
          key={g.className}
          header={`${g.className} · ${g.rows.length}`}
        >
          {g.rows.map((l) => (
            <InsetRow
              key={l.id}
              label={l.name}
              subtitle={
                !seeFamily
                  ? l.admissionRef
                  : l.guardianCount === 0
                    ? "No guardian phone"
                    : l.relationships.join(" and ")
              }
              accessory={
                <StatusDots purposes={data.purposes} consent={l.consent} />
              }
              onPress={() => onOpen(l)}
            />
          ))}
        </InsetGroup>
      ))}
      {data.purposes.length > 0 && (
        <p className="text-xs text-muted">
          Dots, in order: {data.purposes.map((p) => p.title).join(", ")}. Filled
          green is yes, red is no, an empty ring is waiting.
        </p>
      )}
    </div>
  );
}

/** One learner: answers per purpose, guardians, a paper slip, leaving. */
export function LearnerSheet({
  learner,
  purposes,
  close,
}: {
  learner: LearnerRow;
  purposes: ConsentData["purposes"];
  close: () => void;
}) {
  const canManage = useCanManageConsent();
  const seeFamily = useCanSeeFamily();
  const detail = useLearner(seeFamily ? learner.id : null);
  const { markLeft } = useConsentActions();
  const { error, run } = useRun(close);
  const [paper, setPaper] = useState(false);
  const refused = purposes.some((p) => learner.consent[p.id] === "refused");
  return (
    <div className="space-y-6">
      <p className="text-[0.9375rem] text-ink-2">
        {learner.className}
        {learner.admissionRef && ` · ${learner.admissionRef}`}
      </p>
      <InsetGroup header="Consent">
        {purposes.map((p) => (
          <InsetRow
            key={p.id}
            label={p.title}
            accessory={
              <StatusBadge status={learner.consent[p.id] ?? "pending"} />
            }
          />
        ))}
      </InsetGroup>
      {seeFamily && refused && learner.guardianCount > 1 && (
        <p className="text-xs text-muted">
          When guardians disagree, the most protective answer counts: any “no”
          or withdrawal means no.
        </p>
      )}
      {detail ? (
        <InsetGroup header="Guardians">
          {detail.guardians.map((g) => (
            <InsetRow
              key={g.id}
              label={g.name}
              subtitle={[g.relationship, g.phone].filter(Boolean).join(" · ")}
            />
          ))}
        </InsetGroup>
      ) : seeFamily ? (
        <Skeleton className="h-24 w-full rounded-group" />
      ) : null}
      {canManage &&
        (paper && detail ? (
          <PaperSlipForm
            learner={learner}
            guardians={detail.guardians}
            purposes={purposes}
            done={close}
          />
        ) : (
          <div className="flex flex-col-reverse gap-2 tablet:flex-row tablet:justify-between">
            <ConfirmButton
              title={`Mark ${learner.name} as left?`}
              description="Linda stops asking their guardians for consent. Their consent records stay as evidence, and parents can still withdraw."
              confirmLabel="Mark as left"
              onConfirm={() => run(() => markLeft({ learnerId: learner.id }))}
            >
              Learner has left
            </ConfirmButton>
            <Button
              variant="secondary"
              onClick={() => setPaper(true)}
              disabled={
                !detail ||
                detail.guardians.length === 0 ||
                purposes.length === 0
              }
            >
              Record a paper slip
            </Button>
          </div>
        ))}
      <FormError message={error} />
    </div>
  );
}

type Answer = "granted" | "refused" | "skip";

/** For parents without a phone, or when SMS fails: the signed slip's scan is required. */
function PaperSlipForm({
  learner,
  guardians,
  purposes,
  done,
}: {
  learner: LearnerRow;
  guardians: LearnerDetail["guardians"];
  purposes: ConsentData["purposes"];
  done: () => void;
}) {
  const { recordOnPaper } = useConsentActions();
  const { pending, error, run } = useRun(done);
  const [guardianId, setGuardianId] = useState(guardians[0]!.id);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string>();
  const [fileError, setFileError] = useState<string>();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const decisions = purposes.flatMap((p) => {
      const a = answers[p.id];
      return a === "granted" || a === "refused"
        ? [{ purposeId: p.id, decision: a }]
        : [];
    });
    if (decisions.length === 0)
      return setLocalError("Choose an answer for at least one purpose.");
    if (!file)
      return setFileError("Attach a photo or scan of the signed slip.");
    if (file.size > 10 * 1024 * 1024)
      return setFileError(
        "The scan must be under 10 MB. Take a smaller photo.",
      );
    setLocalError(undefined);
    void run(() =>
      recordOnPaper({ learnerId: learner.id, guardianId, decisions, file }),
    );
  };

  return (
    <form onSubmit={submit} className="space-y-5 rounded-card bg-surface p-4">
      <h3 className="text-[0.9375rem] font-semibold text-ink">Paper slip</h3>
      <Field label="Signed by">
        {(ids) => (
          <Select
            {...ids}
            value={guardianId}
            onChange={(e) => setGuardianId(e.target.value as typeof guardianId)}
          >
            {guardians.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.relationship})
              </option>
            ))}
          </Select>
        )}
      </Field>
      {purposes.map((p) => (
        <div key={p.id} className="space-y-2">
          <p id={`slip-${p.id}`} className="text-sm font-medium text-ink">
            {p.title}
          </p>
          <Segmented<Answer>
            labelledBy={`slip-${p.id}`}
            options={[
              { value: "granted", label: "Yes" },
              { value: "refused", label: "No" },
              { value: "skip", label: "Not on slip" },
            ]}
            value={answers[p.id] ?? "skip"}
            onChange={(v) => setAnswers({ ...answers, [p.id]: v })}
          />
        </div>
      ))}
      <Field
        label="Photo or scan of the signed slip"
        hint="JPEG, PNG or PDF, up to 10 MB. Kept as evidence."
        error={fileError}
      >
        {(ids) => (
          <Input
            {...ids}
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setFileError(undefined);
            }}
          />
        )}
      </Field>
      <FormError message={localError ?? error} />
      <Button type="submit" className="w-full" loading={pending}>
        Save paper slip
      </Button>
    </form>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const COLUMN_NAMES: Record<string, string> = {
  firstName: "First name",
  className: "Class",
  guardian1Phone: "Parent phone",
};

/** Paste or choose a CSV; shows what was imported and which lines need fixing. */
export function ImportForm({ close }: { close: () => void }) {
  const { importRoster } = useConsentActions();
  const { pending, error, run } = useRun();
  const [csv, setCsv] = useState("");
  const [result, setResult] = useState<ImportResult>();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => setResult(await importRoster({ csv })));
  };

  if (result?.counts)
    return (
      <div className="space-y-5">
        <p
          role="status"
          className="rounded-control bg-brand-tint px-3 py-2 text-[0.9375rem] text-brand-ink"
        >
          Imported: {plural(result.counts.learnersAdded, "new learner")},{" "}
          {result.counts.learnersUpdated} updated,{" "}
          {plural(result.counts.guardiansAdded, "new guardian")}
          {result.counts.unlinked > 0 &&
            `, ${result.counts.unlinked} old guardian ${result.counts.unlinked === 1 ? "number" : "numbers"} removed`}
          .
        </p>
        {result.errors.length > 0 && (
          <InsetGroup header={`${plural(result.errors.length, "line")} to fix`}>
            {result.errors.slice(0, 50).map((x) => (
              <InsetRow
                key={x.line}
                label={`Line ${x.line}`}
                subtitle={x.message}
              />
            ))}
          </InsetGroup>
        )}
        <Button className="w-full" onClick={close}>
          Done
        </Button>
      </div>
    );

  return (
    <form onSubmit={submit} className="space-y-5">
      <p className="text-[0.9375rem] text-ink-2">
        Export your class list as CSV. Linda reads common column names and keeps
        only what consent needs: first name, last initial, class, admission
        number and guardians' mobile numbers. Each import is the up-to-date list
        for the learners in it.
      </p>
      <Field label="CSV file" optional>
        {(ids) => (
          <Input
            {...ids}
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setCsv(await f.text());
            }}
          />
        )}
      </Field>
      <Field
        label="Or paste it here"
        hint="The first line must be the column names."
      >
        {(ids) => (
          <Textarea
            {...ids}
            rows={6}
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            placeholder={SAMPLE}
            className="font-mono text-xs"
          />
        )}
      </Field>
      {result && result.missing.length > 0 && (
        <FormError
          message={`The file needs these columns: ${result.missing.map((m) => COLUMN_NAMES[m] ?? m).join(", ")}.`}
        />
      )}
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-2 tablet:flex-row tablet:justify-between">
        <Button type="button" variant="ghost" onClick={() => setCsv(SAMPLE)}>
          Use the sample
        </Button>
        <Button
          type="submit"
          size="lg"
          loading={pending}
          disabled={!csv.trim()}
        >
          Import
        </Button>
      </div>
    </form>
  );
}
