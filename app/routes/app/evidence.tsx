import {
  ClipboardList,
  Download,
  ExternalLink,
  FileCheck2,
  Fingerprint,
  Presentation,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { download, isoDayEat, pct } from "~/components/evidence/lib";
import {
  evidenceJson,
  useEvidence,
  type Evidence,
} from "~/components/evidence/use-evidence";
import { storeVerdict, useStoredVerdict } from "~/components/evidence/verdict";
import { BackLink } from "~/components/shell/coming-soon";
import { PageHeader } from "~/components/shell/page-header";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardDescription, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/empty-state";
import { FormError } from "~/components/ui/form-error";
import {
  useActions,
  useSchoolState,
  useVerifyAudit,
  type AuditVerdict,
} from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import { IS_DEMO } from "~/lib/env";
import { ROLE_RANK } from "../../../convex/lib/inventory";

export const meta = () => [{ title: "Evidence · Linda" }];

const linkClass =
  "inline-flex min-h-11 items-center gap-2 rounded-control px-4 text-[0.9375rem] font-medium ring-1 ring-line-strong text-ink hover:bg-surface";

function describe(v: AuditVerdict) {
  if (v.intact)
    return v.checked === 0
      ? "No events yet: the chain starts with the school's first change."
      : `Intact: all ${v.checked.toLocaleString("en")} events verified${v.head ? `, ending at event ${v.head.seq} (fingerprint ${v.head.mac.slice(0, 12)}…)` : ""}.`;
  return `Broken at event ${v.brokenAt}: the ${v.checked.toLocaleString("en")} events before it verify.${v.tampered ? ` This is the event the demo changed (${v.tampered.action}, backdated by one minute). The demo result is not kept for the evidence pack.` : ""}`;
}

function AuditCard({
  isOwner,
  schoolId,
}: {
  isOwner: boolean;
  schoolId: string;
}) {
  const verify = useVerifyAudit();
  const stored = useStoredVerdict(schoolId);
  // The demo's tampered check is shown, never stored or exported.
  const [tampered, setTampered] = useState<AuditVerdict | null>(null);
  const [busy, setBusy] = useState<"check" | "tamper" | null>(null);
  const { pending, error, run } = useRun();
  const shown = tampered ?? stored;
  const act = (tamper: boolean) => {
    setBusy(tamper ? "tamper" : "check");
    void run(async () => {
      const v = await verify(tamper);
      if (tamper) setTampered(v);
      else {
        setTampered(null);
        storeVerdict(schoolId, v);
      }
    });
  };
  return (
    <Card className="space-y-4">
      <div className="flex items-start gap-3">
        <Fingerprint
          aria-hidden
          className="mt-0.5 size-5 shrink-0 text-brand"
        />
        <div className="space-y-1">
          <CardTitle>Audit trail</CardTitle>
          <CardDescription className="text-pretty">
            Every change to consent, documents, incidents, roles and records is
            appended to a keyed, tamper-evident chain. Verifying recomputes the
            whole chain: an edited, inserted or deleted event anywhere is found.
            Removal of the newest events is caught by the daily fingerprint sent
            to the owner, which comes with email reminders.
          </CardDescription>
        </div>
      </div>
      {/* Always mounted, so each new result is announced. */}
      <div role="status">
        {shown && (
          <p
            className={`rounded-group px-4 py-3 text-[0.9375rem] text-pretty ${shown.intact ? "bg-brand-tint text-brand-ink" : "bg-red-tint text-red"}`}
          >
            {describe(shown)}
          </p>
        )}
      </div>
      {isOwner ? (
        <div className="flex flex-wrap gap-2">
          <Button
            loading={pending && busy === "check"}
            disabled={pending}
            onClick={() => act(false)}
          >
            Verify the audit trail
          </Button>
          {IS_DEMO && (
            <Button
              variant="secondary"
              loading={pending && busy === "tamper"}
              disabled={pending}
              onClick={() => act(true)}
            >
              Change one event, then verify
            </Button>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted">Owners verify the audit trail.</p>
      )}
      {IS_DEMO && (
        <p className="text-sm text-pretty text-muted">
          Demo: the chain is rebuilt from the demo school's records, consent
          answers, documents and incidents with a key made in your browser, then
          checked by the same code the server uses.
        </p>
      )}
      <FormError message={error} />
    </Card>
  );
}

function Figures({ e }: { e: Evidence }) {
  const published = e.documents.filter((d) => d.published).length;
  const agreements = e.inventory.suppliers.filter((s) => s.hasDpa).length;
  const rows = [
    ["Registration readiness", `${e.readiness.score}%`],
    ["Processing activities recorded", String(e.inventory.activities.length)],
    [
      "Suppliers with a written agreement",
      `${agreements} of ${e.inventory.suppliers.length}`,
    ],
    ["Documents published", `${published} of ${e.documents.length}`],
    ...e.coverage.map((c) => [
      `Consent: ${c.purpose}`,
      `${c.granted} of ${c.total} (${pct(c.granted, c.total)})`,
    ]),
    [
      "Legal deadlines met",
      e.deadlinesMet === null
        ? "None due yet"
        : `${Math.round(e.deadlinesMet * 100)}%`,
    ],
  ];
  return (
    <dl className="divide-y divide-line rounded-group bg-surface">
      {rows.map(([k, v]) => (
        <div
          key={k}
          className="flex items-baseline justify-between gap-4 px-4 py-2.5"
        >
          <dt className="text-sm text-ink-2">{k}</dt>
          <dd className="text-[0.9375rem] font-medium text-ink tabular-nums">
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function TrustCard({
  schoolId,
  published,
  noticePublished,
  canPublish,
}: {
  schoolId: string;
  published: boolean;
  noticePublished: boolean;
  canPublish: boolean;
}) {
  const { setTrustPublished } = useActions();
  const { pending, error, run } = useRun();
  return (
    <Card className="space-y-3">
      <div className="flex items-start gap-3">
        <ExternalLink
          aria-hidden
          className="mt-0.5 size-5 shrink-0 text-brand"
        />
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Parent Trust page</CardTitle>
            <Badge tone={published ? "brand" : "neutral"}>
              {published ? "Published" : "Not published"}
            </Badge>
          </div>
          <CardDescription className="text-pretty">
            A public page for parents: the school's published privacy notice,
            what it asks consent for, its registration and how to reach it.
            School-level information only, never a child's. It is public only
            while the school chooses to publish it.
          </CardDescription>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {published &&
          schoolId &&
          (IS_DEMO ? (
            // The demo lives in this tab's memory: a new tab would start afresh.
            <Link to={`/trust/${schoolId}`} className={linkClass}>
              Open the Parent Trust page
            </Link>
          ) : (
            <a
              href={`/trust/${schoolId}`}
              target="_blank"
              rel="noopener"
              className={linkClass}
            >
              Open the Parent Trust page
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ))}
        {canPublish && (
          <Button
            variant={published ? "secondary" : "primary"}
            loading={pending}
            onClick={() =>
              void run(() => setTrustPublished({ published: !published }))
            }
          >
            {published ? "Withdraw the page" : "Publish the page"}
          </Button>
        )}
        {!noticePublished && (
          <Badge tone="amber">
            Publish the privacy notice to show it there
          </Badge>
        )}
      </div>
      <p role="status" className="text-sm text-muted">
        {published
          ? "The page is public. Withdraw it at any time."
          : "The page is not public."}
      </p>
      <FormError message={error} />
    </Card>
  );
}

/** Evidence (FR17): the audit trail, the evidence pack, the board report and the Parent Trust page. */
export default function EvidencePage() {
  const state = useSchoolState();
  const e = useEvidence();
  const verdict = useStoredVerdict(
    state.status === "ready" ? state.info.school._id : undefined,
  );
  if (state.status !== "ready") return null;
  const { school, me } = state.info;
  const canExport = ROLE_RANK[me.role] >= ROLE_RANK.data_lead;

  return (
    <>
      <PageHeader
        title="Evidence"
        leading={<BackLink to="/app/more" label="More" />}
      />
      <div className="mx-auto max-w-3xl space-y-6 px-4 pt-2 pb-8 tablet:px-6 tablet:pt-6">
        <p className="text-[0.9375rem] text-pretty text-ink-2">
          What the school can show the ODPC, its board and parents, built from
          the records Linda already keeps.
        </p>

        <AuditCard isOwner={me.role === "owner"} schoolId={school._id} />

        <Card className="space-y-4">
          <div className="flex items-start gap-3">
            <FileCheck2
              aria-hidden
              className="mt-0.5 size-5 shrink-0 text-brand"
            />
            <div className="space-y-1">
              <CardTitle>Evidence pack</CardTitle>
              <CardDescription className="text-pretty">
                Registration status, records of processing, suppliers,
                safeguards, published documents, consent coverage, breach and
                request logs and the audit result, in one document for an
                inspection.
              </CardDescription>
            </div>
          </div>
          {e ? (
            <Figures e={e} />
          ) : (
            <Skeleton className="h-48 w-full rounded-group" />
          )}
          {canExport ? (
            <>
              <div className="flex flex-wrap gap-2">
                <Link to="/app/evidence/pack" className={linkClass}>
                  <ClipboardList aria-hidden className="size-4" />
                  Open the printable pack
                </Link>
                <Button
                  variant="secondary"
                  disabled={!e}
                  onClick={() =>
                    e &&
                    download(
                      `evidence-pack-${isoDayEat(e.now)}.json`,
                      evidenceJson(e, verdict),
                      "application/json",
                    )
                  }
                >
                  <Download aria-hidden className="size-4" />
                  Download the data (JSON)
                </Button>
              </div>
              <p className="text-sm text-pretty text-muted">
                {verdict
                  ? "The pack and the download include your last real verification (never the demo's changed-event check)."
                  : me.role === "owner"
                    ? "Verify the audit trail first to include its result in the pack and the download."
                    : "The pack and the download include the audit result once an owner verifies it in this browser."}{" "}
                Breach titles and reasons are included as written; the names and
                contacts of people who made requests are not.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">
              Data leads and owners export the pack.
            </p>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-start gap-3">
            <Presentation
              aria-hidden
              className="mt-0.5 size-5 shrink-0 text-brand"
            />
            <div className="space-y-1">
              <CardTitle>Board report</CardTitle>
              <CardDescription className="text-pretty">
                A one-page summary for the board or proprietor each term:
                readiness, consent, incidents and deadlines met.
              </CardDescription>
            </div>
          </div>
          <Link to="/app/evidence/board" className={linkClass}>
            Open the board report
          </Link>
        </Card>

        <TrustCard
          schoolId={school._id}
          published={school.trustPublished}
          noticePublished={
            !!e?.documents.find((d) => d.kind === "privacy_notice")?.published
          }
          canPublish={canExport}
        />
      </div>
    </>
  );
}
