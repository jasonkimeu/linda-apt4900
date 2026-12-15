import type { FunctionReturnType } from "convex/server";
import { useEffect, useState, type ReactNode } from "react";
import { LogoMark } from "~/components/brand/logo";
import { Button } from "~/components/ui/button";
import type { internal } from "../../convex/_generated/api";

/**
 * Live statistics (the backend demonstration): every figure here is fetched
 * from GET /api/stats, which computes it from the database on each request
 * (convex/stats.ts). Synthetic school, aggregates only.
 */
export const meta = () => [
  { title: "Live statistics · Linda" },
  { name: "robots", content: "noindex" },
];

type Stats = NonNullable<FunctionReturnType<typeof internal.stats.forSchool>>;
type State =
  { kind: "loading" } | { kind: "error" } | { kind: "ok"; stats: Stats };

const ENDPOINT = "/api/stats";
const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((n / d) * 100));

async function fetchStats(): Promise<State> {
  try {
    const res = await fetch(ENDPOINT, { cache: "no-store" });
    if (!res.ok) return { kind: "error" };
    return { kind: "ok", stats: (await res.json()) as Stats };
  } catch {
    return { kind: "error" };
  }
}

function Card({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: string;
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-ink tabular-nums">
        {value}
      </p>
      {note && <p className="mt-1 text-sm text-ink-2">{note}</p>}
    </div>
  );
}

export default function Live() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [tick, setTick] = useState(0);
  const refresh = () => setTick((n) => n + 1);
  useEffect(() => {
    let live = true;
    void fetchStats().then((next) => {
      if (live) setState(next);
    });
    return () => {
      live = false;
    };
  }, [tick]);
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) refresh();
    }, 15_000);
    return () => clearInterval(t);
  }, []);

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-10 tablet:px-6 tablet:py-14">
      <header className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-muted">
          <LogoMark className="size-5" />
          Linda · live statistics
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-balance text-ink">
          {state.kind === "ok" ? state.stats.school : "Live statistics"}
        </h1>
        <p className="text-pretty text-ink-2">
          Every figure on this page is read from the database when you load it,
          through{" "}
          <a
            href={ENDPOINT}
            className="font-mono text-[0.9375rem] font-medium text-brand underline-offset-4 hover:underline"
          >
            GET {ENDPOINT}
          </a>
          . Synthetic school; aggregates only.
        </p>
      </header>

      <div aria-live="polite">
        {state.kind === "loading" && (
          <p role="status" className="text-muted">
            Loading…
          </p>
        )}
        {state.kind === "error" && (
          <p role="alert" className="text-ink-2">
            The statistics are not available right now. Try again in a minute.
          </p>
        )}
        {state.kind === "ok" && <StatsView s={state.stats} />}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6 text-sm text-muted">
        <span>
          {state.kind === "ok" &&
            `Generated ${new Date(state.stats.generatedAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })} EAT`}
        </span>
        <Button variant="secondary" onClick={refresh}>
          Refresh
        </Button>
      </footer>
    </main>
  );
}

function StatsView({ s }: { s: Stats }) {
  const b = s.incidents.breaches;
  const r = s.incidents.requests;
  return (
    <div className="space-y-8">
      <section aria-label="Summary" className="grid gap-4 tablet:grid-cols-3">
        <Card
          label="Readiness score"
          value={`${s.readiness.score}%`}
          note={`${s.readiness.done} of ${s.readiness.total} steps done`}
        />
        <Card label="Active learners" value={s.learners} />
        <Card
          label="Deadlines met"
          value={s.deadlinesMet === null ? "None due" : `${s.deadlinesMet}%`}
          note="Breach reports and rights requests"
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight text-ink">
          Consent coverage
        </h2>
        <ul className="space-y-3">
          {s.consent.map((c) => (
            <li key={c.purpose} className="space-y-1">
              <div className="flex justify-between gap-4 text-[0.9375rem]">
                <span className="text-ink">{c.purpose}</span>
                <span className="text-ink-2 tabular-nums">
                  {c.granted} of {c.total} · {pct(c.granted, c.total)}%
                </span>
              </div>
              <div
                aria-hidden
                className="h-2 overflow-hidden rounded-full bg-line"
              >
                <div
                  className="h-full rounded-full bg-brand"
                  style={{ width: `${pct(c.granted, c.total)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-4 tablet:grid-cols-2">
        <Card
          label="Breaches logged"
          value={b.total}
          note={`${b.open} open · ${b.reportable} reportable · ${b.reportedOnTime} reported within 72 h`}
        />
        <Card
          label="Rights requests"
          value={r.total}
          note={`${r.open} open · ${r.closedOnTime} closed on time · ${r.overdue} overdue`}
        />
        <Card
          label="Processing activities"
          value={s.inventory.activities}
          note={`${s.inventory.safeguards} safeguards recorded`}
        />
        <Card
          label="Suppliers"
          value={s.inventory.suppliers}
          note={`${s.inventory.suppliersWithoutDpa} without a data processing agreement`}
        />
      </section>
    </div>
  );
}
