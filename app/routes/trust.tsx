import { ConvexProvider, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { type ReactNode } from "react";
import { useParams } from "react-router";
import { LogoMark } from "~/components/brand/logo";
import { dayEat, PUBLIC_STATUS } from "~/components/evidence/lib";
import { Badge } from "~/components/ui/badge";
import { Markdown } from "~/components/ui/markdown";
import { getConvex } from "~/lib/convex-client";
import { demoRecords } from "~/lib/backend/demo";
import { demoActivePurposes } from "~/lib/backend/demo-consent";
import { useDemoPublishedNotice } from "~/lib/backend/demo-documents";
import { useNow } from "~/lib/clock";
import { api } from "../../convex/_generated/api";
import { registrationStatus } from "../../convex/lib/evidence";
import { contactsFrom } from "../../convex/lib/policies";

export const meta = () => [
  { title: "How we look after your information · Linda" },
  { name: "robots", content: "noindex" },
];

type Trust = NonNullable<FunctionReturnType<typeof api.trust.get>>;

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-line pt-6">
      <h2 className="text-xl font-semibold tracking-tight text-ink">{title}</h2>
      {children}
    </section>
  );
}

const linkClass = "font-medium text-brand underline-offset-4 hover:underline";
const odpc = (
  <a
    href="https://www.odpc.go.ke/"
    target="_blank"
    rel="noopener"
    className={linkClass}
  >
    www.odpc.go.ke
  </a>
);

/** The public page: school-level information only, never a child's. */
function TrustView({ t }: { t: Trust }) {
  const now = useNow();
  const reg = registrationStatus(t.registration?.expiresAt, now);
  const status = PUBLIC_STATUS[reg.state];
  const expired = reg.state === "expired";
  const phone = contactsFrom({ phone: t.phone }).SCHOOL_PHONE;
  return (
    <main className="mx-auto max-w-2xl space-y-8 px-4 py-10 tablet:px-6 tablet:py-14">
      <header className="space-y-3">
        <p className="text-sm font-medium tracking-wide text-brand uppercase">
          How we look after your family's information
        </p>
        <h1 className="text-4xl font-bold tracking-tight text-balance text-ink">
          {t.name}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {t.county && <span className="text-ink-2">{t.county} County</span>}
          {status && <Badge tone={status.tone}>{status.label}</Badge>}
        </div>
      </header>

      {t.registration && (
        <Block
          title={
            expired
              ? "Registration with the Data Protection Commissioner"
              : "Registered with the Data Protection Commissioner"
          }
        >
          <p className="text-[0.9375rem] text-ink-2">
            Certificate {t.registration.certificate}
            {t.registration.expiresAt
              ? `, ${expired ? "expired on" : "valid until"} ${dayEat(t.registration.expiresAt)}`
              : ""}
            . The Office of the Data Protection Commissioner publishes the
            register of data controllers at {odpc}.
          </p>
        </Block>
      )}

      <Block title="What we ask your consent for">
        {t.purposes.length ? (
          <>
            <ul className="space-y-3">
              {t.purposes.map((p, i) => (
                <li key={i} className="rounded-group bg-surface px-4 py-3">
                  <p className="font-medium text-ink">{p.title}</p>
                  <p className="text-[0.9375rem] text-ink-2">
                    {p.plainDescription}
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-[0.9375rem] text-pretty text-ink-2">
              We ask separately for each child and each purpose, by SMS. Saying
              no never affects your child's place or treatment. You can change
              your mind at any time: reply <b>LINDA</b>, your reference code and{" "}
              <b>ONDOA</b> to our SMS, use the link in it, or tell the school.
            </p>
          </>
        ) : (
          <p className="text-[0.9375rem] text-ink-2">
            The school does not currently ask for optional consent.
          </p>
        )}
      </Block>

      <Block title="Our privacy notice">
        {t.privacyNotice ? (
          <>
            <p className="text-sm text-muted">
              Version {t.privacyNotice.version}
              {t.privacyNotice.publishedAt
                ? `, published ${dayEat(t.privacyNotice.publishedAt)}`
                : ""}
            </p>
            <div className="rounded-card bg-white p-5 ring-1 ring-line">
              <Markdown text={t.privacyNotice.body} level={3} />
            </div>
          </>
        ) : (
          <p className="text-[0.9375rem] text-ink-2">
            The school has not published its privacy notice here yet. Ask the
            school office for a copy.
          </p>
        )}
      </Block>

      {(t.phone || t.email) && (
        <Block title="Contact the school">
          <ul className="space-y-1 text-[0.9375rem]">
            {t.phone && (
              <li>
                <a href={`tel:${t.phone}`} className={linkClass}>
                  {phone}
                </a>
              </li>
            )}
            {t.email && (
              <li>
                <a href={`mailto:${t.email}`} className={linkClass}>
                  {t.email}
                </a>
              </li>
            )}
          </ul>
          <p className="text-[0.9375rem] text-pretty text-ink-2">
            If you are not satisfied, you can complain to the Office of the Data
            Protection Commissioner ({odpc}).
          </p>
        </Block>
      )}

      <footer className="flex items-center gap-2 border-t border-line pt-6 text-sm text-muted">
        <LogoMark className="size-5" />
        Kept up to date with Linda. School-level information only: no child's
        details are shown here.
      </footer>
    </main>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-content-center gap-2 px-6 text-center">
      <h1 className="text-xl font-semibold text-ink">{title}</h1>
      <p className="text-ink-2">{text}</p>
    </main>
  );
}

const NOT_PUBLISHED = {
  title: "No page here",
  text: "This school has not published a Parent Trust page at this address. Check the link the school gave you.",
};

function DemoTrust() {
  const { school } = demoRecords();
  const notice = useDemoPublishedNotice();
  if (!school.trustPublished) return <Message {...NOT_PUBLISHED} />;
  return (
    <TrustView
      t={{
        name: school.name,
        county: school.county,
        phone: school.phone,
        email: school.email,
        registration: school.odpcCertificate
          ? {
              certificate: school.odpcCertificate,
              expiresAt: school.odpcExpiresAt,
            }
          : null,
        privacyNotice: notice,
        purposes: demoActivePurposes().map((p) => ({
          title: p.title,
          plainDescription: p.plainDescription,
        })),
      }}
    />
  );
}

function LiveTrust({ schoolId }: { schoolId: string }) {
  const t = useQuery(api.trust.get, { schoolId });
  if (t === undefined)
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true">
        <LogoMark className="size-9 animate-pulse" />
        <span className="sr-only">Loading</span>
      </div>
    );
  return t ? <TrustView t={t} /> : <Message {...NOT_PUBLISHED} />;
}

/** Live: a plain Convex client (no Clerk), shared with the app if both are open. */
function LiveTrustPage() {
  const { schoolId = "" } = useParams();
  const url = import.meta.env.VITE_CONVEX_URL;
  if (!url)
    return (
      <Message
        title="Not available"
        text="This page is not configured. Please try again later."
      />
    );
  return (
    <ConvexProvider client={getConvex(url)}>
      <LiveTrust schoolId={schoolId} />
    </ConvexProvider>
  );
}

/**
 * The Parent Trust page: public, no sign-in (docs/ARCHITECTURE.md §6.6, §6.9).
 * Chosen at build time, like the backend adapter, so the demo build carries
 * no Convex client.
 */
// The literal comparison (not IS_DEMO from another module) lets the bundler
// drop the live branch, and the Convex client with it, from the demo build.
export default import.meta.env.VITE_DEMO === "1" ? DemoTrust : LiveTrustPage;
