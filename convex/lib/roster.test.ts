import { describe, expect, it } from "vitest";
import { displayName, parseCsv, parseRoster } from "./roster";

describe("parseCsv", () => {
  it("handles quotes, doubled quotes, embedded commas and CRLF", () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3\r\n')).toEqual([
      ["a", "b, c", 'say "hi"'],
      ["1", "2", "3"],
    ]);
  });
  it("drops a byte-order mark and blank lines", () => {
    expect(parseCsv(String.fromCharCode(0xfeff) + "x,y\n\n,\n1,2")).toEqual([
      ["x", "y"],
      ["1", "2"],
    ]);
  });
});

describe("parseRoster", () => {
  const csv = [
    "First Name,Surname,Class,Adm No,Parent Name,Parent Phone,Relationship,Guardian 2 Name,Guardian 2 Phone",
    "Amani,Wanjiru,Grade 4,ADM-001,Mary Wanjiru,0712 345 678,Mother,John Wanjiru,+254 722 000 111",
    "Baraka,Otieno,Grade 4,,Peter Otieno,712345679,,,",
    "Chebet,,Grade 5,,,0200 123 456,,,",
    ",Kamau,Grade 5,,,0712345680,,,",
    "Duni,Ali,,,,0712345681,,,",
    "Eli,Mwangi,Grade 6,,,,,,",
  ].join("\n");

  it("imports good rows and explains bad ones by line", () => {
    const { rows, errors, missing } = parseRoster(csv);
    expect(missing).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      line: 2,
      firstName: "Amani",
      lastInitial: "W",
      className: "Grade 4",
      admissionRef: "ADM-001",
      guardians: [
        {
          name: "Mary Wanjiru",
          phone: "+254712345678",
          relationship: "Mother",
        },
        {
          name: "John Wanjiru",
          phone: "+254722000111",
          relationship: "Parent",
        },
      ],
    });
    expect(rows[1]!.guardians).toEqual([
      { name: "Peter Otieno", phone: "+254712345679", relationship: "Parent" },
    ]);
    expect(errors.map((e) => e.line)).toEqual([4, 5, 6, 7]);
    expect(errors[0]!.message).toMatch(/not a Kenyan mobile/);
  });

  it("splits a single name column and reports missing columns", () => {
    const one = parseRoster(
      "Name,Class,Phone\nAmani Wanjiru Njeri,Grade 4,0712345678",
    );
    expect(one.rows[0]).toMatchObject({
      firstName: "Amani Wanjiru",
      lastInitial: "N",
    });
    expect(parseRoster("Name,Phone\nA,0712345678").missing).toEqual([
      "className",
    ]);
  });

  it("keeps one guardian when both numbers are the same", () => {
    const r = parseRoster(
      "First name,Class,Parent phone,Guardian 2 phone\nAmani,Grade 4,0712345678,+254712345678",
    );
    expect(r.rows[0]!.guardians).toHaveLength(1);
  });

  it("shows only the first name and last initial", () => {
    expect(displayName("Amani", "W")).toBe("Amani W.");
    expect(displayName("Amani", "")).toBe("Amani");
  });
});
