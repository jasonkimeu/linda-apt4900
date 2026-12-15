/**
 * Breach response (docs/ARCHITECTURE.md §6.4): the notification to the ODPC,
 * pre-filled in the order of the Data Protection (General) Regulations 2021,
 * reg. 38(1), from what the school logged; the written notice to the people
 * affected (DPA s. 43(1)(b)); and the rules for recording both and closing.
 * Pure functions, shared by Convex functions, the demo and tests.
 */
import { fail, optionalText, text, textList } from "./auth";
import { breachDue } from "./deadlines";
import { DATA_SUBJECT_LABELS, type DataSubject } from "./inventory";
import { pastTime } from "./requests";

export const BREACH_KINDS = [
  "lost_device",
  "wrong_recipient",
  "unauthorised_access",
  "paper_records",
  "published_by_mistake",
  "supplier",
  "other",
] as const;
export type BreachKind = (typeof BREACH_KINDS)[number];

export const BREACH_KIND_LABELS: Record<BreachKind, string> = {
  lost_device: "Lost or stolen phone, laptop or storage",
  wrong_recipient: "Sent to the wrong person",
  unauthorised_access: "Someone got into an account or system",
  paper_records: "Paper records lost or seen by others",
  published_by_mistake: "Published or shared by mistake (for example a photo)",
  supplier: "A supplier reported a breach",
  other: "Something else",
};

/** Used when the school has not described the potential harm (reg. 38(1)). */
export const DEFAULT_HARM: Record<BreachKind, string> = {
  lost_device:
    "Whoever has the device could see or misuse the information, for example to contact families or to impersonate the school.",
  wrong_recipient:
    "The recipient could share or misuse the information, for example to contact families or for fraud.",
  unauthorised_access:
    "Accounts could be taken over and the information copied, used for fraud or published.",
  paper_records: "Someone could read, copy or misuse the records.",
  published_by_mistake:
    "Children could be identified or located, and the information copied further.",
  supplier:
    "Depends on what the supplier reports; the information could be misused for fraud or to contact families.",
  other: "The information could be misused.",
};

export type BreachFacts = {
  title: string;
  kind: BreachKind;
  description: string;
  discoveredAt: number;
  occurredAt?: number;
  dataTypes: string[];
  subjects: DataSubject[];
  affectedCount: number;
  realRiskOfHarm: boolean;
  containment: string;
  potentialHarm?: string;
  /** What the school is doing so it cannot happen again. */
  remedy?: string;
  /** Who may have the information, where known (s. 43). */
  recipient?: string;
  notifiedOdpcAt?: number;
  lateReasons?: string;
  subjectsNotifiedAt?: number;
  /** When it was logged in Linda (`_creationTime`). */
  loggedAt?: number;
};

export type SchoolContacts = {
  name: string;
  phone?: string;
  email?: string;
  dataLead?: string;
};

const when = (at?: number) =>
  at === undefined
    ? "Not known"
    : new Date(at).toLocaleString("en-KE", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: "Africa/Nairobi",
      }) + " (East Africa Time)";
const subjects = (s: DataSubject[]) =>
  s.map((x) => DATA_SUBJECT_LABELS[x].toLowerCase()).join(", ") ||
  "not recorded";

/** Advice to the people affected, in the notice and in the ODPC report. */
const WHAT_TO_DO = [
  "Be careful with unexpected calls, SMS or emails that mention the school or your child, and never share PINs or passwords.",
  "Tell us if you notice anything unusual.",
];

/** Notification after the 72 hours needs the reasons for the delay (s. 43(2)). */
export const isLate = (
  b: Pick<BreachFacts, "discoveredAt" | "notifiedOdpcAt">,
  now: number,
) => (b.notifiedOdpcAt ?? now) > breachDue(b.discoveredAt);

/** The ODPC notification, field by field in the order of reg. 38(1), to copy into the portal. */
export function odpcReport(
  b: BreachFacts,
  c: SchoolContacts,
  now: number,
): { field: string; value: string }[] {
  const contact = [c.dataLead ?? `${c.name} office`, c.phone, c.email]
    .filter(Boolean)
    .join(", ");
  const steps = [
    `${when(b.discoveredAt)}: the school found out.`,
    b.loggedAt !== undefined &&
      `${when(b.loggedAt)}: logged and assessed as ${b.realRiskOfHarm ? "a real risk of harm, so the ODPC and the people affected are to be told" : "no real risk of harm"}.`,
    b.containment && `Action taken: ${b.containment}`,
    b.subjectsNotifiedAt !== undefined &&
      `${when(b.subjectsNotifiedAt)}: the people affected were told in writing.`,
  ].filter(Boolean);
  return [
    { field: "Data controller", value: c.name },
    { field: "Contact person", value: contact },
    {
      field: "When and how the school became aware",
      value: `${when(b.discoveredAt)}. ${b.description}`,
    },
    {
      field: "Steps taken since, including the school's assessment",
      value: steps.join(" "),
    },
    {
      field: "How the breach happened",
      value: `${BREACH_KIND_LABELS[b.kind]}. ${b.occurredAt !== undefined ? `It happened on ${when(b.occurredAt)}.` : "When it happened is not known."}${b.recipient ? ` The information may be held by: ${b.recipient}.` : ""}`,
    },
    {
      field: "Number of people affected",
      value: `About ${b.affectedCount} (${subjects(b.subjects)})`,
    },
    {
      field: "Personal data involved",
      value: b.dataTypes.join(", ") || "Not recorded",
    },
    {
      field: "Potential harm",
      value: b.potentialHarm || DEFAULT_HARM[b.kind],
    },
    {
      field: "Action to reduce the harm",
      value: b.containment || "Not recorded yet",
    },
    {
      field: "Action to stop it happening again",
      value: b.remedy || "Not recorded yet",
    },
    {
      field: "Have the people affected been told?",
      value:
        b.subjectsNotifiedAt !== undefined
          ? `Yes, in writing on ${when(b.subjectsNotifiedAt)}. They were advised: ${WHAT_TO_DO.join(" ")}`
          : "Not yet.",
    },
    ...(b.subjectsNotifiedAt === undefined
      ? [
          {
            field: "Grounds for not telling them (reg. 38(2))",
            value:
              "Fill in only if they will not be told, for example because they cannot be identified or the data was encrypted.",
          },
        ]
      : []),
    {
      field: "Reported within 72 hours?",
      value: !b.realRiskOfHarm
        ? "Not required: the school assessed no real risk of harm."
        : isLate(b, now)
          ? `No. Reasons: ${b.lateReasons?.trim() || "required (s. 43(2)): add them before submitting"}`
          : b.notifiedOdpcAt !== undefined
            ? "Yes"
            : `Not yet reported: ${Math.max(1, Math.ceil((breachDue(b.discoveredAt) - now) / 3_600_000))} hours left`,
    },
  ];
}

/** The written notice to the people affected (s. 43(1)(b)), in plain language. */
export function parentNotice(b: BreachFacts, c: SchoolContacts): string {
  const contact = [c.dataLead ?? `${c.name} office`, c.phone, c.email]
    .filter(Boolean)
    .join(", ");
  return [
    `# A data protection incident at ${c.name}`,
    `We are writing to tell you about an incident involving personal information that ${c.name} holds about you or your child.`,
    `## What happened`,
    `${BREACH_KIND_LABELS[b.kind]}. ${b.description}${b.occurredAt !== undefined ? ` It happened on ${when(b.occurredAt)}.` : ""} We became aware of it on ${when(b.discoveredAt)}.${b.recipient ? ` The information may have been seen by: ${b.recipient}.` : ""}`,
    `## What information was involved`,
    b.dataTypes.length
      ? b.dataTypes.map((d) => `- ${d}`).join("\n")
      : "We are still establishing exactly which information was involved.",
    `## What this could mean for you`,
    b.potentialHarm || DEFAULT_HARM[b.kind],
    `## What we are doing`,
    b.containment ||
      "We are taking steps to contain the incident and prevent it happening again.",
    ...(b.remedy ? [b.remedy] : []),
    ...(b.notifiedOdpcAt !== undefined
      ? [
          `We have reported the incident to the Office of the Data Protection Commissioner.`,
        ]
      : b.realRiskOfHarm
        ? [
            `We are reporting it to the Office of the Data Protection Commissioner, as the law requires.`,
          ]
        : []),
    `## What you can do`,
    WHAT_TO_DO.map((x) => `- ${x}`).join("\n"),
    `## Contact`,
    `If you have questions, contact ${contact}. You can also contact the Office of the Data Protection Commissioner (www.odpc.go.ke).`,
  ].join("\n\n");
}

// -------------------------------------------------------------- Rules

type Row = Pick<
  BreachFacts,
  "discoveredAt" | "realRiskOfHarm" | "notifiedOdpcAt" | "subjectsNotifiedAt"
> & { status: "open" | "closed" };

const open = (row: Row) => {
  if (row.status === "closed") fail("conflict", "This breach is closed.");
};

/** Recording the ODPC report: once, not before finding out, with reasons if late (s. 43(2)). */
export function checkOdpcNotice(
  row: Row,
  at: number,
  lateReasons: string | undefined,
  now: number,
) {
  open(row);
  if (row.notifiedOdpcAt !== undefined)
    fail("conflict", "The ODPC report is already recorded.");
  const notifiedOdpcAt = pastTime(at, now, "The time you reported");
  if (notifiedOdpcAt < row.discoveredAt)
    fail("invalid", "You cannot have reported it before you found out.");
  const late = isLate({ discoveredAt: row.discoveredAt, notifiedOdpcAt }, 0);
  const reasons = late ? optionalText(lateReasons, 1000) : undefined;
  if (late && (!reasons || reasons.length < 10))
    fail(
      "invalid",
      "The report was after 72 hours: the Act requires the reasons for the delay (s. 43(2)). Write at least a sentence.",
    );
  return { notifiedOdpcAt, lateReasons: reasons, late };
}

/** Recording the written notice to the people affected: once, not before finding out. */
export function checkSubjectsNotified(row: Row, at: number, now: number) {
  open(row);
  if (row.subjectsNotifiedAt !== undefined)
    fail("conflict", "The notice is already recorded.");
  const subjectsNotifiedAt = pastTime(at, now, "The time you told them");
  if (subjectsNotifiedAt < row.discoveredAt)
    fail("invalid", "You cannot have told them before you found out.");
  return subjectsNotifiedAt;
}

/** False when already closed; refuses while a required ODPC report is missing. */
export function checkClosable(row: Row): boolean {
  if (row.status === "closed") return false;
  if (row.realRiskOfHarm && row.notifiedOdpcAt === undefined)
    fail(
      "conflict",
      "Record the ODPC notification first: there is a real risk of harm.",
    );
  return true;
}

// ------------------------------------------------------------ Cleaning

export type BreachInput = Omit<
  BreachFacts,
  | "notifiedOdpcAt"
  | "lateReasons"
  | "subjectsNotifiedAt"
  | "loggedAt"
  | "kind"
  | "subjects"
>;

/** At least one group of people whose data was involved, without repeats. */
export function cleanSubjects(subjects: DataSubject[]): DataSubject[] {
  if (subjects.length === 0) fail("invalid", "Choose whose data was involved.");
  return [...new Set(subjects)];
}

/** Shared by Convex functions and the demo. */
export function cleanBreach(b: BreachInput, now: number): BreachInput {
  const discoveredAt = pastTime(b.discoveredAt, now, "The time you found out");
  const occurredAt =
    b.occurredAt === undefined
      ? undefined
      : pastTime(b.occurredAt, now, "The time it happened");
  if (occurredAt !== undefined && occurredAt > discoveredAt)
    fail("invalid", "It cannot have happened after you found out.");
  if (
    !Number.isInteger(b.affectedCount) ||
    b.affectedCount < 0 ||
    b.affectedCount > 1_000_000
  )
    fail("invalid", "Enter roughly how many people are affected.");
  const optional = (v: string | undefined, max: number, label: string) =>
    v === undefined ? undefined : text(v, max, 0, true, label) || undefined;
  return {
    title: text(b.title, 120, 3, false, "The title"),
    description: text(b.description, 2000, 10, true, "What happened"),
    discoveredAt,
    occurredAt,
    dataTypes: textList(b.dataTypes, 20, 80, "Each type of data"),
    affectedCount: b.affectedCount,
    realRiskOfHarm: b.realRiskOfHarm,
    containment: text(b.containment, 2000, 0, true, "What you have done"),
    potentialHarm: optional(b.potentialHarm, 1000, "The potential harm"),
    remedy: optional(b.remedy, 2000, "How you will stop it happening again"),
    recipient: optional(b.recipient, 200, "Who may have it"),
  };
}
