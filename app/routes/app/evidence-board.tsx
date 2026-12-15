import { Printer } from "lucide-react";
import { dayEat, pct, STATUS } from "~/components/evidence/lib";
import { useEvidence, type Evidence } from "~/components/evidence/use-evidence";
import { BackLink } from "~/components/shell/coming-soon";
import { PageHeader } from "~/components/shell/page-header";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/empty-state";
import { formatDateTime } from "~/lib/format";
import { breachDue } from "../../../convex/lib/deadlines";

export const meta = () => [{ title: "Board report · Linda" }];

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** What the board should know or decide, from the same figures as the pack. */
function actions(e: Evidence): string[] {
  const out: string[] = [];
  const r = e.registration;
  if (r.state === "none")
    out.push(
      "Record the ODPC registration certificate once the school is registered.",
    );
  if (r.state === "renew_soon")
    out.push(
      `Apply to renew the ODPC registration by ${dayEat(r.renewBy)} (it expires on ${dayEat(r.expiresAt)}).`,
    );
  if (r.state === "renew_overdue")
    out.push(
      `Apply to renew the ODPC registration now: the ODPC expected it by ${dayEat(r.renewBy)}, and it expires on ${dayEat(r.expiresAt)}.`,
    );
  if (r.state === "expired")
    out.push(
      `The ODPC registration expired on ${dayEat(r.expiresAt)}: renew it now.`,
    );
  const left = e.readiness.items.filter((i) => !i.done).length;
  if (left > 0)
    out.push(
      `${plural(left, "step remains", "steps remain")} before the school is registration-ready.`,
    );
  const undrafted = e.documents.filter((d) => !d.latest).length;
  const unpublished = e.documents.filter(
    (d) => d.latest && !d.published,
  ).length;
  if (undrafted > 0)
    out.push(
      `Draft, approve and publish ${plural(undrafted, "document", "documents")}.`,
    );
  if (unpublished > 0)
    out.push(
      `Approve and publish ${plural(unpublished, "drafted document", "drafted documents")}.`,
    );
  const clock = e.incidents.breaches.filter(
    (b) =>
      b.status === "open" &&
      b.realRiskOfHarm &&
      b.notifiedOdpcAt === undefined &&
      breachDue(b.discoveredAt) >= e.now,
  );
  if (clock.length > 0)
    out.push(
      `${plural(clock.length, "breach must", "breaches must")} be reported to the ODPC within 72 hours of discovery (the next by ${formatDateTime(Math.min(...clock.map((b) => breachDue(b.discoveredAt))))} EAT).`,
    );
  if (e.stats.breaches.overdue > 0)
    out.push(
      `${plural(e.stats.breaches.overdue, "breach report is", "breach reports are")} past the 72-hour limit.`,
    );
  if (e.stats.requests.overdue > 0)
    out.push(
      `${plural(e.stats.requests.overdue, "parent's request is", "parents' requests are")} overdue.`,
    );
  const missing = e.inventory.suppliers.filter((s) => !s.hasDpa).length;
  if (missing > 0)
    out.push(
      `Obtain written agreements from ${plural(missing, "supplier", "suppliers")}.`,
    );
  return out.length
    ? out
    : ["No action needed: the school's records are up to date."];
}

function Tile({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="break-inside-avoid rounded-card bg-white p-4 ring-1 ring-line">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-ink tabular-nums">
        {value}
      </p>
      <p className="mt-1 text-sm text-pretty text-ink-2">{note}</p>
    </div>
  );
}

/** The termly one-page board report (M7). */
export default function BoardReport() {
  const e = useEvidence();
  const granted = e?.coverage.reduce((n, c) => n + c.granted, 0) ?? 0;
  const asked = e?.coverage.reduce((n, c) => n + c.total, 0) ?? 0;
  return (
    <>
      <PageHeader
        title="Board report"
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
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[0.9375rem] text-ink-2">
                {e.school.name} · Data protection report · {dayEat(e.now)}
              </p>
              <Badge tone={STATUS[e.registration.state].tone}>
                ODPC: {STATUS[e.registration.state].label}
              </Badge>
            </div>
            <div className="grid gap-3 tablet:grid-cols-2">
              <Tile
                label="Registration readiness"
                value={`${e.readiness.score}%`}
                note={
                  e.readiness.ready
                    ? "Every step is done."
                    : "Steps remain; see the actions below."
                }
              />
              <Tile
                label="Consent coverage"
                value={e.coverage.length ? pct(granted, asked) : "–"}
                note={
                  e.coverage.length
                    ? `Across ${plural(e.coverage.length, "purpose", "purposes")} and ${e.learners} learners.`
                    : "No consent purposes are active."
                }
              />
              <Tile
                label="Breaches to date"
                value={String(e.stats.breaches.total)}
                note={`${e.stats.breaches.open} open; ${e.stats.breaches.reportedOnTime} of ${e.stats.breaches.reportable} with a real risk of harm reported within 72 hours.`}
              />
              <Tile
                label="Legal deadlines met"
                value={
                  e.deadlinesMet === null
                    ? "–"
                    : `${Math.round(e.deadlinesMet * 100)}%`
                }
                note={`Breach reports and ${plural(e.stats.requests.total, "parent's request", "parents' requests")} (${e.stats.requests.open} open).`}
              />
            </div>
            <section
              aria-labelledby="board-actions"
              className="break-inside-avoid space-y-2 rounded-card bg-white p-5 ring-1 ring-line"
            >
              <h2
                id="board-actions"
                className="text-lg font-semibold tracking-tight text-ink"
              >
                For the board
              </h2>
              <ul className="list-disc space-y-1.5 pl-5 text-[0.9375rem] text-ink-2">
                {actions(e).map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </section>
            <p className="text-sm text-muted">
              Prepared by Linda from the school's records. The full evidence
              pack and the audit trail are on the Evidence screen.
            </p>
          </>
        )}
      </div>
    </>
  );
}
