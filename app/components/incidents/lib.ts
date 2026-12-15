/** Helpers for the incident screens (kept apart for fast refresh). */
import type { BadgeTone } from "~/components/ui/badge";
import {
  BREACH_HOURS,
  BREACH_REMINDER_HOURS,
  type DeadlineState,
} from "../../../convex/lib/deadlines";

const TZ = "Africa/Nairobi";
const EAT = 3 * 3_600_000;

export const when = (at?: number) =>
  at === undefined
    ? ""
    : new Date(at).toLocaleString("en-KE", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: TZ,
      }) + " EAT";

export const day = (at?: number) =>
  at === undefined
    ? ""
    : new Date(at).toLocaleDateString("en-KE", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: TZ,
      });

/**
 * Date-time inputs are in East Africa Time whatever the device's zone, so a
 * phone set to another zone cannot move a legal clock. Labels say so.
 */
export const toLocalInput = (at: number) =>
  new Date(at + EAT).toISOString().slice(0, 16);
export const fromLocalInput = (value: string) =>
  value ? Date.parse(`${value}:00+03:00`) : NaN;

export const STATE: Record<DeadlineState, { label: string; tone: BadgeTone }> =
  {
    on_track: { label: "On track", tone: "neutral" },
    due_soon: { label: "Due soon", tone: "amber" },
    overdue: { label: "Overdue", tone: "red" },
    done: { label: "Done", tone: "brand" },
  };

/** The in-app reminder at 24, 48 and 66 hours (docs/ARCHITECTURE.md §6.4). */
export function breachReminder(discoveredAt: number, now: number) {
  const h = (now - discoveredAt) / 3_600_000;
  const [first, second, last] = BREACH_REMINDER_HOURS;
  if (h >= BREACH_HOURS)
    return "The 72 hours have passed. Report now and give the reasons for the delay.";
  if (h >= last)
    return `Less than ${BREACH_HOURS - last} hours left to report to the ODPC.`;
  if (h >= second) return "Less than a day left to report to the ODPC.";
  if (h >= first) return "A day has passed since you found out.";
  return null;
}

/** Copies text; falls back to a hidden textarea where the clipboard API is blocked. */
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
