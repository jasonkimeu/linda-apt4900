import type { Plan } from "../../convex/lib/leads";

/**
 * Published prices (docs/OFFER.md §3). Annual is quoted first and is the
 * default; termly is the downsell. Concierge is the anchor and is shown first.
 */
export type PlanInfo = {
  id: Plan;
  name: string;
  forWhom: string;
  annual: number;
  /** Per term, when a termly option exists. */
  termly?: number;
  note: string;
  /** The note only holds for the annual price (hidden when paying per term). */
  noteIsAnnual?: true;
  features: string[];
  cta: string;
  highlight?: boolean;
};

export const PLANS: readonly PlanInfo[] = [
  {
    id: "concierge",
    name: "Concierge for School Groups",
    forWhom: "Groups of up to 5 campuses",
    annual: 990_000,
    note: "Capped at 5 groups a year",
    features: [
      "Everything in Complete, for every campus",
      "On-site setup at each campus",
      "Consent campaigns run for you",
      "On-site staff training",
      "Termly review with your board",
      "Priority line to the founder",
    ],
    cta: "Apply for Concierge",
  },
  {
    id: "complete",
    name: "Complete",
    forWhom: "Up to 1,000 learners",
    annual: 94_900,
    termly: 34_900,
    note: "Under KES 100 per learner a year at 1,000 learners",
    noteIsAnnual: true,
    features: [
      "Ready-in-14 Registration Pack",
      "Every-Parent SMS Consent, 8 SMS per learner each term",
      "Policy Studio and Photo-Safe Class Lists",
      "72-Hour Breach Kit and Parent Request Tracker",
      "Inspection-Ready Evidence Pack",
      "Board report and Parent Trust Page",
    ],
    cta: "Reserve a founding place",
    highlight: true,
  },
  {
    id: "essentials",
    name: "Essentials",
    forWhom: "Up to 300 learners",
    annual: 39_900,
    termly: 14_900,
    note: "The full product for smaller schools",
    features: [
      "Everything in Complete",
      "6 SMS per learner each term",
      "Sized and priced for schools up to 300 learners",
    ],
    cta: "Reserve a founding place",
  },
];

export const DONE_FOR_YOU = 49_000;
export const ONBOARDING_FEE = 9_900;
export const FOUNDING_PLACES = 20;

/** The Grand Slam stack (docs/OFFER.md §2.2). Values are estimates, footnoted on the page. */
export const STACK: readonly {
  name: string;
  what: string;
  value: number;
  bonus?: boolean;
}[] = [
  {
    name: "Ready-in-14 Registration Pack",
    what: "Guided setup, the ODPC form mapped field by field, fee-tier check",
    value: 30_000,
  },
  {
    name: "Every-Parent SMS Consent System",
    what: "Consent per child and purpose, by link or YES/NO reply, with reminders",
    value: 60_000,
  },
  {
    name: "Photo-Safe Class Lists",
    what: "Who may be photographed, per class, updated the moment a parent answers",
    value: 15_000,
  },
  {
    name: "Termly Re-Consent Autopilot",
    what: "New learners get consent requests automatically each term",
    value: 20_000,
  },
  {
    name: "Policy Studio",
    what: "Privacy notice, policy and retention schedule, drafted with AI and approved by you",
    value: 45_000,
  },
  {
    name: "72-Hour Breach Kit",
    what: "Breach log, live countdown, pre-filled ODPC report and parent notice",
    value: 30_000,
  },
  {
    name: "Parent Request Tracker",
    what: "Access, correction and deletion requests with their legal deadlines",
    value: 15_000,
  },
  {
    name: "Supplier Register",
    what: "Every app and supplier, what they hold and which learners are affected",
    value: 20_000,
  },
  {
    name: "Inspection-Ready Evidence Pack",
    what: "One-click export with a tamper-evident audit trail",
    value: 30_000,
  },
  {
    name: "Board Compliance Report",
    what: "A one-page termly status for owners and the board",
    value: 15_000,
  },
  {
    name: "Parent Trust Page",
    what: "A public page showing parents how you protect their children's data",
    value: 20_000,
  },
  {
    name: "Staff Data Protection Briefing",
    what: "Recorded briefing and quiz for every staff member",
    value: 10_000,
    bonus: true,
  },
  {
    name: "Parent Communication Templates",
    what: "Letters and WhatsApp messages that explain consent",
    value: 5_000,
    bonus: true,
  },
  {
    name: "Registration Renewal Tracker",
    what: "Reminders 60 and 30 days before your certificate expires",
    value: 5_000,
    bonus: true,
  },
];

export const STACK_TOTAL = STACK.reduce((s, x) => s + x.value, 0);
