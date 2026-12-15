/**
 * The Free 5-Minute School Data Protection Health Check (docs/OFFER.md §5).
 *
 * Pure data and scoring, shared by the marketing page (which scores answers in
 * the browser) and the `leads.submit` mutation (which re-scores them, so a
 * stored score always matches its answers). No React or Convex imports here.
 *
 * Every question cites the provision it is based on. Copy is a self-assessment
 * aid, not legal advice; the results page says so.
 */

export const ANSWERS = ["yes", "partly", "no", "unsure"] as const;
export type Answer = (typeof ANSWERS)[number];

export const AREAS = [
  "Registration",
  "Consent",
  "Notices and policies",
  "Security and suppliers",
  "Breaches and requests",
] as const;
export type Area = (typeof AREAS)[number];

export type Question = {
  id: string;
  area: Area;
  /** Asked in the director's language, answerable without a lawyer. */
  text: string;
  /** Short reason shown under the question. */
  why: string;
  /** The fix shown in the report when the answer is not "yes". */
  fix: string;
  /** Provision the question is based on. */
  source: string;
  /** Points available; all weights sum to 100. */
  weight: number;
};

export const QUESTIONS: readonly Question[] = [
  {
    id: "registered",
    area: "Registration",
    text: "Is your school registered with the ODPC as a data controller?",
    why: "Education is one of the sectors that must register, whatever the school's size.",
    fix: "Register with the ODPC. You need a data inventory, a description of your security measures and the right fee tier.",
    source:
      "Data Protection (Registration of Data Controllers and Data Processors) Regulations 2021, Third Schedule",
    weight: 12,
  },
  {
    id: "owner",
    area: "Registration",
    text: "Has someone at the school been named as responsible for data protection?",
    why: "When nobody owns it, consent slips, requests and breaches fall between desks.",
    fix: "Name a data lead (a deputy, bursar or administrator) and give them a simple weekly checklist.",
    source: "Data Protection Act 2019, s. 24 and s. 41",
    weight: 4,
  },
  {
    id: "inventory",
    area: "Registration",
    text: "Do you have a written list of the personal data you hold, and why you hold it?",
    why: "Registration, privacy notices and breach reports all start from this list.",
    fix: "Build a data inventory: each kind of data, its purpose, its legal basis, who can see it and how long you keep it.",
    source: "Data Protection Act 2019, s. 25 and s. 41",
    weight: 7,
  },
  {
    id: "photo_consent",
    area: "Consent",
    text: "Do you get a parent's consent before posting learners' photos online?",
    why: "A Kenyan school was fined KES 4.55 million in 2023 for posting pupils' photos without consent.",
    fix: "Stop posting identifiable learners until each parent has said yes, then keep an up-to-date “OK to photograph” list per class.",
    source: "Data Protection Act 2019, s. 33",
    weight: 12,
  },
  {
    id: "purpose_consent",
    area: "Consent",
    text: "Is consent recorded separately for each purpose, such as photos, trips and marketing?",
    why: "One signature in January does not cover every use for the whole year.",
    fix: "Ask for consent purpose by purpose, in plain words, and record each answer on its own.",
    source: "Data Protection Act 2019, s. 2 (definition of consent) and s. 32",
    weight: 7,
  },
  {
    id: "prove_consent",
    area: "Consent",
    text: "Could you show who consented, when and to what, for any learner, within minutes?",
    why: "The school must be able to prove consent. A lost slip counts as no consent.",
    fix: "Keep consent records that cannot be quietly changed, searchable by learner and purpose.",
    source: "Data Protection Act 2019, s. 32(1)",
    weight: 9,
  },
  {
    id: "withdrawal",
    area: "Consent",
    text: "Can a parent withdraw consent easily, and does it take effect everywhere at once?",
    why: "Parents may withdraw consent at any time, so withdrawing should be as simple as saying yes.",
    fix: "Give parents a simple way to withdraw (a reply or a link) and update class lists the same day.",
    source: "Data Protection Act 2019, s. 32(2)",
    weight: 5,
  },
  {
    id: "privacy_notice",
    area: "Notices and policies",
    text: "Do parents receive a privacy notice that explains what you collect and why?",
    why: "Parents must be told what is collected, why, who receives it and what their rights are.",
    fix: "Publish a plain-language privacy notice for parents and share it at admission.",
    source: "Data Protection Act 2019, s. 29",
    weight: 8,
  },
  {
    id: "policy_retention",
    area: "Notices and policies",
    text: "Do you have a written data protection policy and say how long you keep each record?",
    why: "Data may be kept only as long as it is needed for its purpose.",
    fix: "Adopt a data protection policy and a retention schedule, and delete what you no longer need.",
    source: "Data Protection Act 2019, s. 25(g) and s. 39",
    weight: 6,
  },
  {
    id: "staff_briefing",
    area: "Notices and policies",
    text: "Have all staff been briefed on handling learner data in the last 12 months?",
    why: "Most incidents start with a well-meaning staff member: a shared photo, a forwarded list.",
    fix: "Brief every staff member once a year and keep a record of who attended.",
    source: "Data Protection Act 2019, s. 41",
    weight: 5,
  },
  {
    id: "suppliers",
    area: "Security and suppliers",
    text: "Do you have a list of every app and supplier that holds learner data?",
    why: "Fees systems, SMS providers and cloud drives all process your learners' data.",
    fix: "List every supplier with what they hold, why, and which learners are affected.",
    source: "Data Protection Act 2019, s. 42(2)(a)",
    weight: 5,
  },
  {
    id: "supplier_contracts",
    area: "Security and suppliers",
    text: "Do you have written data protection terms with those suppliers?",
    why: "A supplier that processes data for you must do so under written terms.",
    fix: "Get data processing terms from each supplier, or move to suppliers who offer them.",
    source:
      "Data Protection Act 2019, s. 42(2)(b); Data Protection (General) Regulations 2021, reg. 24",
    weight: 4,
  },
  {
    id: "whatsapp",
    area: "Security and suppliers",
    text: "Do you control how staff share learner information on WhatsApp and personal phones?",
    why: "Class lists, photos and medical notes often leak through personal chats.",
    fix: "Set simple rules for messaging apps and personal devices, and brief staff on them.",
    source: "Data Protection Act 2019, s. 41",
    weight: 4,
  },
  {
    id: "breach_72h",
    area: "Breaches and requests",
    text: "If a breach happened today, could you report it to the ODPC within 72 hours?",
    why: "The clock starts when you become aware of the breach, not when you finish investigating.",
    fix: "Prepare a breach plan: who decides, what to record, and a pre-filled ODPC report.",
    source: "Data Protection Act 2019, s. 43(1)",
    weight: 8,
  },
  {
    id: "access_7d",
    area: "Breaches and requests",
    text: "Could you answer a parent's request for their child's data within 7 days?",
    why: "Parents can ask for a copy of their child's data, and the deadline is short.",
    fix: "Log every request with its legal deadline, and know where each kind of data lives.",
    source: "Data Protection (General) Regulations 2021, reg. 9(4)",
    weight: 4,
  },
];

const POINTS: Record<Answer, number> = {
  yes: 1,
  partly: 0.5,
  // "Not sure" scores like "no": an inspector asks for proof, not belief.
  no: 0,
  unsure: 0,
};

export type Answers = Record<string, Answer>;

export type Band = {
  min: number;
  label: string;
  tone: "red" | "amber" | "brand";
  summary: string;
};

/** Highest first; the first band whose `min` the score reaches applies. */
export const BANDS: readonly Band[] = [
  {
    min: 85,
    label: "Strong",
    tone: "brand",
    summary:
      "Your school has most of the basics in place. Keep the evidence current every term.",
  },
  {
    min: 60,
    label: "Partly protected",
    tone: "amber",
    summary:
      "Some foundations are in place, but there are gaps an inspector or an upset parent would find.",
  },
  {
    min: 0,
    label: "Exposed",
    tone: "red",
    summary:
      "Important protections are missing. The fixes below are where to start this week.",
  },
];

export type Result = {
  score: number;
  band: Band;
  areas: { area: Area; score: number }[];
  /** Up to three unmet questions, most valuable first. */
  topFixes: Question[];
  answered: number;
};

export function scoreHealthCheck(answers: Answers): Result {
  let total = 0;
  let answered = 0;
  const areaTotals = new Map<Area, { got: number; max: number }>();
  const unmet: { q: Question; lost: number }[] = [];

  for (const q of QUESTIONS) {
    const a = answers[q.id];
    if (a) answered += 1;
    const got = a ? POINTS[a] * q.weight : 0;
    total += got;
    const t = areaTotals.get(q.area) ?? { got: 0, max: 0 };
    t.got += got;
    t.max += q.weight;
    areaTotals.set(q.area, t);
    if (got < q.weight) unmet.push({ q, lost: q.weight - got });
  }

  const score = Math.round(total);
  const band = BANDS.find((b) => score >= b.min) ?? BANDS[BANDS.length - 1]!;
  // Stable sort: equal losses keep question order (registration first).
  unmet.sort((x, y) => y.lost - x.lost);

  return {
    score,
    band,
    areas: AREAS.map((area) => {
      const t = areaTotals.get(area)!;
      return { area, score: Math.round((t.got / t.max) * 100) };
    }),
    topFixes: unmet.slice(0, 3).map((u) => u.q),
    answered,
  };
}
