import { describe, expect, it } from "vitest";
import {
  canonical,
  fillContacts,
  personalDataIn,
  templateDraft,
  unsafeDraft,
  type Snapshot,
} from "./policies";

// Synthetic school.
const snapshot: Snapshot = {
  school: { name: "Mwangaza Academy", county: "Nairobi City" },
  activities: [
    {
      name: "Learner records",
      purpose: "Teaching, assessment and reporting progress to parents",
      dataSubjects: ["learners", "parents_guardians"],
      dataCategories: ["Names", "Class", "Assessment results"],
      sensitive: ["health"],
      lawfulBasis: "consent",
      retention: "Until the learner leaves, then 5 years",
    },
  ],
  purposes: [
    {
      title: "Photos on school website",
      plainDescription: "Photos of your child at school events.",
    },
  ],
  suppliers: [
    {
      name: "Google Workspace",
      service: "Email and documents",
      country: "United States",
      hasDpa: true,
      independent: false,
    },
    {
      name: "Safaricom M-Pesa",
      service: "Fee payments",
      country: "Kenya",
      hasDpa: false,
      independent: true,
    },
  ],
};

describe("snapshot", () => {
  it("serialises with sorted keys, so the same records hash the same", () => {
    expect(canonical({ b: 1, a: [{ d: 2, c: 3 }] })).toBe(
      '{"a":[{"c":3,"d":2}],"b":1}',
    );
  });
  it("blocks drafting when a label holds a phone number or email", () => {
    expect(personalDataIn(snapshot)).toEqual([]);
    const leaky = {
      ...snapshot,
      purposes: [
        {
          title: "Call Mary on 0712 345 678",
          plainDescription: "or mary@example.com",
        },
      ],
    };
    // Where, never the text itself (errors reach logs).
    expect(personalDataIn(leaky)).toEqual([
      "Consent purpose 1, title",
      "Consent purpose 1, plain description",
    ]);
  });
  it("catches landlines, dashed numbers, honorifics, ID numbers and known names", () => {
    const at = (purpose: string, names: string[] = []) =>
      personalDataIn(
        { ...snapshot, activities: [{ ...snapshot.activities[0]!, purpose }] },
        names,
      );
    for (const leak of [
      "Call +254 20 123 4567",
      "Call 020 1234567",
      "Call +254-712-345-678",
      "Ask Mrs Otieno",
      "Admission no. 12345678",
    ])
      expect(at(leak), leak).toEqual(["Activity 1, purpose"]);
    expect(at("Peter Otieno approves trips", ["Peter Otieno"])).toEqual([
      "Activity 1, purpose",
    ]);
    // A first name alone, years and section numbers are not personal data.
    expect(
      at("Trips approved by Peter in 2026 (s. 30(1)(b)(ii))", ["Peter Otieno"]),
    ).toEqual([]);
    // Lists inside a record and the school profile are checked too.
    expect(
      personalDataIn({
        ...snapshot,
        school: { name: "Mwangaza Academy", county: "0712 345 678" },
      }),
    ).toEqual(["School profile, county"]);
  });
  it("rejects an AI draft with personal details or missing placeholders", () => {
    const start = templateDraft("privacy_notice", snapshot);
    expect(unsafeDraft(start, start)).toBeNull();
    expect(unsafeDraft(start + "\n\nCall 0712 345 678.", start)).toMatch(
      /personal details/,
    );
    expect(
      unsafeDraft(start.replaceAll("{{DATA_LEAD}}", "the head teacher"), start),
    ).toMatch(/contact details/);
  });
});

describe("template drafts", () => {
  const notice = templateDraft("privacy_notice", snapshot);
  it("states every recorded fact and the law behind it", () => {
    for (const fact of [
      "Learner records",
      "Assessment results",
      "Until the learner leaves, then 5 years",
      "Google Workspace",
      "Photos on school website",
      "s. 33",
      "s. 26",
      "s. 43",
      "ONDOA",
    ])
      expect(notice).toContain(fact);
    expect(notice).toContain("outside Kenya");
    expect(notice).toContain("health status");
  });
  it("names Linda and the SMS gateway, and never claims a controller acts on instructions", () => {
    expect(notice).toContain("**Linda:**");
    expect(notice).toContain("Africa's Talking");
    expect(notice).toContain(
      "Google Workspace:** Email and documents (United States), under a written agreement",
    );
    const [processors, controllers] = notice.split("their own privacy notices");
    expect(processors).not.toContain("Safaricom M-Pesa");
    expect(controllers).toContain("Safaricom M-Pesa");
  });
  it("says whether each item is required (s. 29(f), (g)) and cites the right sections", () => {
    expect(notice).toContain("**Do you have to give it?** Optional.");
    expect(notice).toContain("object to all or part of its use");
    expect(templateDraft("retention_schedule", snapshot)).toContain("s. 25(g)");
    const policy = templateDraft("data_protection_policy", snapshot);
    expect(policy).toContain("valid explanation");
    expect(policy).toContain("(s. 41)");
    expect(policy).not.toContain("still to obtain");
    // A role-like profile name does not block ordinary text; a UPI does.
    const purpose = "Reported to the head teacher; UPI A1234567";
    expect(
      personalDataIn(
        { ...snapshot, activities: [{ ...snapshot.activities[0]!, purpose }] },
        ["Head Teacher"],
      ),
    ).toEqual(["Activity 1, purpose"]);
    expect(
      personalDataIn(
        {
          ...snapshot,
          activities: [
            {
              ...snapshot.activities[0]!,
              purpose: "Reported to the head teacher",
            },
          ],
        },
        ["Head Teacher"],
      ),
    ).toEqual([]);
  });
  it("leaves contact details as placeholders, then fills them from the profile", () => {
    expect(notice).toContain("{{SCHOOL_PHONE}}");
    const filled = fillContacts(notice, {
      SCHOOL_PHONE: "+254201234567",
      DATA_LEAD: "Grace W. (data lead)",
    });
    expect(filled).toContain("+254201234567");
    expect(filled).toContain("Grace W. (data lead)");
    expect(filled).toContain("[not recorded yet: add it in Settings]");
    expect(filled).not.toMatch(/\{\{/);
  });
  it("writes the policy and retention schedule from the same records, with no HTML", () => {
    expect(templateDraft("data_protection_policy", snapshot)).toContain(
      "72 hours",
    );
    expect(templateDraft("retention_schedule", snapshot)).toContain(
      "Until the learner leaves, then 5 years",
    );
    for (const k of [
      "privacy_notice",
      "data_protection_policy",
      "retention_schedule",
    ] as const)
      expect(templateDraft(k, snapshot)).not.toMatch(/<[a-z]/i);
  });
});
