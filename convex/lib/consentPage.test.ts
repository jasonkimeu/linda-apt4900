import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  readForm,
  renderConsentPage,
  renderThanks,
} from "./consentPage";

const model = {
  school: "Mwangaza <Academy>",
  child: "Amani W.",
  expired: false,
  purposes: [
    {
      id: "p1",
      title: "Photos on school website",
      description: "Photos & videos.",
      current: "granted" as const,
    },
    {
      id: "p2",
      title: "School trips",
      description: "Venue details.",
      current: "pending" as const,
    },
  ],
};

describe("consent page", () => {
  it("escapes every value and loads no script", () => {
    const html = renderConsentPage(model);
    expect(html).toContain("Mwangaza &lt;Academy&gt;");
    expect(html).toContain("Photos &amp; videos.");
    expect(html).not.toMatch(/<script|onload=|onclick=|src=/i);
    expect(escapeHtml(`"'`)).toBe("&quot;&#39;");
  });
  it("pre-selects current answers and offers withdrawal when something was granted", () => {
    const html = renderConsentPage(model);
    expect(html).toContain('name="p_p1" value="granted" required checked');
    expect(html).toContain('name="withdraw"');
    expect(
      renderConsentPage({ ...model, purposes: [model.purposes[1]!] }),
    ).not.toContain('name="withdraw"');
  });
  it("after closing, offers only No", () => {
    const html = renderConsentPage({ ...model, expired: true });
    expect(html).not.toContain('value="granted"');
    expect(html).toContain("This request has closed");
  });
  it("reads only this request's purposes from the form", () => {
    const form = new URLSearchParams(
      "p_p1=refused&p_p2=granted&p_other=granted&p_p3=maybe",
    );
    expect(readForm(form, ["p1", "p2", "p3"])).toEqual({
      withdraw: false,
      answers: [
        { purposeId: "p1", decision: "refused" },
        { purposeId: "p2", decision: "granted" },
      ],
    });
    expect(readForm(new URLSearchParams("withdraw=1"), ["p1"])).toEqual({
      withdraw: true,
    });
  });
  it("thanks the parent with what is on record", () => {
    expect(renderThanks(model, 1)).toContain(
      "Photos on school website: <strong>Yes, I agree</strong>",
    );
  });
});
