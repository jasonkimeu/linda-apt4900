import { type ReactNode } from "react";

/** A numbered section of a printable report (the Registration Pack's style). */
export function Section({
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
      aria-labelledby={`e${no}`}
      className="break-inside-avoid space-y-3 rounded-card bg-white p-5 ring-1 ring-line tablet:p-6"
    >
      <h2
        id={`e${no}`}
        className="flex items-baseline gap-3 text-lg font-semibold tracking-tight text-ink"
      >
        <span aria-hidden className="font-mono text-sm text-brand">
          §{no}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="grid gap-0.5 border-t border-line py-2.5 first:border-t-0 first:pt-0 tablet:grid-cols-[14rem_1fr] tablet:gap-4"
        >
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="text-[0.9375rem] text-pretty [overflow-wrap:anywhere] text-ink">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A compact table that scrolls sideways on phones rather than the page. */
export function Table({
  label,
  head,
  rows,
  empty,
}: {
  /** Names the scrollable region for keyboard and screen reader users. */
  label: string;
  head: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    // Focusable, so a keyboard can scroll it on a phone.
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className="-mx-1 overflow-x-auto px-1"
    >
      <table className="w-full min-w-[32rem] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-muted">
            {head.map((h) => (
              <th key={h} scope="col" className="py-2 pr-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line last:border-0">
              {r.map((c, j) => (
                <td key={j} className="py-2 pr-3 align-top text-ink">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
