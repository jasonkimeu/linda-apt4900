import { Boxes, Plus, ShieldCheck, Truck } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { BackLink } from "~/components/shell/coming-soon";
import { PageHeader } from "~/components/shell/page-header";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Chips } from "~/components/ui/chips";
import { ConfirmButton } from "~/components/ui/confirm";
import { EmptyState, Skeleton } from "~/components/ui/empty-state";
import {
  Checkbox,
  Field,
  Input,
  Select,
  Textarea,
} from "~/components/ui/field";
import { FormError } from "~/components/ui/form-error";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { Segmented } from "~/components/ui/segmented";
import { Sheet } from "~/components/ui/sheet";
import {
  useActions,
  useInventory,
  useSchoolState,
  type Activity,
  type Measure,
  type Supplier,
} from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import {
  ACTIVITY_TEMPLATES,
  DATA_SUBJECT_LABELS,
  DATA_SUBJECTS,
  involvesChildren,
  LAWFUL_BASES,
  LAWFUL_BASIS_LABELS,
  MEASURE_TEMPLATES,
  ROLE_RANK,
  SENSITIVE,
  SENSITIVE_LABELS,
  SUPPLIER_TEMPLATES,
  type DataSubject,
  type LawfulBasis,
  type LearnerScope,
  type Sensitive,
} from "../../../convex/lib/inventory";

export const meta = () => [{ title: "Inventory · Linda" }];

type Tab = "activities" | "suppliers" | "security";
const TABS = [
  { value: "activities", label: "Activities" },
  { value: "suppliers", label: "Suppliers" },
  { value: "security", label: "Security" },
] as const;

const COUNTRIES = [
  "Kenya",
  "United States",
  "Ireland",
  "United Kingdom",
  "South Africa",
  "India",
  "Germany",
  "Netherlands",
];

/** One item per line (or comma) into a clean list. */
const toList = (s: string) =>
  s
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);

function useCanEdit() {
  const state = useSchoolState();
  return (
    state.status === "ready" &&
    ROLE_RANK[state.info.me.role] >= ROLE_RANK.data_lead
  );
}

function FormFooter({
  saving,
  error,
  remove,
}: {
  saving: boolean;
  error?: string;
  /** Present when editing an existing row. */
  remove?: { noun: string; name: string; run: () => Promise<unknown> };
}) {
  return (
    <div className="space-y-3 pt-1">
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-2 tablet:flex-row tablet:items-center tablet:justify-between">
        {remove ? (
          <ConfirmButton
            disabled={saving}
            title={`Delete this ${remove.noun}?`}
            description={`"${remove.name.length > 80 ? `${remove.name.slice(0, 77)}…` : remove.name}" will be removed from your inventory and Registration Pack. This cannot be undone.`}
            confirmLabel={`Delete ${remove.noun}`}
            onConfirm={remove.run}
          >
            Delete
          </ConfirmButton>
        ) : (
          <span />
        )}
        <Button type="submit" size="lg" loading={saving}>
          Save
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------- Activity

function ActivityForm({ row, close }: { row?: Activity; close: () => void }) {
  const actions = useActions();
  const { pending: saving, error, run } = useRun(close);
  const [name, setName] = useState(row?.name ?? "");
  const [purpose, setPurpose] = useState(row?.purpose ?? "");
  const [subjects, setSubjects] = useState<DataSubject[]>(
    row?.dataSubjects ?? [],
  );
  const [categories, setCategories] = useState(
    row?.dataCategories.join("\n") ?? "",
  );
  const [sensitive, setSensitive] = useState<Sensitive[]>(row?.sensitive ?? []);
  const [basis, setBasis] = useState<LawfulBasis>(
    row?.lawfulBasis ?? "consent",
  );
  const [retention, setRetention] = useState(row?.retention ?? "");
  const [storage, setStorage] = useState(row?.storage.join("\n") ?? "");
  const [subjectsError, setSubjectsError] = useState<string>();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (subjects.length === 0) {
      setSubjectsError("Choose at least one group of people.");
      return;
    }
    setSubjectsError(undefined);
    const a = {
      name,
      purpose,
      dataSubjects: subjects,
      dataCategories: toList(categories),
      sensitive,
      lawfulBasis: basis,
      retention,
      storage: toList(storage),
    };
    void run(() =>
      row
        ? actions.updateActivity({ id: row._id, ...a })
        : actions.createActivity(a),
    );
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Name">
        {(ids) => (
          <Input
            {...ids}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="School trips"
          />
        )}
      </Field>
      <Field
        label="Purpose"
        hint="Why the school uses this data, in a sentence."
      >
        {(ids) => (
          <Textarea
            {...ids}
            required
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
          />
        )}
      </Field>
      <Chips
        legend="Whose data"
        hint={
          involvesChildren(subjects)
            ? "For learners under 18, the Act also requires a parent's or guardian's consent (s. 33)."
            : undefined
        }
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
      <Field
        label="What data"
        hint="One item per line, for example: Names, Class, Assessment results."
      >
        {(ids) => (
          <Textarea
            {...ids}
            value={categories}
            onChange={(e) => setCategories(e.target.value)}
          />
        )}
      </Field>
      <Chips
        legend="Sensitive data"
        hint="As defined in the Data Protection Act, s. 2. Leave empty if none applies."
        options={SENSITIVE.map((d) => ({
          value: d,
          label: SENSITIVE_LABELS[d],
        }))}
        value={sensitive}
        onChange={setSensitive}
      />
      <Field label="Legal basis" hint="Data Protection Act, s. 30(1).">
        {(ids) => (
          <Select
            {...ids}
            value={basis}
            onChange={(e) => setBasis(e.target.value as LawfulBasis)}
          >
            {LAWFUL_BASES.map((b) => (
              <option key={b} value={b}>
                {LAWFUL_BASIS_LABELS[b]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="How long you keep it">
        {(ids) => (
          <Textarea
            {...ids}
            required
            value={retention}
            onChange={(e) => setRetention(e.target.value)}
            placeholder="Until the learner leaves, then 1 year"
          />
        )}
      </Field>
      <Field label="Where it is kept" optional hint="One place per line.">
        {(ids) => (
          <Textarea
            {...ids}
            value={storage}
            onChange={(e) => setStorage(e.target.value)}
          />
        )}
      </Field>
      <FormFooter
        saving={saving}
        error={error}
        remove={
          row && {
            noun: "activity",
            name: row.name,
            run: () => run(() => actions.removeActivity({ id: row._id })),
          }
        }
      />
    </form>
  );
}

// ------------------------------------------------------------- Supplier

function SupplierForm({
  row,
  activities,
  close,
}: {
  row?: Supplier;
  activities: Activity[];
  close: () => void;
}) {
  const actions = useActions();
  const { pending: saving, error, run } = useRun(close);
  const [name, setName] = useState(row?.name ?? "");
  const [service, setService] = useState(row?.service ?? "");
  const [country, setCountry] = useState(row?.country ?? "Kenya");
  const [linked, setLinked] = useState<string[]>(row?.activityIds ?? []);
  const [scope, setScope] = useState<LearnerScope>(row?.learnerScope ?? "all");
  const [hasDpa, setHasDpa] = useState(row?.hasDpa ?? false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = {
      name,
      service,
      country,
      activityIds: activities
        .filter((x) => linked.includes(x._id))
        .map((x) => x._id),
      learnerScope: scope,
      hasDpa,
    };
    void run(() =>
      row
        ? actions.updateSupplier({ id: row._id, ...a })
        : actions.createSupplier(a),
    );
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Supplier">
        {(ids) => (
          <Input
            {...ids}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Bulk SMS provider"
          />
        )}
      </Field>
      <Field label="What they do for the school">
        {(ids) => (
          <Input
            {...ids}
            required
            value={service}
            onChange={(e) => setService(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="Country where the data is held"
        hint="A country other than Kenya is a transfer abroad (Form DPR 1, Section 4)."
      >
        {(ids) => (
          <>
            <Input
              {...ids}
              required
              list="countries"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            />
            <datalist id="countries">
              {COUNTRIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      {activities.length > 0 && (
        <Chips
          legend="Used for"
          options={activities.map((a) => ({
            value: a._id as string,
            label: a.name,
          }))}
          value={linked}
          onChange={setLinked}
        />
      )}
      <div className="space-y-2">
        <p id="learner-scope" className="text-sm font-medium text-ink">
          Which learners' data they receive
        </p>
        <Segmented
          labelledBy="learner-scope"
          options={[
            { value: "all", label: "All" },
            { value: "some", label: "Some" },
            { value: "none", label: "None" },
          ]}
          value={scope}
          onChange={setScope}
        />
      </div>
      <Checkbox
        checked={hasDpa}
        onChange={(e) => setHasDpa(e.target.checked)}
        label="We have written data processing terms with this supplier (Data Protection Act, s. 42(2))."
      />
      <FormFooter
        saving={saving}
        error={error}
        remove={
          row && {
            noun: "supplier",
            name: row.name,
            run: () => run(() => actions.removeSupplier({ id: row._id })),
          }
        }
      />
    </form>
  );
}

// -------------------------------------------------------------- Measure

function MeasureForm({ row, close }: { row?: Measure; close: () => void }) {
  const actions = useActions();
  const { pending: saving, error, run } = useRun(close);
  const [risk, setRisk] = useState(row?.risk ?? "");
  const [safeguard, setSafeguard] = useState(row?.safeguard ?? "");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => actions.saveMeasure({ id: row?._id, risk, safeguard }));
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Risk" hint="What could go wrong with personal data.">
        {(ids) => (
          <Textarea
            {...ids}
            required
            value={risk}
            onChange={(e) => setRisk(e.target.value)}
          />
        )}
      </Field>
      <Field label="Safeguard" hint="What the school does to prevent it.">
        {(ids) => (
          <Textarea
            {...ids}
            required
            value={safeguard}
            onChange={(e) => setSafeguard(e.target.value)}
          />
        )}
      </Field>
      <FormFooter
        saving={saving}
        error={error}
        remove={
          row && {
            noun: "safeguard",
            name: row.risk,
            run: () => run(() => actions.removeMeasure({ id: row._id })),
          }
        }
      />
    </form>
  );
}

// ------------------------------------------------------------ Templates

function TemplatesForm({
  tab,
  have,
  close,
}: {
  tab: Tab;
  have: Set<string>;
  close: () => void;
}) {
  const actions = useActions();
  const { pending: saving, error, run } = useRun(close);
  const source =
    tab === "activities"
      ? ACTIVITY_TEMPLATES.map((t) => ({ value: t.key, label: t.name }))
      : tab === "suppliers"
        ? SUPPLIER_TEMPLATES.map((t) => ({ value: t.key, label: t.name }))
        : MEASURE_TEMPLATES.map((t) => ({ value: t.key, label: t.risk }));
  const options = source.filter((o) => !have.has(o.value));
  const [chosen, setChosen] = useState<string[]>([]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() =>
      actions.addTemplates({
        activityKeys: tab === "activities" ? chosen : [],
        supplierKeys: tab === "suppliers" ? chosen : [],
        measureKeys: tab === "security" ? chosen : [],
      }),
    );
  };
  if (options.length === 0)
    return (
      <p className="text-ink-2">
        Every template is already added. Use Add for anything else.
      </p>
    );
  return (
    <form onSubmit={submit} className="space-y-5">
      <Chips
        legend="Choose what applies to your school"
        hint="You can edit each one after adding it."
        options={options}
        value={chosen}
        onChange={setChosen}
      />
      <FormError message={error} />
      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={saving}
        disabled={chosen.length === 0}
      >
        {chosen.length === 0
          ? "Choose at least one"
          : `Add ${chosen.length} ${chosen.length === 1 ? "item" : "items"}`}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------- Page

type Editing =
  | { kind: "activity"; row?: Activity }
  | { kind: "supplier"; row?: Supplier }
  | { kind: "measure"; row?: Measure }
  | { kind: "templates" };

const ADD_LABEL = {
  activity: "Add an activity",
  supplier: "Add a supplier",
  measure: "Add a safeguard",
} as const;

function sheetTitle(e: Editing): string {
  if (e.kind === "templates") return "Add from templates";
  const noun = e.kind === "measure" ? "safeguard" : e.kind;
  return e.row ? `Edit ${noun}` : `New ${noun}`;
}

export default function Inventory() {
  const inv = useInventory();
  const canEdit = useCanEdit();
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab =
    raw === "suppliers" || raw === "security" ? raw : "activities";
  const [editing, setEditing] = useState<Editing | null>(null);
  const close = () => setEditing(null);

  const rows =
    tab === "activities"
      ? inv?.activities
      : tab === "suppliers"
        ? inv?.suppliers
        : inv?.measures;
  const have = new Set(
    rows?.flatMap((x) => (x.templateKey ? [x.templateKey] : [])) ?? [],
  );

  let list: ReactNode;
  if (!inv) list = <Skeleton className="h-64 w-full rounded-group" />;
  else if (tab === "activities")
    list =
      inv.activities.length === 0 ? (
        <EmptyState
          icon={<Boxes className="size-5" aria-hidden />}
          title="No processing recorded yet"
          description="Start from Kenyan school templates, then edit each one to match your school."
        />
      ) : (
        <InsetGroup footer="Form DPR 1, Sections 2 and 3: whose data, what data, why, and on what legal basis.">
          {inv.activities.map((a) => (
            <InsetRow
              key={a._id}
              label={a.name}
              subtitle={`${a.dataSubjects.map((d) => DATA_SUBJECT_LABELS[d]).join(", ")} · ${LAWFUL_BASIS_LABELS[a.lawfulBasis].split(" (")[0]}`}
              accessory={
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {involvesChildren(a.dataSubjects) && (
                    <Badge tone="brand">Parental consent</Badge>
                  )}
                  {a.sensitive.length > 0 && (
                    <Badge tone="amber">Sensitive</Badge>
                  )}
                </span>
              }
              onPress={
                canEdit
                  ? () => setEditing({ kind: "activity", row: a })
                  : undefined
              }
            />
          ))}
        </InsetGroup>
      );
  else if (tab === "suppliers")
    list =
      inv.suppliers.length === 0 ? (
        <EmptyState
          icon={<Truck className="size-5" aria-hidden />}
          title="No suppliers yet"
          description="List every app or company that receives your school's data."
        />
      ) : (
        <InsetGroup footer="Suppliers outside Kenya are transfers (Form DPR 1, Section 4). Each supplier needs written processing terms (DPA s. 42(2)).">
          {inv.suppliers.map((s) => (
            <InsetRow
              key={s._id}
              label={s.name}
              subtitle={`${s.service} · ${s.country}`}
              accessory={
                s.hasDpa ? (
                  <Badge tone="brand">Terms signed</Badge>
                ) : (
                  <Badge tone="amber">No terms</Badge>
                )
              }
              onPress={
                canEdit
                  ? () => setEditing({ kind: "supplier", row: s })
                  : undefined
              }
            />
          ))}
        </InsetGroup>
      );
  else
    list =
      inv.measures.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="size-5" aria-hidden />}
          title="No safeguards yet"
          description="Record at least three risks to personal data and how your school guards against each."
        />
      ) : (
        <InsetGroup footer="Form DPR 1, Section 5: risks to personal data and the safeguards in place.">
          {inv.measures.map((m) => (
            <InsetRow
              key={m._id}
              label={m.risk}
              subtitle={m.safeguard}
              onPress={
                canEdit
                  ? () => setEditing({ kind: "measure", row: m })
                  : undefined
              }
            />
          ))}
        </InsetGroup>
      );

  const addKind =
    tab === "activities"
      ? "activity"
      : tab === "suppliers"
        ? "supplier"
        : "measure";

  return (
    <>
      <PageHeader
        title="Inventory"
        leading={<BackLink to="/app/more" label="More" />}
        actions={
          canEdit && (
            <Button
              variant="ghost"
              onClick={() => setEditing({ kind: addKind })}
              aria-label={ADD_LABEL[addKind]}
            >
              <Plus aria-hidden className="size-5" />
              <span className="hidden tablet:inline">Add</span>
            </Button>
          )
        }
      />
      <div className="mx-auto max-w-3xl space-y-5 px-4 pt-2 tablet:px-6 tablet:pt-6">
        <Segmented
          kind="tabs"
          panelId="inventory-panel"
          label="Inventory section"
          options={TABS}
          value={tab}
          onChange={(t) =>
            setParams(t === "activities" ? {} : { tab: t }, { replace: true })
          }
        />
        <div
          id="inventory-panel"
          role="tabpanel"
          tabIndex={rows && rows.length > 0 ? undefined : 0}
          aria-labelledby={`inventory-panel-${tab}`}
        >
          {list}
        </div>
        {canEdit ? (
          <Button
            variant="secondary"
            className="w-full tablet:w-auto"
            onClick={() => setEditing({ kind: "templates" })}
          >
            Add from Kenyan school templates
          </Button>
        ) : (
          <p className="text-sm text-muted">
            Only a data lead or owner can change the inventory.
          </p>
        )}
      </div>

      <Sheet
        open={editing !== null}
        onOpenChange={(o) => !o && close()}
        title={editing ? sheetTitle(editing) : ""}
      >
        {editing?.kind === "activity" && (
          <ActivityForm
            key={editing.row?._id ?? "new"}
            row={editing.row}
            close={close}
          />
        )}
        {editing?.kind === "supplier" && (
          <SupplierForm
            key={editing.row?._id ?? "new"}
            row={editing.row}
            activities={inv?.activities ?? []}
            close={close}
          />
        )}
        {editing?.kind === "measure" && (
          <MeasureForm
            key={editing.row?._id ?? "new"}
            row={editing.row}
            close={close}
          />
        )}
        {editing?.kind === "templates" && (
          <TemplatesForm tab={tab} have={have} close={close} />
        )}
      </Sheet>
    </>
  );
}
