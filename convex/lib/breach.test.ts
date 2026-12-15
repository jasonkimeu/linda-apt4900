import { describe, expect, it } from "vitest";
import {
  checkClosable,
  checkOdpcNotice,
  checkSubjectsNotified,
  cleanSubjects,
  isLate,
  odpcReport,
  parentNotice,
  type BreachFacts,
} from "./breach";

const HOUR = 3_600_000;
const found = Date.parse("2026-11-30T09:00:00Z");
// Synthetic incident.
const breach: BreachFacts = {
  title: "Bursar's laptop stolen",
  kind: "lost_device",
  description: "A laptop with the fees spreadsheet was stolen from a car.",
  discoveredAt: found,
  loggedAt: found + HOUR,
  dataTypes: ["Parents' names", "Phone numbers", "Fee balances"],
  subjects: ["parents_guardians"],
  affectedCount: 412,
  realRiskOfHarm: true,
  containment:
    "Account passwords changed; the device was reported to the police and wiped remotely.",
  remedy: "Laptops are now encrypted.",
};
const school = {
  name: "Mwangaza Academy",
  phone: "+254201234567",
  email: "office@mwangaza.example",
  dataLead: "Grace W.",
};
const value = (rows: { field: string; value: string }[], f: string) =>
  rows.find((r) => r.field === f)?.value;

describe("ODPC report (reg. 38(1))", () => {
  it("pre-fills every field from what was logged", () => {
    const rows = odpcReport(breach, school, found + 2 * HOUR);
    expect(value(rows, "Number of people affected")).toBe(
      "About 412 (parents and guardians)",
    );
    expect(value(rows, "Personal data involved")).toContain("Fee balances");
    expect(
      value(rows, "Steps taken since, including the school's assessment"),
    ).toMatch(
      /assessed as a real risk of harm.*Action taken: Account passwords/,
    );
    expect(value(rows, "Potential harm")).toMatch(/Whoever has the device/);
    expect(value(rows, "Action to stop it happening again")).toBe(
      "Laptops are now encrypted.",
    );
    expect(value(rows, "Have the people affected been told?")).toBe("Not yet.");
    expect(
      value(rows, "Grounds for not telling them (reg. 38(2))"),
    ).toBeDefined();
    expect(value(rows, "Reported within 72 hours?")).toBe(
      "Not yet reported: 70 hours left",
    );
    expect(
      value(
        odpcReport(
          { ...breach, notifiedOdpcAt: found + HOUR },
          school,
          found + 2 * HOUR,
        ),
        "Reported within 72 hours?",
      ),
    ).toBe("Yes");
    expect(value(rows, "Contact person")).toContain("Grace W.");
  });
  it("says when the people affected were told, and drops the reg. 38(2) row", () => {
    const rows = odpcReport(
      { ...breach, subjectsNotifiedAt: found + 5 * HOUR },
      school,
      found + 6 * HOUR,
    );
    expect(value(rows, "Have the people affected been told?")).toMatch(
      /^Yes, in writing/,
    );
    expect(
      value(rows, "Grounds for not telling them (reg. 38(2))"),
    ).toBeUndefined();
  });
  it("asks for the reasons after 72 hours (s. 43(2)), but not without a real risk", () => {
    expect(isLate(breach, found + 71 * HOUR)).toBe(false);
    expect(isLate(breach, found + 73 * HOUR)).toBe(true);
    const late = odpcReport(breach, school, found + 80 * HOUR);
    expect(value(late, "Reported within 72 hours?")).toMatch(
      /required \(s\. 43\(2\)\)/,
    );
    const noRisk = odpcReport(
      { ...breach, realRiskOfHarm: false },
      school,
      found + 80 * HOUR,
    );
    expect(value(noRisk, "Reported within 72 hours?")).toMatch(/^Not required/);
  });
  it("names the school office when no data lead is set", () => {
    const rows = odpcReport(breach, { name: "Mwangaza Academy" }, found);
    expect(value(rows, "Contact person")).toBe("Mwangaza Academy office");
  });
});

describe("notice to the people affected (s. 43(1)(b))", () => {
  it("is plain language with one list of advice", () => {
    const notice = parentNotice(breach, school);
    expect(notice).toContain("Fee balances");
    expect(notice).toContain("wiped remotely");
    expect(notice).toContain("www.odpc.go.ke");
    expect(notice).not.toMatch(/<[a-z]/i);
    expect(notice).toMatch(/passwords\.\n- Tell us/);
  });
  it("only says the ODPC was told once it was", () => {
    expect(parentNotice(breach, school)).toContain("We are reporting it");
    expect(
      parentNotice({ ...breach, notifiedOdpcAt: found + HOUR }, school),
    ).toContain("We have reported");
    expect(
      parentNotice({ ...breach, realRiskOfHarm: false }, school),
    ).not.toMatch(/We (have reported|are reporting)/);
  });
  it("names who may have the information, where known", () => {
    expect(
      parentNotice({ ...breach, recipient: "A taxi passenger" }, school),
    ).toContain("may have been seen by: A taxi passenger");
  });
});

describe("rules shared by the server and the demo", () => {
  const row = { ...breach, status: "open" as const };
  it("records the ODPC report once, with reasons only when late", () => {
    const onTime = checkOdpcNotice(
      row,
      found + HOUR,
      "ignored",
      found + 2 * HOUR,
    );
    expect(onTime).toEqual({
      notifiedOdpcAt: found + HOUR,
      lateReasons: undefined,
      late: false,
    });
    expect(() =>
      checkOdpcNotice(row, found + 80 * HOUR, "late", found + 81 * HOUR),
    ).toThrow();
    expect(
      checkOdpcNotice(
        row,
        found + 80 * HOUR,
        "The theft was reported to us four days later.",
        found + 81 * HOUR,
      ).late,
    ).toBe(true);
    expect(() =>
      checkOdpcNotice(
        { ...row, notifiedOdpcAt: found + HOUR },
        found + 2 * HOUR,
        undefined,
        found + 3 * HOUR,
      ),
    ).toThrow();
    expect(() =>
      checkOdpcNotice(row, found - HOUR, undefined, found + HOUR),
    ).toThrow();
  });
  it("records the notice once and closes only when the rules allow", () => {
    expect(checkSubjectsNotified(row, found + HOUR, found + 2 * HOUR)).toBe(
      found + HOUR,
    );
    expect(() =>
      checkSubjectsNotified(
        { ...row, subjectsNotifiedAt: found + HOUR },
        found + 2 * HOUR,
        found + 3 * HOUR,
      ),
    ).toThrow();
    expect(() => checkClosable(row)).toThrow();
    expect(checkClosable({ ...row, notifiedOdpcAt: found + HOUR })).toBe(true);
    expect(checkClosable({ ...row, status: "closed" })).toBe(false);
    expect(() => cleanSubjects([])).toThrow();
    expect(cleanSubjects(["learners", "learners"])).toEqual(["learners"]);
  });
});
