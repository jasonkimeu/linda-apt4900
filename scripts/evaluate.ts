/**
 * Reproducible evaluation for the APT 4900 Chapter Five results
 * (`bun scripts/evaluate.ts`). Exercises Linda's real logic, not a model of
 * it: the SMS reply parser on a labelled corpus of synthetic replies, SMS
 * length, the consent page's weight and the class-list parser's speed.
 * Synthetic data only. Prints JSON.
 */
import { gzipSync } from "node:zlib";
import { renderConsentPage } from "../convex/lib/consentPage";
import { PURPOSE_TEMPLATES } from "../convex/lib/purposes";
import { parseRoster } from "../convex/lib/roster";
import {
  parseReply,
  reminderMessage,
  requestMessage,
  segments,
  type ParsedReply,
} from "../convex/lib/sms";

// --------------------------------------------------- 1. Reply parser corpus

type Expect =
  | { decisions: Record<number, "granted" | "refused"> }
  | { withdraw: true }
  | { reject: true };
type Case = { text: string; items: number; expect: Expect; group: string };

const REF = "K0T1RD"; // contains 0 and 1, which parents often type as O and I
const variantsOfRef = [REF, REF.toLowerCase(), "KOTIRD", "kotird", "K0TLRD"];
const keyword = ["LINDA ", "linda ", "Linda ", ""];
const YES = ["YES", "yes", "Y", "y", "NDIO", "ndio", "NDIYO", "Yes"];
const NO = ["NO", "no", "N", "n", "HAPANA", "hapana", "LA", "No"];

const cases: Case[] = [];
const add = (group: string, text: string, items: number, expect: Expect) =>
  cases.push({ group, text, items, expect });

// Two-purpose answers in every spelling, spacing and order people use.
for (const k of keyword)
  for (const r of variantsOfRef)
    for (const [y, n] of [
      [YES[0], NO[0]],
      [YES[4], NO[5]],
      [YES[2], NO[3]],
    ] as const) {
      add("2 purposes, numbered", `${k}${r} 1 ${y} 2 ${n}`, 2, {
        decisions: { 1: "granted", 2: "refused" },
      });
      add("2 purposes, reversed order", `${k}${r} 2 ${n} 1 ${y}`, 2, {
        decisions: { 1: "granted", 2: "refused" },
      });
    }
for (const t of [
  `${REF}1YES2NO`,
  `LINDA ${REF} 1YES 2NO`,
  `LINDA ${REF}, 1 YES, 2 NO.`,
  `  LINDA   ${REF}   1  yes   2  no  `,
  `LINDA ${REF} 1-YES 2-NO`,
])
  add("2 purposes, untidy", t, 2, {
    decisions: { 1: "granted", 2: "refused" },
  });
for (const y of YES)
  add("all yes", `LINDA ${REF} ALL ${y}`, 2, {
    decisions: { 1: "granted", 2: "granted" },
  });
for (const n of NO)
  add("all no", `LINDA ${REF} ALL ${n}`, 3, {
    decisions: { 1: "refused", 2: "refused", 3: "refused" },
  });
for (const y of YES)
  add("1 purpose, bare answer", `LINDA ${REF} ${y}`, 1, {
    decisions: { 1: "granted" },
  });
for (const n of NO)
  add("1 purpose, bare answer", `${REF} ${n}`, 1, {
    decisions: { 1: "refused" },
  });
add("partial answer", `LINDA ${REF} 2 YES`, 3, { decisions: { 2: "granted" } });
for (const w of ["ONDOA", "ondoa", "WITHDRAW", "withdraw", "TOA", "Ondoa"])
  for (const k of keyword)
    add("withdraw", `${k}${REF} ${w}`, 2, { withdraw: true });

// Replies that must be rejected rather than misread.
for (const t of [
  "Hello",
  "STOP",
  "LINDA",
  `LINDA ${REF}`,
  `LINDA ${REF} YES`, // bare answer is ambiguous with two purposes
  `LINDA ${REF} 3 YES`, // no item 3
  `LINDA ${REF} 0 YES`,
  `LINDA ${REF} 1 YES 1 NO`, // contradicts itself
  `LINDA ${REF} 1 MAYBE`,
  `LINDA ${REF} 1`,
  `LINDA ${REF} ALL`,
  `LINDA ${REF} ALL MAYBE`,
  "LINDA K0T1R 1 YES", // five-character code
  "LINDA K0T1RU 1 YES", // U is not in the alphabet
  "Thank you teacher",
  "Who is this?",
  "1 YES 2 NO", // no code
  "YES",
  "",
  "LINDA 123 YES",
  // Two intentions in one reply: asked again, never guessed.
  `LINDA ${REF} ALL YES 1 NO`,
  `LINDA ${REF} ALL NO 2 YES`,
  `LINDA ${REF} ONDOA 1 YES`,
  `LINDA ${REF} 1 YES ALL NO`,
])
  add("must reject", t, 2, { reject: true });

function verdict(
  c: Case,
  p: ParsedReply,
): "correct" | "misread" | "wrongly rejected" {
  const e = c.expect;
  if ("reject" in e) return p.ok ? "misread" : "correct";
  if (!p.ok) return "wrongly rejected";
  if (p.ref !== REF) return "misread";
  if ("withdraw" in e) return p.kind === "withdraw" ? "correct" : "misread";
  if (p.kind === "withdraw") return "misread";
  const got: Record<number, string> =
    p.kind === "all"
      ? Object.fromEntries(
          Array.from({ length: c.items }, (_, i) => [i + 1, p.answer]),
        )
      : Object.fromEntries(p.answers.map((a) => [a.item, a.answer]));
  const want = e.decisions;
  const same =
    Object.keys(want).length === Object.keys(got).length &&
    Object.entries(want).every(([k, v]) => got[Number(k)] === v);
  return same && p.ref === REF ? "correct" : "misread";
}

const results = cases.map((c) => ({
  ...c,
  result: verdict(c, parseReply(c.text, c.items)),
}));
const byGroup: Record<
  string,
  { n: number; correct: number; misread: number; wronglyRejected: number }
> = {};
for (const r of results) {
  const g = (byGroup[r.group] ??= {
    n: 0,
    correct: 0,
    misread: 0,
    wronglyRejected: 0,
  });
  g.n++;
  if (r.result === "correct") g.correct++;
  else if (r.result === "misread") g.misread++;
  else g.wronglyRejected++;
}
const t0 = performance.now();
for (let i = 0; i < 10_000; i++) parseReply(`LINDA ${REF} 1 YES 2 NO`, 2);
const parseMicros = ((performance.now() - t0) / 10_000) * 1000;

// ------------------------------------------------------- 2. SMS length

const titles = [...PURPOSE_TEMPLATES]
  .map((t) => t.title)
  .sort((a, b) => b.length - a.length);
const schools: Record<string, string> = {
  short: "Bidii School",
  typical: "Mwangaza Academy Nairobi",
  long: "St. Mary's Junior Academy, Kitengela Campus",
  // The longest name the server accepts (120 characters); SMS shortens it to 40.
  maximum:
    "St. Mary's Junior and Senior Academy for Girls and Boys, Kitengela, Athi River and Isinya Campuses, Kajiado County Kenya".slice(
      0,
      120,
    ),
};
const link = "https://linda.jasonkimeu.workers.dev/c/AbCdEfGhIjKlMnOpQrStUv";
const sms: {
  school: string;
  purposes: number;
  request: number;
  requestSegments: number;
  reminder: number;
  reminderSegments: number;
}[] = [];
for (const [label, school] of Object.entries(schools))
  for (const n of [1, 2, 3]) {
    // Worst case: the longest template titles, or 28-character custom titles (TITLE_MAX) for "maximum".
    const purposes =
      label === "maximum"
        ? Array.from({ length: n }, () => "X".repeat(28))
        : titles.slice(0, n);
    const child =
      label === "maximum"
        ? "Christabel-Wanjiru-Nyambura Achieng N."
        : "Wanjiku M.";
    const req = requestMessage({
      school,
      child,
      ref: REF,
      purposes,
      link,
    });
    const rem = reminderMessage({
      school,
      child,
      ref: REF,
      purposes,
    });
    sms.push({
      school: label,
      purposes: n,
      request: req.length,
      requestSegments: segments(req),
      reminder: rem.length,
      reminderSegments: segments(rem),
    });
  }

// --------------------------------------------------- 3. Consent page weight

const page = renderConsentPage({
  school: schools.typical!,
  child: "Wanjiku M.",
  expired: false,
  purposes: PURPOSE_TEMPLATES.slice(0, 3).map((t, i) => ({
    id: `p${i}`,
    title: t.title,
    description: t.plainDescription,
    current: "pending",
  })),
});
const pageBytes = new TextEncoder().encode(page).length;

// ------------------------------------------------ 4. Class-list parser speed

const header =
  "First name,Surname,Class,Admission number,Parent name,Parent phone,Relationship,Guardian 2 name,Guardian 2 phone";
const rows = Array.from(
  { length: 1000 },
  (_, i) =>
    `Learner${i},Test,Grade ${(i % 8) + 1},ADM-${i},Parent ${i},07${String(10_000_000 + i).slice(-8)},Mother,Second ${i},011${String(1_000_000 + i).slice(-7)}`,
);
const csv = [header, ...rows].join("\n");
const runs: number[] = [];
let parsed = 0;
for (let i = 0; i < 20; i++) {
  const s = performance.now();
  parsed = parseRoster(csv).rows.length;
  runs.push(performance.now() - s);
}
runs.sort((a, b) => a - b);

console.log(
  JSON.stringify(
    {
      parser: {
        cases: results.length,
        correct: results.filter((r) => r.result === "correct").length,
        misread: results.filter((r) => r.result === "misread").length,
        wronglyRejected: results.filter((r) => r.result === "wrongly rejected")
          .length,
        byGroup,
        failures: results
          .filter((r) => r.result !== "correct")
          .map((r) => ({ text: r.text, items: r.items, result: r.result })),
        microsecondsPerReply: Number(parseMicros.toFixed(2)),
      },
      sms,
      consentPage: {
        bytes: pageBytes,
        gzipBytes: gzipSync(page).length,
        scripts: (page.match(/<script/gi) ?? []).length,
      },
      roster: {
        rows: parsed,
        csvBytes: csv.length,
        medianMs: Number(runs[10]!.toFixed(1)),
        minMs: Number(runs[0]!.toFixed(1)),
      },
    },
    null,
    2,
  ),
);
