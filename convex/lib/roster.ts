/**
 * Class-list import (docs/ARCHITECTURE.md §5: learners, guardians,
 * guardianships). Schools export a spreadsheet as CSV; this parses it into
 * rows the consent hub can use, with a plain-language error for each line it
 * cannot use. Data minimisation: only the learner's first name and last
 * initial are kept, never birth certificate numbers or health data.
 */
import { normaliseKenyanPhone } from "./leads";

export type RosterGuardian = {
  name: string;
  phone: string;
  relationship: string;
};
export type RosterRow = {
  line: number;
  firstName: string;
  lastInitial: string;
  className: string;
  admissionRef?: string;
  guardians: RosterGuardian[];
};
export type RosterError = { line: number; message: string };

/** RFC 4180-style CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // byte-order mark
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

/** Header names schools commonly use, mapped to our columns. */
const HEADERS: Record<string, string[]> = {
  firstName: [
    "first name",
    "firstname",
    "learner first name",
    "given name",
    "name",
  ],
  lastName: [
    "last name",
    "lastname",
    "surname",
    "learner last name",
    "family name",
  ],
  className: ["class", "grade", "form", "stream", "class name"],
  admissionRef: [
    "admission number",
    "admission no",
    "adm no",
    "adm",
    "admission",
  ],
  guardian1Name: [
    "guardian name",
    "parent name",
    "guardian 1 name",
    "parent 1 name",
    "father/mother",
  ],
  guardian1Phone: [
    "guardian phone",
    "parent phone",
    "guardian 1 phone",
    "parent 1 phone",
    "phone",
    "mobile",
  ],
  guardian1Relationship: [
    "relationship",
    "guardian relationship",
    "guardian 1 relationship",
    "parent 1 relationship",
  ],
  guardian2Name: ["guardian 2 name", "parent 2 name", "second guardian name"],
  guardian2Phone: [
    "guardian 2 phone",
    "parent 2 phone",
    "second guardian phone",
  ],
  guardian2Relationship: ["guardian 2 relationship", "parent 2 relationship"],
};

/** Per import, to stay well inside one transaction; larger lists go in parts. */
export const MAX_ROSTER_ROWS = 1000;

const norm = (h: string) =>
  h.toLowerCase().replace(/[_.]/g, " ").replace(/\s+/g, " ").trim();

export function parseRoster(text: string): {
  rows: RosterRow[];
  errors: RosterError[];
  missing: string[];
} {
  const table = parseCsv(text);
  const header = (table[0] ?? []).map(norm);
  const col: Record<string, number> = {};
  for (const [key, names] of Object.entries(HEADERS)) {
    const idx = header.findIndex((h) => names.includes(h));
    if (idx >= 0) col[key] = idx;
  }
  const missing = ["firstName", "className", "guardian1Phone"].filter(
    (k) => col[k] === undefined,
  );
  if (missing.length > 0) return { rows: [], errors: [], missing };

  const rows: RosterRow[] = [];
  const errors: RosterError[] = [];
  const cell = (r: string[], key: string) =>
    col[key] === undefined
      ? ""
      : (r[col[key]!] ?? "").replace(/\s+/g, " ").trim();

  table.slice(1, MAX_ROSTER_ROWS + 1).forEach((r, i) => {
    const line = i + 2;
    let first = cell(r, "firstName");
    let last = cell(r, "lastName");
    // A single "Name" column: "Amani Wanjiru" → first "Amani", last initial "W".
    if (!last && first.includes(" ")) {
      const parts = first.split(" ");
      last = parts.pop()!;
      first = parts.join(" ");
    }
    const className = cell(r, "className");
    if (!first || first.length > 60)
      return errors.push({ line, message: "Missing or too long first name." });
    if (!className || className.length > 30)
      return errors.push({ line, message: "Missing class." });

    const guardians: RosterGuardian[] = [];
    for (const n of [1, 2] as const) {
      const rawPhone = cell(r, `guardian${n}Phone`);
      if (!rawPhone) continue;
      const phone = normaliseKenyanPhone(rawPhone);
      if (!phone)
        return errors.push({
          line,
          message: `Guardian ${n} phone "${rawPhone}" is not a Kenyan mobile number.`,
        });
      guardians.push({
        name:
          cell(r, `guardian${n}Name`).slice(0, 80) || `Guardian of ${first}`,
        phone,
        relationship:
          cell(r, `guardian${n}Relationship`).slice(0, 30) || "Parent",
      });
    }
    if (guardians.length === 0)
      return errors.push({ line, message: "No guardian phone number." });
    if (guardians.length === 2 && guardians[0]!.phone === guardians[1]!.phone)
      guardians.pop();

    rows.push({
      line,
      firstName: first,
      lastInitial: last ? last[0]!.toUpperCase() : "",
      className,
      admissionRef: cell(r, "admissionRef").slice(0, 30) || undefined,
      guardians,
    });
  });
  if (table.length - 1 > MAX_ROSTER_ROWS)
    errors.push({
      line: MAX_ROSTER_ROWS + 2,
      message: `Only the first ${MAX_ROSTER_ROWS} learners are imported at a time.`,
    });
  return { rows, errors, missing: [] };
}

/** "Amani W." — the only form of a child's name that appears in SMS and on consent pages. */
export const displayName = (firstName: string, lastInitial: string) =>
  lastInitial ? `${firstName} ${lastInitial}.` : firstName;
