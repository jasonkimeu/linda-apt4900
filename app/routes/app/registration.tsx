import { ExternalLink, Printer } from "lucide-react";
import { type ReactNode } from "react";
import { Link } from "react-router";
import { RegistrationCard } from "~/components/evidence/registration-card";
import { BackLink } from "~/components/shell/coming-soon";
import { PageHeader } from "~/components/shell/page-header";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/empty-state";
import { usePack, useReadiness, useSchoolState } from "~/lib/backend";
import { formatKes } from "~/lib/format";
import {
  DATA_SUBJECT_LABELS,
  LAWFUL_BASIS_LABELS,
  LEGAL_ESTABLISHMENT_LABELS,
  SENSITIVE_LABELS,
  TURNOVER_LABELS,
} from "../../../convex/lib/inventory";

export const meta = () => [{ title: "Registration Pack · Linda" }];

const missing = <span className="text-amber">Not recorded yet</span>;

function Section({
  no,
  title,
  children,
}: {
  no: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`s${no}`}
      className="break-inside-avoid space-y-3 rounded-card bg-white p-5 ring-1 ring-line tablet:p-6"
    >
      <h2
        id={`s${no}`}
        className="flex items-baseline gap-3 text-lg font-semibold tracking-tight text-ink"
      >
        <span className="font-mono text-sm text-brand">§{no}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid gap-0.5 border-t border-line py-2.5 first:border-t-0 first:pt-0 tablet:grid-cols-[12rem_1fr] tablet:gap-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-[0.9375rem] text-ink">{value ?? missing}</dd>
    </div>
  );
}

/**
 * The Registration Pack: the school's answers arranged by the sections of
 * Form DPR 1, ready to copy into the ODPC's online registration portal.
 */
export default function Registration() {
  const pack = usePack();
  const r = useReadiness();
  const state = useSchoolState();
  // Once registered, "finish before you register" no longer applies.
  const registered =
    state.status === "ready" && !!state.info.school.odpcCertificate;

  return (
    <>
      <PageHeader
        title="Registration Pack"
        leading={<BackLink to="/app/more" label="More" />}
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
      <div className="mx-auto max-w-3xl space-y-5 px-4 pt-2 tablet:px-6 tablet:pt-6">
        <p className="text-[0.9375rem] text-pretty text-ink-2">
          Your answers, arranged by the sections of the ODPC registration form
          (Form DPR 1). Copy them into the ODPC's portal; Linda does not submit
          for you.{" "}
          <a
            href="https://www.odpc.go.ke/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-brand underline-offset-4 hover:underline print:hidden"
          >
            Open the ODPC website{" "}
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        </p>
        <RegistrationCard />
        {r && !r.ready && !registered && (
          <p className="rounded-group bg-amber-tint px-4 py-3 text-[0.9375rem] text-amber print:hidden">
            Your readiness is {r.score}%. Finish the{" "}
            <Link
              to="/app"
              className="font-medium underline underline-offset-4"
            >
              steps on Home
            </Link>{" "}
            before you register, so every section is complete.
          </p>
        )}

        {!pack ? (
          <Skeleton className="h-96 w-full rounded-card" />
        ) : (
          <>
            <section
              aria-labelledby="fee"
              className="rounded-card bg-surface p-5 tablet:p-6"
            >
              <h2 id="fee" className="text-sm font-medium text-muted">
                Registration fee (Second Schedule)
              </h2>
              {pack.fee ? (
                <>
                  <p className="mt-1 text-2xl font-semibold tracking-tight text-ink">
                    {formatKes(pack.fee.registration)}{" "}
                    <span className="text-base font-normal text-ink-2">
                      · {pack.fee.label} category
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-ink-2">
                    Renewal every two years: {formatKes(pack.fee.renewal)}. The
                    certificate is valid for 24 months.
                  </p>
                  {pack.fee.ambiguous && (
                    <p className="mt-2 text-sm text-amber">
                      Your staff count and turnover point to different
                      categories. We show the higher one; confirm with the ODPC
                      before you pay.
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-[0.9375rem] text-ink-2">
                  Add your staff count and turnover in Settings to see your fee.
                </p>
              )}
            </section>

            <Section no={1} title="Basic details">
              <dl>
                <Row label="Name" value={pack.section1.name} />
                <Row
                  label="Postal address"
                  value={pack.section1.postalAddress}
                />
                <Row
                  label="Telephone"
                  value={
                    pack.section1.phone && (
                      <span className="font-mono">{pack.section1.phone}</span>
                    )
                  }
                />
                <Row label="Email" value={pack.section1.email} />
                <Row label="County" value={pack.section1.county} />
                <Row label="Country" value={pack.section1.country} />
                <Row label="Sector" value={pack.section1.sector} />
                <Row
                  label="Legal establishment"
                  value={
                    pack.section1.legalEstablishment &&
                    LEGAL_ESTABLISHMENT_LABELS[pack.section1.legalEstablishment]
                  }
                />
              </dl>
            </Section>

            <Section no={2} title="Personal data">
              {pack.section2.length === 0 ? (
                <p>{missing}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {pack.section2.map((a, i) => (
                    <li key={i} className="space-y-1 py-3 first:pt-0 last:pb-0">
                      <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                        {a.name}
                        {a.parentalConsent && (
                          <Badge tone="brand">Parent's consent (s. 33)</Badge>
                        )}
                      </p>
                      <p className="text-sm text-ink-2">
                        <span className="text-muted">Whose: </span>
                        {a.subjects
                          .map((s) => DATA_SUBJECT_LABELS[s])
                          .join(", ")}
                      </p>
                      <p className="text-sm text-ink-2">
                        <span className="text-muted">What: </span>
                        {a.data.join(", ") || "Not listed"}
                      </p>
                      <p className="text-sm text-ink-2">
                        <span className="text-muted">Why: </span>
                        {a.purpose}{" "}
                        <span className="text-muted">
                          ({LAWFUL_BASIS_LABELS[a.lawfulBasis]})
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section no={3} title="Sensitive personal data">
              {pack.section3.applicable ? (
                <ul className="space-y-2">
                  {pack.section3.purposes.map((p, i) => (
                    <li key={i} className="text-[0.9375rem] text-ink-2">
                      <span className="font-medium text-ink">
                        {p.types.map((t) => SENSITIVE_LABELS[t]).join(", ")}
                      </span>
                      {" · "}
                      {p.name}: {p.purpose}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[0.9375rem] text-ink-2">Not applicable.</p>
              )}
            </Section>

            <Section no={4} title="Transfer of data outside Kenya">
              {pack.section4.applicable ? (
                <ul className="space-y-1 text-[0.9375rem] text-ink-2">
                  {pack.section4.suppliers.map((x, i) => (
                    <li key={i}>
                      {x.name}: {x.country}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[0.9375rem] text-ink-2">Not applicable.</p>
              )}
            </Section>

            <Section no={5} title="Measures to protect personal data">
              {pack.section5.length === 0 ? (
                <p>{missing}</p>
              ) : (
                <ol className="list-decimal space-y-2 pl-5 text-[0.9375rem] text-ink-2 marker:text-muted">
                  {pack.section5.map((m, i) => (
                    <li key={i}>
                      <span className="text-ink">{m.risk}.</span> {m.safeguard}
                    </li>
                  ))}
                </ol>
              )}
            </Section>

            <Section no={6} title="Number of employees">
              <p className="text-[0.9375rem] text-ink-2">
                {pack.section6 ? `${pack.section6} employees` : missing}
              </p>
            </Section>

            <Section no={7} title="Previous year's annual turnover">
              <p className="text-[0.9375rem] text-ink-2">
                {pack.section7 ? TURNOVER_LABELS[pack.section7] : missing}
              </p>
            </Section>

            <p className="pb-4 text-[0.8125rem] text-muted">
              Linda is a compliance workflow tool. It is not legal advice and is
              not affiliated with or endorsed by the Office of the Data
              Protection Commissioner.
            </p>
          </>
        )}
      </div>
    </>
  );
}
