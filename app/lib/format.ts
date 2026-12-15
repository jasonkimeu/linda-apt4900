/**
 * Formatting shared by the app and marketing pages. Every user-facing time is
 * shown in Africa/Nairobi (docs/ARCHITECTURE.md §9); every amount in KES.
 */

export const NAIROBI_TZ = "Africa/Nairobi";

const kes = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
  maximumFractionDigits: 0,
});

/** "KES 94,900" — whole shillings, no decimals. */
export function formatKes(amount: number): string {
  if (!Number.isFinite(amount)) throw new RangeError("amount must be finite");
  // Intl renders "Ksh" for en-KE; Linda's style guide uses the ISO code.
  return kes.format(Math.round(amount)).replace(/^(Ksh|KES)\s?/u, "KES ");
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: NAIROBI_TZ,
  day: "numeric",
  month: "short",
  year: "numeric",
});

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: NAIROBI_TZ,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "22 Oct 2026" in Nairobi time. */
export function formatDate(ms: number): string {
  return dateFormat.format(ms);
}

/** "22 Oct, 14:05" in Nairobi time. */
export function formatDateTime(ms: number): string {
  return dateTimeFormat.format(ms);
}

const HOUR_MS = 3_600_000;

/**
 * Human remaining time for a deadline: whole days ("4 days") when more than
 * 72 hours remain, otherwise the ticking clock ("71:59:59"). The 72-hour
 * breach window therefore always shows the clock.
 */
export function formatRemaining(remainingMs: number): string {
  if (remainingMs > 72 * HOUR_MS) {
    // Rounded down, so the time shown is never more than the time left.
    const days = Math.floor(remainingMs / (24 * HOUR_MS));
    const hours = Math.floor((remainingMs % (24 * HOUR_MS)) / HOUR_MS);
    return `${days} days ${hours} h`;
  }
  return formatCountdown(remainingMs);
}

/**
 * Remaining time as "71:59:59" (hours may exceed 24 for the 72-hour clock).
 * Negative values clamp to "00:00:00".
 */
export function formatCountdown(remainingMs: number): string {
  const total = Math.max(0, Math.floor(remainingMs / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}
