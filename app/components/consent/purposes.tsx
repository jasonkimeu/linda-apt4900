import { ListChecks } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Chips } from "~/components/ui/chips";
import { EmptyState } from "~/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "~/components/ui/field";
import { FormError } from "~/components/ui/form-error";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { useConsentActions, type Purpose } from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import { PURPOSE_TEMPLATES, TITLE_MAX } from "../../../convex/lib/purposes";
import { useCanManageConsent } from "./lib";

export function PurposeList({
  purposes,
  onEdit,
  onTemplates,
}: {
  purposes: Purpose[];
  onEdit: (p?: Purpose) => void;
  onTemplates: () => void;
}) {
  const canManage = useCanManageConsent();
  return (
    <div className="space-y-5">
      {purposes.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="size-5" aria-hidden />}
          title="No purposes yet"
          description="A purpose is one thing you ask parents to agree to, such as photos on the website. Start from the Kenyan school templates."
        />
      ) : (
        <InsetGroup footer="Only what needs consent belongs here. Running the school (records, fees, national reporting) has another legal basis (DPA s. 30(1)).">
          {purposes.map((p) => (
            <InsetRow
              key={p._id}
              label={p.title}
              subtitle={p.plainDescription}
              accessory={
                p.active ? (
                  <Badge>{p.validMonths} months</Badge>
                ) : (
                  <Badge tone="amber">Archived</Badge>
                )
              }
              onPress={canManage ? () => onEdit(p) : undefined}
            />
          ))}
        </InsetGroup>
      )}
      {canManage && (
        <div className="flex flex-col gap-2 tablet:flex-row">
          <Button variant="secondary" onClick={onTemplates}>
            Add from templates
          </Button>
          <Button variant="ghost" onClick={() => onEdit()}>
            Write your own
          </Button>
        </div>
      )}
    </div>
  );
}

export function PurposeForm({
  row,
  close,
}: {
  row?: Purpose;
  close: () => void;
}) {
  const { savePurpose, setPurposeActive } = useConsentActions();
  const { pending, error, run } = useRun(close);
  const [title, setTitle] = useState(row?.title ?? "");
  const [description, setDescription] = useState(row?.plainDescription ?? "");
  const [months, setMonths] = useState(String(row?.validMonths ?? 12));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() =>
      savePurpose({
        id: row?._id,
        title,
        plainDescription: description,
        validMonths: Number(months),
      }),
    );
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field
        label="Title"
        hint={`Sent by SMS, so keep it short (up to ${TITLE_MAX} characters).`}
      >
        {(ids) => (
          <Input
            {...ids}
            required
            maxLength={TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Photos on school website"
          />
        )}
      </Field>
      <Field
        label="What parents agree to"
        hint="Shown on the consent page. Plain words, one or two sentences."
      >
        {(ids) => (
          <Textarea
            {...ids}
            required
            maxLength={400}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        )}
      </Field>
      <Field label="Ask again after">
        {(ids) => (
          <Select
            {...ids}
            value={months}
            onChange={(e) => setMonths(e.target.value)}
          >
            <option value="6">6 months</option>
            <option value="12">12 months (one school year)</option>
            <option value="24">24 months</option>
          </Select>
        )}
      </Field>
      {row && (
        <p className="text-xs text-muted">
          Changing the wording starts a new notice version. Linda keeps which
          version each parent agreed to, and its daily check drafts a renewal
          for parents who agreed to the old wording (not within 30 days of the
          last campaign).
        </p>
      )}
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-2 tablet:flex-row tablet:justify-between">
        {row ? (
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() =>
              void run(() =>
                setPurposeActive({ id: row._id, active: !row.active }),
              )
            }
          >
            {row.active ? "Stop asking (archive)" : "Ask again (restore)"}
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" size="lg" loading={pending}>
          Save
        </Button>
      </div>
    </form>
  );
}

export function PurposeTemplates({
  have,
  close,
}: {
  have: Purpose[];
  close: () => void;
}) {
  const { addPurposeTemplates } = useConsentActions();
  const { pending, error, run } = useRun(close);
  const options = PURPOSE_TEMPLATES.filter(
    (t) => !have.some((p) => p.templateKey === t.key),
  ).map((t) => ({
    value: t.key,
    label: t.title,
  }));
  const [chosen, setChosen] = useState<string[]>([]);
  if (options.length === 0)
    return <p className="text-ink-2">Every template is already added.</p>;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => addPurposeTemplates({ keys: chosen }));
      }}
      className="space-y-5"
    >
      <Chips
        legend="Choose what your school asks parents"
        hint="You can edit the wording after adding."
        options={options}
        value={chosen}
        onChange={setChosen}
      />
      <FormError message={error} />
      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={pending}
        disabled={chosen.length === 0}
      >
        {chosen.length === 0 ? "Choose at least one" : `Add ${chosen.length}`}
      </Button>
    </form>
  );
}
