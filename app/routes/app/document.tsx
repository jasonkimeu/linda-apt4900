import { CheckCircle2, PencilLine, Send, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Navigate, useParams } from "react-router";
import {
  documentStatus,
  SOURCE_LABEL,
  STATUS_LABEL,
} from "~/components/documents/lib";
import { BackLink } from "~/components/shell/coming-soon";
import { PageHeader } from "~/components/shell/page-header";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { ConfirmButton } from "~/components/ui/confirm";
import { EmptyState, Skeleton } from "~/components/ui/empty-state";
import { Field, Textarea } from "~/components/ui/field";
import { FormError } from "~/components/ui/form-error";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { Markdown } from "~/components/ui/markdown";
import { Segmented } from "~/components/ui/segmented";
import { Sheet } from "~/components/ui/sheet";
import {
  useDocument,
  useDocumentActions,
  useSchoolState,
  type DocumentKind,
} from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import { DOCUMENT_KINDS, DOCUMENT_TITLES } from "../../../convex/lib/policies";
import { ROLE_RANK } from "../../../convex/lib/inventory";

export const meta = ({ params }: { params: { kind?: string } }) => [
  {
    title: `${DOCUMENT_TITLES[params.kind as DocumentKind] ?? "Document"} · Linda`,
  },
];

const date = (at?: number) =>
  at
    ? new Date(at).toLocaleDateString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Nairobi",
      })
    : "";

function useRole() {
  const state = useSchoolState();
  const rank = state.status === "ready" ? ROLE_RANK[state.info.me.role] : 0;
  return {
    canDraft: rank >= ROLE_RANK.staff,
    canApprove: rank >= ROLE_RANK.data_lead,
  };
}

function EditForm({
  kind,
  body,
  close,
}: {
  kind: DocumentKind;
  body: string;
  close: () => void;
}) {
  const { edit } = useDocumentActions();
  const { pending, error, run, clearError } = useRun(close);
  const [text, setText] = useState(body);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => edit({ kind, body: text }));
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <Field
        label="Text"
        hint="Headings start with #, list items with a dash. Saving creates a new draft version for approval."
        error={error}
      >
        {(ids) => (
          <Textarea
            {...ids}
            rows={18}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              clearError();
            }}
            className="font-mono text-[0.8125rem]"
          />
        )}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Save as a new draft
      </Button>
    </form>
  );
}

type Busy = "draft" | "approve" | "publish";

function DocumentView({ kind }: { kind: DocumentKind }) {
  const doc = useDocument(kind);
  const actions = useDocumentActions();
  const { canDraft, canApprove } = useRole();
  const [busy, setBusy] = useState<Busy | null>(null);
  const { pending, error, run } = useRun();
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState<"latest" | "published">("latest");
  const act = (b: Busy, fn: () => Promise<unknown>) => {
    setBusy(b);
    setNotice(null);
    return run(fn);
  };
  const loading = (b: Busy) => pending && busy === b;

  if (!doc) return <Skeleton className="h-96 w-full rounded-card" />;
  const latest = doc.latest;
  const showPublished =
    view === "published" && doc.published && doc.published.id !== latest?.id;
  const shown = showPublished ? doc.published : latest;
  const st = documentStatus({ latest, published: doc.published });
  const draft = () =>
    act("draft", async () => {
      const r = await actions.draft({ kind });
      setNotice(r.fallback ?? null);
      setView("latest");
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={st.tone}>{st.label}</Badge>
        {latest && (
          <span className="text-sm text-muted">
            {SOURCE_LABEL[latest.source]} · {date(latest.createdAt)}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {canDraft &&
          (latest?.source === "human" ? (
            <ConfirmButton
              tone="secondary"
              loading={loading("draft")}
              disabled={pending}
              title="Redraft from your records?"
              description={`Version ${latest.version} has the school's own edits. A redraft starts again from your records and does not carry them over. Version ${latest.version} stays in the history.`}
              confirmLabel="Redraft"
              onConfirm={draft}
            >
              <Sparkles aria-hidden className="size-4" />
              Redraft from records
            </ConfirmButton>
          ) : (
            <Button
              variant={latest ? "secondary" : "primary"}
              loading={loading("draft")}
              disabled={pending}
              onClick={() => void draft()}
            >
              <Sparkles aria-hidden className="size-4" />
              {latest ? "Redraft from records" : "Draft from your records"}
            </Button>
          ))}
        {canDraft && latest && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              setView("latest");
              setEditing(true);
            }}
          >
            <PencilLine aria-hidden className="size-4" />
            Edit
          </Button>
        )}
        {canApprove && latest?.status === "draft" && (
          <Button
            loading={loading("approve")}
            disabled={pending}
            onClick={() =>
              void act("approve", () =>
                actions.approve({ versionId: latest.id }),
              )
            }
          >
            <CheckCircle2 aria-hidden className="size-4" />
            Approve version {latest.version}
          </Button>
        )}
        {canApprove && latest?.status === "approved" && (
          <ConfirmButton
            tone="primary"
            loading={loading("publish")}
            disabled={pending}
            title={`Publish version ${latest.version}?`}
            description={
              doc.published
                ? `It replaces version ${doc.published.version} as the copy parents and staff see.`
                : "It becomes the copy parents and staff see."
            }
            confirmLabel="Publish"
            onConfirm={() =>
              act("publish", () => actions.publish({ versionId: latest.id }))
            }
          >
            <Send aria-hidden className="size-4" />
            Publish
          </ConfirmButton>
        )}
      </div>
      {pending && busy === "draft" && (
        <p role="status" className="text-sm text-muted">
          Drafting from your records. This can take a few minutes.
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-group bg-amber-tint px-4 py-3 text-sm text-pretty text-ink"
        >
          {notice}
        </p>
      )}
      {!canApprove && latest?.status === "draft" && (
        <p className="text-sm text-muted">
          A data lead or owner approves drafts before they are published.
        </p>
      )}
      <FormError message={error} />

      {doc.published && latest && doc.published.id !== latest.id && (
        <Segmented
          kind="tabs"
          panelId="document-text"
          label="Version shown"
          options={[
            { value: "latest", label: `Latest, v${latest.version}` },
            {
              value: "published",
              label: `Published, v${doc.published.version}`,
            },
          ]}
          value={view}
          onChange={setView}
        />
      )}

      {shown ? (
        <Card
          id="document-text"
          className="bg-white"
          {...(doc.published && latest && doc.published.id !== latest.id
            ? {
                role: "tabpanel",
                "aria-labelledby": `document-text-${showPublished ? "published" : "latest"}`,
              }
            : {})}
        >
          <p className="mb-4 text-sm text-muted">
            Version {shown.version}
            {shown.publishedAt
              ? `, published ${date(shown.publishedAt)}`
              : shown.approvedAt
                ? `, approved ${date(shown.approvedAt)}`
                : ", draft"}
          </p>
          <Markdown text={shown.body} />
        </Card>
      ) : (
        <EmptyState
          title="Not drafted yet"
          description="Linda writes a first draft from your inventory, suppliers and consent purposes. You review it, edit it if you like, and approve it."
        />
      )}

      {doc.versions.length > 0 && (
        <InsetGroup
          header="Versions"
          headerLevel="h2"
          footer="Every version is kept. Approvals and publications are recorded in the audit trail."
        >
          {doc.versions.map((v) => (
            <InsetRow
              key={v.id}
              label={`Version ${v.version}`}
              subtitle={`${SOURCE_LABEL[v.source]} · ${date(v.createdAt)}${v.approvedAt ? ` · approved ${date(v.approvedAt)}` : ""}${v.publishedAt ? ` · published ${date(v.publishedAt)}` : ""}`}
              accessory={
                v.status === "superseded" ? (
                  <span className="text-sm text-muted">
                    {STATUS_LABEL[v.status]}
                  </span>
                ) : (
                  <Badge
                    tone={
                      v.status === "published"
                        ? "brand"
                        : v.status === "draft"
                          ? "amber"
                          : "neutral"
                    }
                  >
                    {STATUS_LABEL[v.status]}
                  </Badge>
                )
              }
            />
          ))}
        </InsetGroup>
      )}

      <Sheet
        open={editing}
        onOpenChange={setEditing}
        title={`Edit version ${latest?.version ?? ""}`}
      >
        {editing && latest && (
          <EditForm
            kind={kind}
            body={latest.body}
            close={() => setEditing(false)}
          />
        )}
      </Sheet>
    </div>
  );
}

export default function DocumentPage() {
  const { kind } = useParams();
  if (!DOCUMENT_KINDS.includes(kind as DocumentKind))
    return <Navigate to="/app/documents" replace />;
  const k = kind as DocumentKind;
  return (
    <>
      <PageHeader
        title={DOCUMENT_TITLES[k]}
        leading={<BackLink to="/app/documents" label="Documents" />}
      />
      <div className="mx-auto max-w-3xl px-4 pt-2 pb-8 tablet:px-6 tablet:pt-6">
        {/* Phones have the back link in the bar; tablets and desktops here. */}
        <div className="mb-2 hidden tablet:block">
          <BackLink to="/app/documents" label="Documents" />
        </div>
        <DocumentView key={k} kind={k} />
      </div>
    </>
  );
}
