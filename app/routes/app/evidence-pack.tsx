import { Printer } from "lucide-react";
import { dayEat, pct, STATUS } from "~/components/evidence/lib";
import { Rows, Section, Table } from "~/components/evidence/print";
import { useEvidence } from "~/components/evidence/use-evidence";
import { useStoredVerdict } from "~/components/evidence/verdict";
import { useSchoolState } from "~/lib/backend";
import { ROLE_RANK } from "../../../convex/lib/inventory";
import { BackLink } from "~/components/shell/coming-soon";
import { PageHeader } from "~/components/shell/page-header";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/empty-state";
import { BREACH_KIND_LABELS } from "../../../convex/lib/breach";
import { REQUEST_RULES } from "../../../convex/lib/deadlines";
import {
  DATA_SUBJECT_LABELS,
  LAWFUL_BASIS_LABELS,
} from "../../../convex/lib/inventory";

export const meta = () => [{ title: "Evidence pack · Linda" }];

const STATUS_WORD = {
  draft: "draft",
  approved: "approved",
  published: "published",
  superseded: "replaced",
} as const;

/** The printable evidence pack (FR17): save as PDF from the print dialog. */
export default function EvidencePack() {
  const e = useEvidence();
  const state = useSchoolState();
  const verdict = useStoredVerdict(
    state.status === "ready" ? state.info.school._id : undefined,
  );
  if (state.status !== "ready")
    return <Skeleton className="mx-auto mt-6 h-96 max-w-3xl rounded-card" />;
  if (ROLE_RANK[state.info.me.role] < ROLE_RANK.data_lead)
    return (
      <>
        <PageHeader
          title="Evidence pack"
          leading={<BackLink to="/app/evidence" label="Evidence" />}
        />
        <p className="mx-auto max-w-3xl px-4 pt-2 text-[0.9375rem] text-ink-2 tablet:px-6 tablet:pt-6">
          Data leads and owners export the evidence pack.
        </p>
      </>
    );
  return (
    <>
      <PageHeader
        title="Evidence pack"
        leading={<BackLink to="/app/evidence" label="Evidence" />}
        actions={
          <Button
            variant="ghost"
            onClick={() => window.print()}
            aria-label="Print or save as PDF"
            className="print:hidden"
          >
            <Printer aria-hidden className="size-5" />
            <span className="hidden tablet:inline">Print</span>
          </Button>
        }
      />
      <div className="mx-auto max-w-3xl space-y-5 px-4 pt-2 pb-8 tablet:px-6 tablet:pt-6">
        <div className="hidden tablet:block print:hidden">
          <BackLink to="/app/evidence" label="Evidence" />
        </div>
        {!e ? (
          <Skeleton className="h-96 w-full rounded-card" />
        ) : (
          <>
            <p className="text-[0.9375rem] text-pretty text-ink-2">
              {e.school.name}
              {e.school.county ? `, ${e.school.county} County` : ""}. Prepared
              by Linda on {dayEat(e.now)} from the school's records. Use Print
              to save it as a PDF.
            </p>

            <Section no={1} title="Registration with the ODPC">
              <Rows
                rows={[
                  [
                    "Status",
                    <Badge key="s" tone={STATUS[e.registration.state].tone}>
                      {STATUS[e.registration.state].label}
                    </Badge>,
                  ],
                  ["Certificate", e.school.odpcCertificate ?? "Not recorded"],
                  [
                    "Expires",
                    e.school.odpcExpiresAt
                      ? dayEat(e.school.odpcExpiresAt)
                      : "Not recorded",
                  ],
                  [
                    "Readiness",
                    `${e.readiness.score}%${e.readiness.ready ? ", registration-ready" : ""}`,
                  ],
                ]}
              />
              <ul className="space-y-1 text-[0.9375rem] text-ink-2">
                {e.readiness.items.map((i) => (
                  <li key={i.key}>
                    {i.done ? "Done" : "To do"}: {i.title}
                  </li>
                ))}
              </ul>
            </Section>

            <Section no={2} title="Records of processing">
              <Table
                label="Records of processing"
                head={["Activity", "Whose data", "Legal basis", "Kept for"]}
                empty="No processing activities recorded."
                rows={e.inventory.activities.map((a) => [
                  <span key="n">
                    <b className="font-medium">{a.name}</b>
                    <br />
                    <span className="text-ink-2">{a.purpose}</span>
                  </span>,
                  a.dataSubjects.map((d) => DATA_SUBJECT_LABELS[d]).join(", "),
                  LAWFUL_BASIS_LABELS[a.lawfulBasis],
                  a.retention,
                ])}
              />
            </Section>

            <Section no={3} title="Suppliers and safeguards">
              <Table
                label="Suppliers"
                head={["Supplier", "Service", "Country", "Written agreement"]}
                empty="No suppliers recorded."
                rows={e.inventory.suppliers.map((s) => [
                  s.name,
                  s.service,
                  s.country,
                  s.hasDpa ? "Yes" : "Not yet",
                ])}
              />
              <Table
                label="Safeguards"
                head={["Risk", "Safeguard"]}
                empty="No safeguards recorded."
                rows={e.inventory.measures.map((m) => [m.risk, m.safeguard])}
              />
            </Section>

            <Section no={4} title="Documents">
              <Table
                label="Documents"
                head={["Document", "Published", "Latest version"]}
                empty="No documents."
                rows={e.documents.map((d) => [
                  d.title,
                  d.published
                    ? `Version ${d.published.version}, ${dayEat(d.published.publishedAt)}`
                    : "Not published",
                  d.latest
                    ? `Version ${d.latest.version}, ${STATUS_WORD[d.latest.status]}`
                    : "Not drafted",
                ])}
              />
            </Section>

            <Section no={5} title="Consent coverage">
              <Table
                label="Consent coverage"
                head={["Purpose", "Parents' yes on record", "Share"]}
                empty="No consent purposes are active."
                rows={e.coverage.map((c) => [
                  c.purpose,
                  `${c.granted} of ${c.total} learners`,
                  pct(c.granted, c.total),
                ])}
              />
              <p className="text-sm text-muted">
                Each answer is recorded per child and per purpose, with its
                channel and time, in the audit trail.
              </p>
            </Section>

            <Section no={6} title="Breaches">
              <Rows
                rows={[
                  ["Logged", String(e.stats.breaches.total)],
                  [
                    "With a real risk of harm",
                    String(e.stats.breaches.reportable),
                  ],
                  [
                    "Reported to the ODPC within 72 hours",
                    String(e.stats.breaches.reportedOnTime),
                  ],
                  [
                    "Reported late, with reasons",
                    String(e.stats.breaches.reportedLate),
                  ],
                  [
                    "Unreported and past 72 hours",
                    String(e.stats.breaches.overdue),
                  ],
                ]}
              />
              <Table
                label="Breaches"
                head={["Breach", "Found", "Real risk", "ODPC told", "Status"]}
                empty="No breaches logged."
                rows={e.incidents.breaches.map((b) => [
                  <span key="t">
                    {b.title}
                    <br />
                    <span className="text-ink-2">
                      {BREACH_KIND_LABELS[b.kind]}
                    </span>
                  </span>,
                  dayEat(b.discoveredAt),
                  b.realRiskOfHarm ? "Yes" : "No",
                  b.notifiedOdpcAt
                    ? dayEat(b.notifiedOdpcAt)
                    : b.realRiskOfHarm
                      ? "Not yet"
                      : "Not required",
                  b.status === "open" ? "Open" : "Closed",
                ])}
              />
            </Section>

            <Section no={7} title="Parents' requests">
              <Rows
                rows={[
                  ["Logged", String(e.stats.requests.total)],
                  ["Answered on time", String(e.stats.requests.closedOnTime)],
                  ["Answered late", String(e.stats.requests.closedLate)],
                  ["Open and overdue", String(e.stats.requests.overdue)],
                ]}
              />
              <Table
                label="Parents' requests"
                head={["Request", "Received", "Due", "Status"]}
                empty="No requests logged."
                rows={e.incidents.requests.map((r) => [
                  REQUEST_RULES[r.type].label,
                  dayEat(r.receivedAt),
                  dayEat(r.dueAt),
                  r.status === "open"
                    ? "Open"
                    : [
                        r.status === "completed" ? "Done" : "Refused",
                        dayEat(r.closedAt),
                      ]
                        .filter(Boolean)
                        .join(" "),
                ])}
              />
              <p className="text-sm text-muted">
                Names and contacts of the people who asked are kept in Linda,
                not in this pack.
              </p>
            </Section>

            <Section no={8} title="Audit trail">
              <p className="text-[0.9375rem] text-pretty text-ink-2">
                Every change behind this pack is recorded in a keyed,
                tamper-evident chain, which the school's owner verifies on the
                Evidence screen.
              </p>
              <Rows
                rows={
                  verdict
                    ? [
                        [
                          "Result",
                          verdict.intact
                            ? "Intact"
                            : `Broken at event ${verdict.brokenAt}`,
                        ],
                        [
                          "Events verified",
                          verdict.checked.toLocaleString("en"),
                        ],
                        [
                          "Latest event",
                          verdict.head
                            ? `${verdict.head.seq}, fingerprint ${verdict.head.mac}`
                            : "None",
                        ],
                        ["Verified", `${dayEat(verdict.at)}`],
                      ]
                    : [
                        [
                          "Result",
                          "Not verified for this pack: an owner verifies it on the Evidence screen, then opens the pack.",
                        ],
                      ]
                }
              />
            </Section>
          </>
        )}
      </div>
    </>
  );
}
