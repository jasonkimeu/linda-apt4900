import { CheckCircle2, CircleDashed } from "lucide-react";
import { type ReactNode } from "react";
import { PageHeader } from "~/components/shell/page-header";
import { Badge } from "~/components/ui/badge";
import { Card, CardDescription, CardTitle } from "~/components/ui/card";
import { Countdown } from "~/components/ui/countdown";
import { Skeleton } from "~/components/ui/empty-state";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { ProgressRing } from "~/components/ui/progress-ring";
import { Link } from "react-router";
import {
  useConsent,
  useIncidents,
  useReadiness,
  useSchoolState,
} from "~/lib/backend";
import { REQUEST_RULES, breachDue } from "../../../convex/lib/deadlines";
import {
  RENEW_BY_DAYS,
  RENEW_WARNING_DAYS,
  registrationStatus,
} from "../../../convex/lib/evidence";
import { useNow } from "~/lib/clock";
import { IS_DEMO } from "~/lib/env";

export const meta = () => [{ title: "Home · Linda" }];

function SectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-lg font-semibold tracking-tight text-ink">
      {children}
    </h2>
  );
}

/**
 * Home: registration readiness and the steps that raise it (docs/DESIGN.md
 * §7), consent coverage from the consent hub, and the legal deadlines from
 * breaches and parents' requests.
 */
export default function AppHome() {
  const state = useSchoolState();
  const r = useReadiness();
  const incidents = useIncidents();
  const school = state.status === "ready" ? state.info.school : undefined;
  // Open legal clocks, soonest first: registration renewal, unreported
  // breaches with a real risk of harm (72 hours, s. 43) and open requests.
  const now = useNow();
  const registration = registrationStatus(school?.odpcExpiresAt, now);
  const deadlines = [
    // Renewal reminder from 60 days before the certificate expires (FR19).
    // The deadline is the last day to apply: 30 days before expiry.
    ...(registration.state !== "none" && registration.state !== "current"
      ? [
          {
            id: "odpc-registration",
            kind: "Registration",
            title:
              registration.state === "expired"
                ? "Renew the school's expired ODPC registration"
                : "Apply to renew the school's ODPC registration",
            // Expired: count from the expiry itself, as the card and board say.
            deadline:
              registration.state === "expired"
                ? registration.expiresAt
                : registration.renewBy,
            windowMs: (RENEW_WARNING_DAYS - RENEW_BY_DAYS) * 86_400_000,
            to: "/app/registration",
          },
        ]
      : []),
    ...(incidents?.breaches ?? [])
      .filter(
        (b) =>
          b.status === "open" &&
          b.realRiskOfHarm &&
          b.notifiedOdpcAt === undefined,
      )
      .map((b) => ({
        id: b._id,
        kind: "Breach",
        title: b.title,
        deadline: breachDue(b.discoveredAt),
        windowMs: breachDue(b.discoveredAt) - b.discoveredAt,
        to: "/app/incidents",
      })),
    ...(incidents?.requests ?? [])
      .filter((r) => r.status === "open")
      .map((r) => ({
        id: r._id,
        kind: REQUEST_RULES[r.type].label,
        title: `From ${r.requesterName}`,
        deadline: r.dueAt,
        windowMs: r.dueAt - r.receivedAt,
        to: "/app/incidents",
      })),
  ].sort((a, b) => a.deadline - b.deadline);
  const left = r?.items.filter((i) => !i.done).length ?? 0;
  const consent = useConsent();
  // The first active purpose, for the coverage card.
  const purpose = consent?.purposes[0];
  const total = consent?.learners.length ?? 0;
  const yes = purpose
    ? (consent?.learners.filter((l) => l.consent[purpose.id] === "granted")
        .length ?? 0)
    : 0;

  return (
    <>
      <PageHeader title="Home" />
      <div className="mx-auto max-w-5xl space-y-8 px-4 pt-2 tablet:px-6 tablet:pt-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[0.9375rem] text-ink-2">{school?.name}</p>
          {IS_DEMO && <Badge>Demo school</Badge>}
        </div>

        <div className="grid gap-4 tablet:grid-cols-2">
          <Card className="flex items-center gap-5">
            {r ? (
              <ProgressRing
                value={r.score / 100}
                label="Registration readiness"
              />
            ) : (
              <Skeleton className="size-[132px] shrink-0 rounded-full" />
            )}
            <div className="min-w-0 space-y-1">
              <CardTitle>Registration readiness</CardTitle>
              <CardDescription className="text-pretty">
                {!r
                  ? "Checking your school's records."
                  : r.ready
                    ? "Your school is registration-ready. Keep your records current each term."
                    : `${left} ${left === 1 ? "step" : "steps"} left before your school is registration-ready.`}
              </CardDescription>
            </div>
          </Card>

          {purpose && total > 0 && (
            <Card className="flex items-center gap-5">
              <ProgressRing
                value={yes / total}
                label={`${purpose.title}: consent coverage`}
              />
              <div className="min-w-0 space-y-1">
                <CardTitle>{purpose.title}</CardTitle>
                <CardDescription className="text-pretty">
                  {yes} of {total} learners have a parent's yes on record.
                </CardDescription>
                <Link
                  to="/app/consent"
                  className="text-sm font-medium text-brand underline-offset-4 hover:underline"
                >
                  Open the consent hub
                </Link>
              </div>
            </Card>
          )}
        </div>

        <section aria-labelledby="next-steps" className="space-y-3">
          <SectionTitle id="next-steps">Steps to registration</SectionTitle>
          {r ? (
            <InsetGroup footer="Registration-ready means every step is done. The certificate itself is the ODPC's decision.">
              {r.items.map((item) => (
                <InsetRow
                  key={item.key}
                  icon={
                    item.done ? (
                      <CheckCircle2 className="size-4 text-brand" aria-hidden />
                    ) : (
                      <CircleDashed className="size-4" aria-hidden />
                    )
                  }
                  label={
                    <>
                      {item.title}
                      <span className="sr-only">
                        {item.done ? ", done" : ", to do"}
                      </span>
                    </>
                  }
                  subtitle={item.detail}
                  to={item.to}
                />
              ))}
            </InsetGroup>
          ) : (
            <Skeleton className="h-72 w-full rounded-group" />
          )}
        </section>

        {deadlines.length > 0 && (
          <section aria-labelledby="deadlines" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <SectionTitle id="deadlines">Deadlines</SectionTitle>
              <Link
                to="/app/incidents"
                className="text-sm font-medium text-brand underline-offset-4 hover:underline"
              >
                Open incidents
              </Link>
            </div>
            <div className="grid gap-3 tablet:grid-cols-2">
              {deadlines.slice(0, 4).map((d) => (
                <Card key={d.id} className="space-y-2 p-4">
                  <Badge tone={d.kind === "Breach" ? "red" : "neutral"}>
                    {d.kind}
                  </Badge>
                  <p className="text-[0.9375rem] text-ink">
                    <Link
                      to={d.to}
                      className="underline-offset-4 hover:underline"
                    >
                      {d.title}
                    </Link>
                  </p>
                  <Countdown deadline={d.deadline} windowMs={d.windowMs} />
                </Card>
              ))}
            </div>
            {deadlines.length > 4 && (
              <Link
                to="/app/incidents"
                className="text-sm font-medium text-brand underline-offset-4 hover:underline"
              >
                And {deadlines.length - 4} more in Incidents
              </Link>
            )}
          </section>
        )}
      </div>
    </>
  );
}
