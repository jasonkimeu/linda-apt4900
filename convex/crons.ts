import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Lead retention: 12 months (docs/ARCHITECTURE.md §9).
crons.daily(
  "purge expired leads",
  { hourUTC: 0, minuteUTC: 30 },
  internal.leads.purgeExpired,
  {},
);

// Consent hub (docs/ARCHITECTURE.md §6.2). Reminders respect quiet hours
// (20:00–08:00 East Africa Time) through each request's nextReminderAt.
crons.hourly(
  "consent reminders and retries",
  { minuteUTC: 5 },
  internal.campaigns.remind,
  {},
);
crons.daily(
  "close expired consent requests",
  { hourUTC: 0, minuteUTC: 45 },
  internal.campaigns.closeExpired,
  {},
);
crons.daily(
  "draft re-consent campaigns",
  { hourUTC: 3, minuteUTC: 0 },
  internal.consent.draftReconsentAll,
  {},
);
crons.interval(
  "resume stuck campaign sends",
  { minutes: 15 },
  internal.campaigns.resumeStuck,
  {},
);
crons.daily(
  "purge old SMS",
  { hourUTC: 1, minuteUTC: 15 },
  internal.consent.purgeSms,
  {},
);

// Billing (docs/ARCHITECTURE.md §6.7): confirm payments whose callback never came.
crons.interval(
  "confirm M-Pesa payments",
  { minutes: 5 },
  internal.billing.reconcile,
  {},
);

export default crons;
