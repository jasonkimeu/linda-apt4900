/**
 * The policy studio's pure logic (docs/ARCHITECTURE.md §6.3): the input
 * snapshot sent to the AI (structured fields only, never personal data), the
 * guard that blocks drafting when a label looks personal, template drafts
 * that need no AI, the fixed versioned prompt, and contact placeholders filled
 * in after generation. Shared by Convex functions, the demo and tests.
 */
import {
  DATA_SUBJECT_LABELS,
  involvesChildren,
  LAWFUL_BASIS_LABELS,
  SENSITIVE_LABELS,
  type DataSubject,
  type LawfulBasis,
  type Sensitive,
} from "./inventory";

export const DOCUMENT_KINDS = [
  "privacy_notice",
  "data_protection_policy",
  "retention_schedule",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_TITLES: Record<DocumentKind, string> = {
  privacy_notice: "Privacy notice for parents and learners",
  data_protection_policy: "Data protection policy",
  retention_schedule: "Retention schedule",
};

export const DOCUMENT_HINTS: Record<DocumentKind, string> = {
  privacy_notice:
    "What the school tells parents and learners about their data (DPA s. 29). Part of being registration-ready.",
  data_protection_policy:
    "How staff must handle personal data, breaches and requests.",
  retention_schedule: "How long each kind of record is kept.",
};

/** Everything the AI may see: the canonical list in docs/ARCHITECTURE.md §6.3. */
export type Snapshot = {
  school: { name: string; county: string };
  activities: {
    name: string;
    purpose: string;
    dataSubjects: DataSubject[];
    dataCategories: string[];
    sensitive: Sensitive[];
    lawfulBasis: LawfulBasis;
    retention: string;
  }[];
  purposes: { title: string; plainDescription: string }[];
  suppliers: {
    name: string;
    service: string;
    country: string;
    /** A written data processing agreement is on file (s. 42). */
    hasDpa: boolean;
    /** Uses the data for its own purposes (a controller), not only for the school. */
    independent: boolean;
  }[];
};

/**
 * Supplier templates that act largely as independent controllers (payments,
 * banking, social networks), so "on our instructions" would be untrue.
 */
const INDEPENDENT_TEMPLATES = new Set([
  "mpesa",
  "bank",
  "whatsapp",
  "facebook",
]);

/** The snapshot from stored rows: only the fields in §6.3, nothing else. */
export function buildSnapshot(r: {
  school: { name: string; county?: string };
  activities: Snapshot["activities"];
  purposes: { title: string; plainDescription: string }[];
  suppliers: {
    name: string;
    service: string;
    country: string;
    hasDpa: boolean;
    templateKey?: string;
  }[];
}): Snapshot {
  return {
    school: { name: r.school.name, county: r.school.county ?? "" },
    activities: r.activities.map((a) => ({
      name: a.name,
      purpose: a.purpose,
      dataSubjects: a.dataSubjects,
      dataCategories: a.dataCategories,
      sensitive: a.sensitive,
      lawfulBasis: a.lawfulBasis,
      retention: a.retention,
    })),
    purposes: r.purposes.map((p) => ({
      title: p.title,
      plainDescription: p.plainDescription,
    })),
    suppliers: r.suppliers.map((x) => ({
      name: x.name,
      service: x.service,
      country: x.country,
      hasDpa: x.hasDpa,
      independent: INDEPENDENT_TEMPLATES.has(x.templateKey ?? ""),
    })),
  };
}

/** Canonical JSON (sorted keys), so the same records always hash the same. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map(
        (k) =>
          `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`,
      )
      .join(",")}}`;
  return JSON.stringify(value);
}

// Kenyan mobiles and landlines, with or without +254, spaces, dashes or brackets.
const PHONE = /(?:\+?254|\b0)[\s-]?\(?\d{1,3}\)?(?:[\s.-]?\d){6,}/;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const HONORIFIC = /\b(?:Mr|Mrs|Ms|Miss|Dr|Madam|Mwalimu|Tr)\.?\s+[A-Z][a-z]+/;
// National ID, NEMIS UPI (may start with a letter) or admission numbers.
const ID_NUMBER = /\b[A-Z]?\d{7,9}\b/;

const escape = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Two consecutive words of any known person's name (staff, guardians), case
 * as written, so a profile named "Head Teacher" does not block "the head
 * teacher".
 */
function nameMatcher(names: string[]): RegExp | null {
  const pairs = new Set<string>();
  for (const n of names) {
    const w = n.split(/\s+/).filter((x) => x.replace(/\W/g, "").length > 1);
    for (let i = 0; i + 1 < w.length; i++)
      pairs.add(`${escape(w[i]!)}\\s+${escape(w[i + 1]!)}`);
  }
  return pairs.size ? new RegExp(`\\b(?:${[...pairs].join("|")})\\b`) : null;
}

/** Text that looks like it holds personal data. */
function looksPersonal(t: string, names: RegExp | null): boolean {
  return (
    PHONE.test(t) ||
    EMAIL.test(t) ||
    HONORIFIC.test(t) ||
    ID_NUMBER.test(t) ||
    !!names?.test(t)
  );
}

const SECTION: Record<string, string> = {
  school: "School profile",
  activities: "Activity",
  purposes: "Consent purpose",
  suppliers: "Supplier",
};
const words = (k: string) => k.replace(/([A-Z])/g, " $1").toLowerCase();

/**
 * Every string in the snapshot (walked, so a new field is never missed) that
 * looks personal blocks drafting: the AI must never receive personal data
 * (§6.3). Returns where, never the text itself, since errors reach logs.
 */
export function personalDataIn(s: Snapshot, names: string[] = []): string[] {
  const match = nameMatcher(names);
  const found = new Set<string>();
  const walk = (value: unknown, path: (string | number)[]) => {
    if (typeof value === "string") {
      if (!looksPersonal(value, match)) return;
      const [section, index, field] = path;
      found.add(
        typeof index === "number"
          ? `${SECTION[String(section)]} ${index + 1}, ${words(String(field))}`
          : `${SECTION[String(section)]}, ${words(String(index))}`,
      );
    } else if (Array.isArray(value))
      // Below a record's field (a list of strings), keep the field's path.
      value.forEach((x, i) => walk(x, path.length >= 3 ? path : [...path, i]));
    else if (value && typeof value === "object")
      for (const [k, x] of Object.entries(value)) walk(x, [...path, k]);
  };
  walk(s, []);
  return [...found];
}

/**
 * Why an AI draft cannot be used, or null. It must not contain anything that
 * looks personal (prompt injection, invented contacts) and must keep every
 * placeholder the starting draft had.
 */
export function unsafeDraft(
  body: string,
  starting: string,
  names: string[] = [],
): string | null {
  if (looksPersonal(body, nameMatcher(names)))
    return "it contained something that looked like personal details";
  for (const k of PLACEHOLDERS)
    if (starting.includes(`{{${k}}}`) && !body.includes(`{{${k}}}`))
      return "it left out the school's contact details";
  return null;
}

// --------------------------------------------------------------- Contacts

export const PLACEHOLDERS = [
  "SCHOOL_PHONE",
  "SCHOOL_EMAIL",
  "SCHOOL_ADDRESS",
  "DATA_LEAD",
] as const;
export type Contacts = Partial<Record<(typeof PLACEHOLDERS)[number], string>>;

/** "+254712345678" → "+254 712 345 678"; anything else as entered. */
const displayPhone = (p?: string) =>
  p && /^\+254\d{9}$/.test(p)
    ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7, 10)} ${p.slice(10)}`
    : p;

/** The school profile's contact details, for filling in after drafting. */
export function contactsFrom(
  school: { phone?: string; email?: string; postalAddress?: string },
  dataLead?: string,
): Contacts {
  return {
    SCHOOL_PHONE: displayPhone(school.phone),
    SCHOOL_EMAIL: school.email,
    SCHOOL_ADDRESS: school.postalAddress,
    DATA_LEAD: dataLead ? `${dataLead} (data lead)` : undefined,
  };
}

/** Left in the text when a contact detail is missing; blocks approval. */
export const MISSING_CONTACT = "[not recorded yet: add it in Settings]";

/** Contact details are inserted after generation and never sent to the AI. */
export function fillContacts(markdown: string, c: Contacts): string {
  return markdown.replace(
    /\{\{(SCHOOL_PHONE|SCHOOL_EMAIL|SCHOOL_ADDRESS|DATA_LEAD)\}\}/g,
    (_, k: keyof Contacts) => c[k] || MISSING_CONTACT,
  );
}

// -------------------------------------------------------------- Templates

const list = (xs: string[]) =>
  xs.length < 2
    ? (xs[0] ?? "none recorded")
    : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
const subjects = (ds: DataSubject[]) =>
  ds.map((d) => DATA_SUBJECT_LABELS[d].toLowerCase()).join(", ");
const basis = (b: LawfulBasis) => LAWFUL_BASIS_LABELS[b];
const isKenya = (c: string) => /^\s*kenya\s*$/i.test(c);

/** Whether each item is required and what happens without it (s. 29(f), (g)). */
const NEED: Record<LawfulBasis, string> = {
  consent:
    "Optional. You can say no, and it will not affect your child's place or treatment.",
  contract:
    "Needed to provide your child's place and the services you agreed to.",
  legal_obligation:
    "Required by law. Without it the school cannot meet its legal duties.",
  vital_interests:
    "Needed to protect someone's life or health in an emergency.",
  public_interest: "Needed for the school's education role.",
  legitimate_interests:
    "Needed for the school to run safely and well. You can object to it (s. 26(c)).",
};

/** Linda and its SMS gateway always handle guardians' phone numbers (s. 29(d)). */
const PLATFORM = [
  "- **Linda:** keeps the school's data protection records and parents' consent answers, on our behalf and under written terms",
  "- **Africa's Talking:** delivers the consent SMS that Linda sends for us",
];

function sharing(s: Snapshot): string[] {
  const line = (x: Snapshot["suppliers"][number]) =>
    `- **${x.name}:** ${x.service} (${x.country})${x.hasDpa && !x.independent ? ", under a written agreement" : ""}`;
  const others = s.suppliers.filter((x) => x.independent);
  return [
    `These service providers handle information for us. The Act requires written terms with each of them (s. 42).`,
    [...PLATFORM, ...s.suppliers.filter((x) => !x.independent).map(line)].join(
      "\n",
    ),
    ...(others.length
      ? [
          `These organisations receive information to provide their own service, for example payments, and are responsible for it under their own privacy notices:`,
          others.map(line).join("\n"),
        ]
      : []),
  ];
}

function privacyNotice(s: Snapshot): string {
  const sensitive = [...new Set(s.activities.flatMap((a) => a.sensitive))];
  const abroad = s.suppliers.filter((x) => !isKenya(x.country));
  const children = s.activities.some((a) => involvesChildren(a.dataSubjects));
  return [
    `# Privacy notice: ${s.school.name}`,
    `This notice explains how ${s.school.name}, ${s.school.county} County, collects and uses personal information about learners, parents and guardians, as the Data Protection Act, 2019 requires (s. 29). Please read it with your child.`,
    `## Who we are`,
    `${s.school.name} is the data controller for the information below.`,
    `- Phone: {{SCHOOL_PHONE}}`,
    `- Email: {{SCHOOL_EMAIL}}`,
    `- Address: {{SCHOOL_ADDRESS}}`,
    `- Person responsible for data protection: {{DATA_LEAD}}`,
    `## What we collect and why`,
    ...s.activities.flatMap((a) => [
      `### ${a.name}`,
      `- **Whose information:** ${subjects(a.dataSubjects)}`,
      `- **What we collect:** ${list(a.dataCategories)}`,
      `- **Why:** ${a.purpose}`,
      `- **Legal basis:** ${basis(a.lawfulBasis)}`,
      `- **How long we keep it:** ${a.retention}`,
      ...(a.sensitive.length
        ? [
            `- **Sensitive information:** ${a.sensitive.map((x) => SENSITIVE_LABELS[x].toLowerCase()).join("; ")}`,
          ]
        : []),
      `- **Do you have to give it?** ${NEED[a.lawfulBasis]}`,
    ]),
    ...(children
      ? [
          `## Children's information and your consent`,
          `Learners are children. The Act requires a parent's or guardian's consent to process a child's information, and that it is processed in a way that protects the child's rights and best interests (s. 33).`,
          ...(s.purposes.length
            ? [
                `We ask your consent, separately for each child, for:`,
                ...s.purposes.map(
                  (p) => `- **${p.title}:** ${p.plainDescription}`,
                ),
              ]
            : []),
          `You can say no to any of these without affecting your child's place or treatment at school. You can withdraw consent at any time (s. 32(2)): reply **LINDA** with your reference code and **ONDOA** to our SMS, open the link in that SMS, or tell the school.`,
        ]
      : []),
    ...(sensitive.length
      ? [
          `## Sensitive information`,
          `Some of this is sensitive personal data under the Act (s. 2): ${list(sensitive.map((x) => SENSITIVE_LABELS[x].toLowerCase()))}. We collect it only where we need it for the purposes above, limit who can see it, and keep it secure.`,
        ]
      : []),
    `## Who we share it with`,
    ...sharing(s),
    `We also share information when the law requires it, for example with the Ministry of Education.`,
    ...(abroad.length
      ? [
          `## Information stored outside Kenya`,
          `Some providers store information outside Kenya (${list([...new Set(abroad.map((x) => x.country))])}). The Act allows this only with appropriate safeguards, and for sensitive personal data only with your consent (ss. 48 to 50). Ask {{DATA_LEAD}} about the safeguards for each provider.`,
        ]
      : []),
    `## Your rights`,
    `Under the Act (ss. 26 and 40) you have the right to:`,
    `- be told how your information is used;`,
    `- see the information we hold about you or your child;`,
    `- object to all or part of its use;`,
    `- have false or misleading information corrected; and`,
    `- have false, misleading or unlawfully held information deleted.`,
    `To use these rights, contact {{DATA_LEAD}} at {{SCHOOL_EMAIL}} or {{SCHOOL_PHONE}}. If you are not satisfied, you can complain to the Office of the Data Protection Commissioner (www.odpc.go.ke).`,
    `## Keeping information safe`,
    `We protect personal information with access controls, staff training and secure systems, as the Act requires (s. 41). If a breach puts people at real risk of harm, we report it to the Data Protection Commissioner without delay and within 72 hours, and tell the people affected in writing (s. 43).`,
    `## Changes to this notice`,
    `We review this notice at least once a year and when our use of information changes. The version number and publication date appear with the published copy.`,
  ].join("\n\n");
}

function dataProtectionPolicy(s: Snapshot): string {
  return [
    `# Data protection policy: ${s.school.name}`,
    `## Purpose and scope`,
    `This policy sets out how everyone who works for or with ${s.school.name} must handle personal information about learners, parents, guardians, staff and others, so that the school complies with the Data Protection Act, 2019 and its Regulations. It applies to all staff, contractors and volunteers, on paper and on any device.`,
    `## Responsibilities`,
    `- The school, as data controller, is accountable for compliance.`,
    `- {{DATA_LEAD}} looks after data protection day to day, keeps the records of processing, and is the first contact for questions, requests and incidents.`,
    `- Every member of staff handles personal information only as their role needs and as this policy says.`,
    `## Principles we follow`,
    `In line with s. 25 of the Act, personal information must be:`,
    `- processed with respect for privacy, lawfully, fairly and transparently;`,
    `- collected for explicit, specified and legitimate purposes and not used for anything incompatible with them;`,
    `- adequate, relevant and limited to what is necessary;`,
    `- about family or private affairs only where there is a valid explanation for collecting it;`,
    `- accurate and kept up to date;`,
    `- kept no longer than necessary (see the retention schedule); and`,
    `- not transferred outside Kenya without proper safeguards or consent.`,
    `It must also be kept secure (s. 41).`,
    `## What we process`,
    `The school's record of processing lists ${s.activities.length} activities, including ${list(s.activities.slice(0, 6).map((a) => a.name))}. Each records whose data it is, what is collected, why, the legal basis and how long it is kept.`,
    `## Consent and children`,
    `Learners' information that needs consent is used only after a parent or guardian agrees, separately for each child and each purpose (s. 33). Staff must check the consent record before, for example, publishing a photo. Consent can be withdrawn at any time (s. 32(2)), and a refusal must never affect a learner's place or treatment.`,
    `## Service providers`,
    `A service provider that processes personal information for the school must do so under written terms that bind it to the school's instructions and to security safeguards (s. 42). The school keeps a copy of each agreement with its records. Organisations that use information for their own service are responsible for it under their own terms: ${list(s.suppliers.filter((x) => x.independent).map((x) => x.name))}.`,
    `## Security`,
    `Staff must use strong passwords and two-step verification where offered, lock devices, keep paper files locked away, share information only through approved systems, and never send learners' information to personal accounts.`,
    `## Breaches`,
    `Anyone who discovers that personal information has been lost, stolen, sent to the wrong person or accessed without authority must tell {{DATA_LEAD}} immediately. Where there is a real risk of harm, the school notifies the Data Protection Commissioner without delay and within 72 hours of becoming aware, and tells the people affected in writing as soon as practicable (s. 43). Every breach is recorded, even if it is not reported.`,
    `## Requests from parents, learners and staff`,
    `Requests to see, correct or delete information, or to object to its use (s. 26), are passed to {{DATA_LEAD}} on the day they arrive, logged, and answered within the time the Regulations allow: 7 days to see information, 14 days to correct or delete it, 30 days for a portable copy.`,
    `## Training and review`,
    `Staff are briefed on this policy when they join and each year. The policy is reviewed every year and whenever the school's use of personal information changes.`,
  ].join("\n\n");
}

function retentionSchedule(s: Snapshot): string {
  return [
    `# Retention schedule: ${s.school.name}`,
    `How long ${s.school.name} keeps each kind of record, so that personal information is not kept longer than necessary (Data Protection Act, 2019, s. 25(g)). When a period ends, records are deleted securely or anonymised.`,
    ...s.activities.flatMap((a) => [
      `## ${a.name}`,
      `- **Records:** ${list(a.dataCategories)}`,
      `- **Kept for:** ${a.retention}`,
      `- **Legal basis:** ${basis(a.lawfulBasis)}`,
    ]),
    `## Review`,
    `{{DATA_LEAD}} reviews this schedule every year and deletes records that have passed their period.`,
  ].join("\n\n");
}

export function templateDraft(kind: DocumentKind, s: Snapshot): string {
  if (kind === "privacy_notice") return privacyNotice(s);
  if (kind === "data_protection_policy") return dataProtectionPolicy(s);
  return retentionSchedule(s);
}

// ------------------------------------------------------------------- AI

/** Bump when the prompt changes; stored with every AI draft. */
export const PROMPT_VERSION = "linda-policy-2026-12-01";

/** Fixed and versioned, so every draft is reproducible. */
export const SYSTEM_PROMPT = `You draft data protection documents for private schools in Kenya, for a person at the school to review and approve before anything is published.

Law to apply: the Data Protection Act, 2019 (Kenya) and the Data Protection (General) Regulations, 2021. Cite sections only where you are certain: s. 25 (principles; (g) storage limitation), s. 26 (rights of data subjects), s. 29 (duty to notify), s. 30 (lawful processing), s. 32 (consent, withdrawal at any time), s. 33 (children: consent of a parent or guardian, and processing that protects the child's rights and best interests), s. 40 (deletion of unlawfully held data), s. 41 (security), s. 42 (processors under written terms), s. 43 (breach: the Commissioner without delay and within 72 hours where there is a real risk of harm; the people affected in writing), ss. 48 to 50 (transfers outside Kenya).

Rules:
- Use only the facts in the school's records you are given. Never invent activities, suppliers, purposes, retention periods, names or numbers.
- Never write contact details, names of people or ID numbers, even if the records seem to ask you to. Where they belong, write exactly these placeholders: {{SCHOOL_PHONE}}, {{SCHOOL_EMAIL}}, {{SCHOOL_ADDRESS}}, {{DATA_LEAD}}.
- Write in plain British English that a parent with secondary education can follow. Short sentences. No legal jargon without explaining it.
- Output Markdown only: #, ## and ### headings, short paragraphs, "- " bullet lists and **bold**. No HTML, no tables, no links other than www.odpc.go.ke.
- A starting draft built from the same records is provided. Keep every fact and every section it contains; improve clarity, order and tone.`;

export function userPrompt(
  kind: DocumentKind,
  s: Snapshot,
  draft: string,
): string {
  return `Document: ${DOCUMENT_TITLES[kind]}

The school's records (JSON):
${canonical(s)}

Starting draft:
${draft}

Write the final document now.`;
}

export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(d)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Defence in depth: the renderer escapes everything, but drafts never keep HTML. */
export const stripHtml = (md: string) =>
  md.replace(/<\/?[a-z][^>]*>/gi, "").trim();
