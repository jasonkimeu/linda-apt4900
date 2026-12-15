/** The page clock shared by countdowns, reminders and status badges. */
import { useSyncExternalStore } from "react";

/** One-second clock shared by every countdown on the page. */
export function subscribeToClock(onTick: () => void) {
  const id = window.setInterval(onTick, 1000);
  return () => window.clearInterval(id);
}

/** Rounded to the second so the snapshot is stable within a tick. */
export function readClock(): number {
  return Math.floor(Date.now() / 1000) * 1000;
}
function readMinute(): number {
  return Math.floor(Date.now() / 60_000) * 60_000;
}

/**
 * The current time, to the minute, from the same clock as the countdowns:
 * reminders and status badges stay in step with them while a page is open.
 */
export function useNow(): number {
  return useSyncExternalStore(subscribeToClock, readMinute, readMinute);
}
