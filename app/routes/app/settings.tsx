import { BillingSection } from "~/components/billing/billing-section";
import { UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { BackLink } from "~/components/shell/coming-soon";
import { PageHeader } from "~/components/shell/page-header";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { ConfirmButton } from "~/components/ui/confirm";
import { Skeleton } from "~/components/ui/empty-state";
import { Field, Input, Select } from "~/components/ui/field";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { Sheet } from "~/components/ui/sheet";
import {
  useActions,
  useMembers,
  useSchoolState,
  useSelectSchool,
  type Member,
  type SchoolInfo,
} from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import {
  COUNTIES,
  LEGAL_ESTABLISHMENT_LABELS,
  LEGAL_ESTABLISHMENTS,
  ROLE_LABELS,
  ROLES,
  TURNOVER_BANDS,
  TURNOVER_LABELS,
  type LegalEstablishment,
  type Role,
  type TurnoverBand,
} from "../../../convex/lib/inventory";

export const meta = () => [{ title: "Settings · Linda" }];

const ROLE_HINT: Record<Role, string> = {
  owner: "Everything, including people and billing",
  data_lead: "Inventory, consent, documents, incidents",
  staff: "Logs incidents and requests, prepares drafts",
  viewer: "Read only, for example a board member",
};

function Status({ ok, error }: { ok?: string; error?: string }) {
  if (error)
    return (
      <p role="alert" className="text-sm text-red">
        {error}
      </p>
    );
  if (ok)
    return (
      <p role="status" className="text-sm text-brand-ink">
        {ok}
      </p>
    );
  return null;
}

/** Form DPR 1, Sections 1, 6 and 7. */
function ProfileForm({
  school,
  canEdit,
}: {
  school: SchoolInfo["school"];
  canEdit: boolean;
}) {
  const { updateProfile } = useActions();
  const [f, setF] = useState({
    name: school.name,
    county: school.county ?? "",
    postalAddress: school.postalAddress ?? "",
    phone: school.phone ?? "",
    email: school.email ?? "",
    legalEstablishment: (school.legalEstablishment ?? "") as
      LegalEstablishment | "",
    learnerCount: school.learnerCount?.toString() ?? "",
    staffCount: school.staffCount?.toString() ?? "",
    turnoverBand: (school.turnoverBand ?? "") as TurnoverBand | "",
  });
  const { pending: saving, error, run } = useRun();
  const [saved, setSaved] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setSaved(false);
    setF((x) => ({ ...x, [k]: e.target.value }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const ok = await run(() =>
      updateProfile({
        name: f.name,
        county: f.county || undefined,
        postalAddress: f.postalAddress,
        phone: f.phone,
        email: f.email,
        legalEstablishment: f.legalEstablishment || undefined,
        learnerCount:
          f.learnerCount === "" ? undefined : Number(f.learnerCount),
        staffCount: f.staffCount === "" ? undefined : Number(f.staffCount),
        turnoverBand: f.turnoverBand || undefined,
      }),
    );
    setSaved(ok);
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <fieldset disabled={!canEdit} className="grid gap-5 tablet:grid-cols-2">
        <Field label="School name" className="tablet:col-span-2">
          {(ids) => (
            <Input {...ids} required value={f.name} onChange={set("name")} />
          )}
        </Field>
        <Field label="County">
          {(ids) => (
            <Select {...ids} value={f.county} onChange={set("county")}>
              <option value="">Choose</option>
              {COUNTIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Legal form">
          {(ids) => (
            <Select
              {...ids}
              value={f.legalEstablishment}
              onChange={set("legalEstablishment")}
            >
              <option value="">Choose</option>
              {LEGAL_ESTABLISHMENTS.map((l) => (
                <option key={l} value={l}>
                  {LEGAL_ESTABLISHMENT_LABELS[l]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Postal address">
          {(ids) => (
            <Input
              {...ids}
              autoComplete="street-address"
              value={f.postalAddress}
              onChange={set("postalAddress")}
              placeholder="P.O. Box 12345-00100, Nairobi"
            />
          )}
        </Field>
        <Field label="School phone">
          {(ids) => (
            <Input
              {...ids}
              type="tel"
              inputMode="tel"
              value={f.phone}
              onChange={set("phone")}
              placeholder="020 123 4567"
            />
          )}
        </Field>
        <Field label="School email" className="tablet:col-span-2">
          {(ids) => (
            <Input
              {...ids}
              type="email"
              inputMode="email"
              value={f.email}
              onChange={set("email")}
              placeholder="office@school.ac.ke"
            />
          )}
        </Field>
        <Field label="Learners" optional>
          {(ids) => (
            <Input
              {...ids}
              type="number"
              inputMode="numeric"
              min={0}
              value={f.learnerCount}
              onChange={set("learnerCount")}
            />
          )}
        </Field>
        <Field
          label="Staff, all employees"
          hint="Sets your ODPC fee category with turnover."
        >
          {(ids) => (
            <Input
              {...ids}
              type="number"
              inputMode="numeric"
              min={0}
              value={f.staffCount}
              onChange={set("staffCount")}
            />
          )}
        </Field>
        <Field
          label="Last year's annual turnover"
          className="tablet:col-span-2"
        >
          {(ids) => (
            <Select
              {...ids}
              value={f.turnoverBand}
              onChange={set("turnoverBand")}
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
      </fieldset>
      {canEdit ? (
        <div className="flex items-center gap-4">
          <Button type="submit" loading={saving}>
            Save profile
          </Button>
          <Status ok={saved ? "Saved." : undefined} error={error} />
        </div>
      ) : (
        <p className="text-sm text-muted">
          Only a data lead or owner can change the profile.
        </p>
      )}
    </form>
  );
}

function DataLead({ info, members }: { info: SchoolInfo; members: Member[] }) {
  const { setDataLead } = useActions();
  const { error, run } = useRun();
  const [ok, setOk] = useState<string>();
  const eligible = members.filter(
    (m) =>
      m.status === "active" && (m.role === "owner" || m.role === "data_lead"),
  );
  const isOwner = info.me.role === "owner";
  const choose = async (id: string) => {
    const m = eligible.find((x) => x.id === id);
    if (!m) return;
    setOk(undefined);
    if (await run(() => setDataLead({ memberId: m.id })))
      setOk(`${m.name} is now the data lead.`);
  };
  return (
    <div className="space-y-2">
      <Field
        label="Data lead"
        hint="The person who looks after data protection day to day. Needs the data lead or owner role."
      >
        {(ids) => (
          <Select
            {...ids}
            disabled={!isOwner}
            value={info.school.dataLeadId ?? ""}
            onChange={(e) => void choose(e.target.value)}
          >
            <option value="" disabled>
              Choose a person
            </option>
            {eligible.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({ROLE_LABELS[m.role]})
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Status ok={ok} error={error} />
    </div>
  );
}

function InviteForm({ close }: { close: () => void }) {
  const { invite } = useActions();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const { pending: saving, error, run } = useRun(close);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => invite({ name, email, role }));
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Name">
        {(ids) => (
          <Input
            {...ids}
            required
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      <Field
        label="Email"
        hint="They join the first time they sign in to Linda with this email. The invitation lapses after 14 days."
      >
        {(ids) => (
          <Input
            {...ids}
            required
            type="email"
            inputMode="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        )}
      </Field>
      <Field label="Role" hint={ROLE_HINT[role]}>
        {(ids) => (
          <Select
            {...ids}
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Status error={error} />
      <Button type="submit" size="lg" className="w-full" loading={saving}>
        Send invitation
      </Button>
    </form>
  );
}

function MemberForm({
  member,
  isSelf,
  close,
}: {
  member: Member;
  isSelf: boolean;
  close: () => void;
}) {
  const { updateRole, removeMember } = useActions();
  const [role, setRole] = useState<Role>(member.role);
  const { pending: saving, error, run } = useRun(close);
  const removeLabel = isSelf
    ? "Leave this school"
    : member.status === "active"
      ? "Remove from school"
      : "Cancel invitation";
  return (
    <div className="space-y-5">
      {member.email && (
        <p className="text-[0.9375rem] text-ink-2">{member.email}</p>
      )}
      <Field label="Role" hint={ROLE_HINT[role]}>
        {(ids) => (
          <Select
            {...ids}
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Status error={error} />
      <div className="flex flex-col-reverse gap-2 tablet:flex-row tablet:justify-between">
        <ConfirmButton
          disabled={saving}
          title={
            isSelf
              ? "Leave this school?"
              : member.status === "active"
                ? `Remove ${member.name}?`
                : `Cancel the invitation to ${member.name}?`
          }
          description={
            isSelf
              ? "You lose access to this school straight away. An owner can invite you again."
              : member.status === "active"
                ? `${member.name} loses access to this school straight away. You can invite them again later.`
                : "The invitation stops working. You can send a new one later."
          }
          confirmLabel={removeLabel}
          cancelLabel={
            member.status === "active" ? "Cancel" : "Keep invitation"
          }
          onConfirm={() => run(() => removeMember({ memberId: member.id }))}
        >
          {removeLabel}
        </ConfirmButton>
        <Button
          size="lg"
          loading={saving}
          disabled={role === member.role}
          onClick={() =>
            void run(() => updateRole({ memberId: member.id, role }))
          }
        >
          Save role
        </Button>
      </div>
    </div>
  );
}

/** For people who work in several schools (for example a school group). */
function SchoolSwitcher({
  state,
}: {
  state: Extract<ReturnType<typeof useSchoolState>, { status: "ready" }>;
}) {
  const select = useSelectSchool();
  return (
    <Field
      label="Working in"
      hint="You belong to more than one school. Each school's records are separate."
    >
      {(ids) => (
        <Select
          {...ids}
          value={state.info.school._id}
          onChange={(e) =>
            select(e.target.value as SchoolInfo["school"]["_id"])
          }
        >
          {state.schools.map((s) => (
            <option key={s.schoolId} value={s.schoolId}>
              {s.name} ({ROLE_LABELS[s.role]})
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

export default function Settings() {
  const state = useSchoolState();
  const members = useMembers();
  const [sheet, setSheet] = useState<
    { kind: "invite" } | { kind: "member"; member: Member } | null
  >(null);
  const close = () => setSheet(null);

  // The shell renders this screen only once the school is ready.
  if (state.status !== "ready") return null;
  const { info } = state;
  const isOwner = info.me.role === "owner";
  const canEdit = isOwner || info.me.role === "data_lead";

  return (
    <>
      <PageHeader
        title="Settings"
        leading={<BackLink to="/app/more" label="More" />}
      />
      <div className="mx-auto max-w-3xl space-y-10 px-4 pt-2 pb-6 tablet:px-6 tablet:pt-6">
        {state.schools.length > 1 && <SchoolSwitcher state={state} />}
        <section aria-labelledby="settings-profile" className="space-y-4">
          <div>
            <h2
              id="settings-profile"
              className="text-lg font-semibold tracking-tight text-ink"
            >
              School profile
            </h2>
            <p className="text-sm text-muted">
              Used for your ODPC registration (Form DPR 1, Sections 1, 6 and 7).
              Every field except Learners is needed to register.
            </p>
          </div>
          <ProfileForm
            key={info.school._id}
            school={info.school}
            canEdit={canEdit}
          />
        </section>

        <BillingSection isOwner={isOwner} />

        <section aria-labelledby="settings-people" className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2
                id="settings-people"
                className="text-lg font-semibold tracking-tight text-ink"
              >
                People and roles
              </h2>
              <p className="text-sm text-muted">
                Everyone signs in with two-step verification.
              </p>
            </div>
            {isOwner && (
              <Button
                variant="secondary"
                onClick={() => setSheet({ kind: "invite" })}
              >
                <UserPlus aria-hidden className="size-4" />
                Invite
              </Button>
            )}
          </div>
          {members ? (
            <>
              <DataLead info={info} members={members} />
              <InsetGroup>
                {members.map((m) => (
                  <InsetRow
                    key={m.id}
                    label={
                      <>
                        {m.name}
                        {m.id === info.me.id && (
                          <span className="text-muted"> (you)</span>
                        )}
                      </>
                    }
                    subtitle={`${ROLE_LABELS[m.role]}${m.email ? ` · ${m.email}` : ""}`}
                    accessory={
                      m.status === "invited" ? (
                        <Badge tone="amber">Invited</Badge>
                      ) : m.status === "expired" ? (
                        <Badge tone="red">Invitation lapsed</Badge>
                      ) : undefined
                    }
                    onPress={
                      isOwner
                        ? () => setSheet({ kind: "member", member: m })
                        : undefined
                    }
                  />
                ))}
              </InsetGroup>
            </>
          ) : (
            <Skeleton className="h-40 w-full rounded-group" />
          )}
        </section>
      </div>

      <Sheet
        open={sheet !== null}
        onOpenChange={(o) => !o && close()}
        title={
          sheet?.kind === "invite"
            ? "Invite someone"
            : sheet?.kind === "member"
              ? sheet.member.name
              : ""
        }
      >
        {sheet?.kind === "invite" && <InviteForm close={close} />}
        {sheet?.kind === "member" && (
          <MemberForm
            key={sheet.member.id}
            member={sheet.member}
            isSelf={sheet.member.id === info.me.id}
            close={close}
          />
        )}
      </Sheet>
    </>
  );
}
