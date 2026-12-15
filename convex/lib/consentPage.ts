/**
 * The parent consent page (docs/ARCHITECTURE.md ADR-11): zero-JavaScript
 * HTML, a few kilobytes, readable on a basic smartphone on 3G. English with
 * Kiswahili alongside. Every value is escaped; the page loads nothing else.
 */
export type PagePurpose = {
  id: string;
  title: string;
  description: string;
  current: "granted" | "refused" | "pending";
};

export type PageModel = {
  school: string;
  child: string;
  expired: boolean;
  purposes: PagePurpose[];
};

export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

const STYLE = `
*{box-sizing:border-box}body{margin:0;background:#fff;color:#0a0a0b;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:34rem;margin:0 auto;padding:24px 16px 48px}
h1{font-size:1.5rem;line-height:1.25;margin:0 0 8px}
p{margin:0 0 12px}.sw{color:#6b6b73;font-size:.875rem}
fieldset{border:0;margin:0 0 12px;padding:16px;background:#f7f7f5;border-radius:16px}
legend{font-weight:600;padding:0;float:left;width:100%;margin-bottom:4px}
.opts{display:flex;gap:8px;clear:both;margin-top:12px}
label{flex:1;display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;border-radius:999px;background:#fff;border:1px solid #c9c9c4;font-weight:500}
input[type=radio]{width:20px;height:20px;accent-color:#0e6b4e;margin:0}
button{width:100%;min-height:52px;border:0;border-radius:12px;background:#0e6b4e;color:#fff;font:600 1.0625rem/1 inherit;margin-top:8px}
button.ghost{background:#fff;color:#b42318;border:1px solid #b42318}
.note{background:#e9f4ef;color:#08452f;border-radius:12px;padding:12px 16px}
.warn{background:#fdf3e1;border-radius:12px;padding:12px 16px}
footer{margin-top:32px;color:#6b6b73;font-size:.8125rem}
`;

function shell(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body><main>${body}<footer>Linda keeps this record for your school under the Data Protection Act, 2019. You can change your answer or withdraw consent at any time. <span class="sw">Unaweza kubadilisha jibu lako wakati wowote.</span></footer></main></body></html>`;
}

const LABEL = {
  granted: "Yes, I agree",
  refused: "No",
  pending: "Not answered",
} as const;

export function renderConsentPage(m: PageModel): string {
  const anyGranted = m.purposes.some((p) => p.current === "granted");
  const fields = m.purposes
    .map((p, i) => {
      const yes = p.current === "granted" ? " checked" : "";
      const no = p.current === "refused" ? " checked" : "";
      // After closing, only "No" can be chosen (refusal and withdrawal stay open).
      const yesInput = m.expired
        ? ""
        : `<label><input type="radio" name="p_${escapeHtml(p.id)}" value="granted" required${yes}> Yes <span class="sw">Ndiyo</span></label>`;
      return `<fieldset><legend>${i + 1}. ${escapeHtml(p.title)}</legend><p>${escapeHtml(p.description)}</p><div class="opts">${yesInput}<label><input type="radio" name="p_${escapeHtml(p.id)}" value="refused"${no}> No <span class="sw">Hapana</span></label></div></fieldset>`;
    })
    .join("");
  const closedNote = m.expired
    ? `<p class="warn">This request has closed, so you can no longer give consent here. You can still say no or withdraw. To give consent, please contact the school.</p>`
    : "";
  const withdraw = anyGranted
    ? `<form method="post"><input type="hidden" name="withdraw" value="1"><button class="ghost" type="submit">Withdraw all my consent <span class="sw" style="color:inherit">· Ondoa idhini yote</span></button></form>`
    : "";
  return shell(
    `Consent for ${m.child}`,
    `<h1>${escapeHtml(m.school)} asks your consent for ${escapeHtml(m.child)}</h1><p>Please answer each question. Saying no does not affect your child's place or treatment at school.</p><p class="sw">Tafadhali jibu kila swali. Kukataa hakuathiri nafasi ya mtoto wako shuleni.</p>${closedNote}<form method="post">${fields}<button type="submit">Save my answers <span class="sw" style="color:#e9f4ef">· Hifadhi</span></button></form>${withdraw}`,
  );
}

export function renderThanks(m: PageModel, changed: number): string {
  const rows = m.purposes
    .map(
      (p) =>
        `<li>${escapeHtml(p.title)}: <strong>${LABEL[p.current]}</strong></li>`,
    )
    .join("");
  return shell(
    "Thank you",
    `<h1>Thank you</h1><p class="note">${changed === 0 ? "Your answers were already recorded." : "Your answers are recorded."} <span class="sw" style="color:inherit">Asante, majibu yako yamehifadhiwa.</span></p><p>For ${escapeHtml(m.child)} at ${escapeHtml(m.school)}:</p><ul>${rows}</ul><p>You can open this link again at any time to change your answers or withdraw consent.</p>`,
  );
}

export function renderNotFound(): string {
  return shell(
    "Link not found",
    `<h1>This link is not valid</h1><p>It may have been mistyped, or the request was withdrawn by the school. Please contact the school.</p><p class="sw">Kiungo hiki si sahihi. Tafadhali wasiliana na shule.</p>`,
  );
}

/** Reads the posted form into decisions for the request's purposes only. */
export function readForm(
  form: URLSearchParams,
  purposeIds: string[],
):
  | { withdraw: true }
  | {
      withdraw: false;
      answers: { purposeId: string; decision: "granted" | "refused" }[];
    } {
  if (form.get("withdraw") === "1") return { withdraw: true };
  const answers = purposeIds.flatMap((id) => {
    const v = form.get(`p_${id}`);
    return v === "granted" || v === "refused"
      ? [{ purposeId: id, decision: v as "granted" | "refused" }]
      : [];
  });
  return { withdraw: false, answers };
}
