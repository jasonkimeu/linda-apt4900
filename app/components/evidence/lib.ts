/** Helpers for the evidence screens (kept apart for fast refresh). */
import type { BadgeTone } from "~/components/ui/badge";
import type { RegistrationStatus } from "../../../convex/lib/evidence";

export const STATUS: Record<
  RegistrationStatus["state"],
  { label: string; tone: BadgeTone }
> = {
  none: { label: "Not recorded", tone: "neutral" },
  current: { label: "Registered", tone: "brand" },
  renew_soon: { label: "Renew soon", tone: "amber" },
  renew_overdue: { label: "Renewal overdue", tone: "red" },
  expired: { label: "Expired", tone: "red" },
};

/** What parents see: registration, without the school's internal reminders. */
export const PUBLIC_STATUS: Record<
  RegistrationStatus["state"],
  { label: string; tone: BadgeTone } | null
> = {
  none: null,
  current: { label: "Registered with the ODPC", tone: "brand" },
  renew_soon: { label: "Registered with the ODPC", tone: "brand" },
  renew_overdue: { label: "Registered with the ODPC", tone: "brand" },
  expired: { label: "ODPC registration expired", tone: "neutral" },
};

/** The date in East Africa Time, as YYYY-MM-DD (file names). */
export const isoDayEat = (at: number) =>
  new Date(at + 3 * 3_600_000).toISOString().slice(0, 10);

export const dayEat = (at?: number) =>
  at === undefined
    ? ""
    : new Date(at).toLocaleDateString("en-KE", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Africa/Nairobi",
      });

export const pct = (n: number, d: number) =>
  d === 0 ? "–" : `${Math.round((100 * n) / d)}%`;

/** Saves text as a file in the browser (the evidence pack's JSON). */
export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
