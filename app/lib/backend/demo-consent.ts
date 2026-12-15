/**
 * Demo consent hub: an in-memory class list, purposes, campaigns and a
 * simulated parents' phone, for the public demo. It reuses the server's pure
 * logic (class-list parser, reply parser, message builders, consent state),
 * so a reply typed into the demo phone is read exactly as Africa's Talking
 * would deliver it to Linda. Fictional learners and numbers only.
 */
import { useSyncExternalStore } from "react";
import type { Id, TableNames } from "../../../convex/_generated/dataModel";
import { fail, text } from "../../../convex/lib/auth";
import {
  statusOf,
  tally,
  type ConsentRecord,
  type Decision,
} from "../../../convex/lib/consent";
import {
  MAX_ACTIVE_PURPOSES,
  MAX_PURPOSES_PER_CAMPAIGN,
  PURPOSE_TEMPLATES,
  TITLE_MAX,
} from "../../../convex/lib/purposes";
import { displayName, parseRoster } from "../../../convex/lib/roster";
import {
  confirmationMessage,
  helpMessage,
  newRefCode,
  parseReply,
  refOf,
  requestMessage,
} from "../../../convex/lib/sms";
import { demoSchool } from "./demo";
import type {
  Campaign,
  CampaignFailure,
  CampaignStats,
  LearnerDetail,
  ConsentActions,
  ConsentData,
  ImportResult,
  Purpose,
} from "./types";

type Learner = {
  id: Id<"learners">;
  firstName: string;
  lastInitial: string;
  className: string;
  admissionRef?: string;
  active: boolean;
};
type Guardian = { id: Id<"guardians">; name: string; phone: string };
type Link = {
  learnerId: Id<"learners">;
  guardianId: Id<"guardians">;
  relationship: string;
};
type Request = {
  id: Id<"consentRequests">;
  campaignId: Id<"consentCampaigns">;
  learnerId: Id<"learners">;
  guardianId: Id<"guardians">;
  purposeIds: Id<"purposes">[];
  refCode: string;
  status: "sent" | "answered" | "failed" | "closed";
};
type Rec = ConsentRecord & {
  requestId?: Id<"consentRequests">;
  learnerId: Id<"learners">;
  guardianId: Id<"guardians">;
  purposeId: Id<"purposes">;
  channel: "sms" | "link" | "staff";
};
export type DemoSms = {
  id: number;
  phone: string;
  direction: "out" | "in";
  body: string;
  at: number;
};
type CampaignRow = Campaign;

type State = {
  schoolId: Id<"schools">;
  learners: Learner[];
  guardians: Guardian[];
  links: Link[];
  purposes: Purpose[];
  campaigns: CampaignRow[];
  requests: Request[];
  records: Rec[];
  sms: DemoSms[];
};

let n = 0;
const id = <T extends TableNames>(t: T) => `demo_${t}_c${++n}` as Id<T>;
const DAY = 86_400_000;
const tick = () => new Promise<void>((r) => setTimeout(r, 120));
const LINK = "https://linda.jasonkimeu.workers.dev/c/demo-link";

// ------------------------------------------------------------------- Seed

const NAMES: [string, string, string][] = [
  ["Amani", "Wanjiru", "Grade 4"],
  ["Baraka", "Otieno", "Grade 4"],
  ["Chebet", "Kiprop", "Grade 4"],
  ["Dalia", "Hassan", "Grade 4"],
  ["Eli", "Mwangi", "Grade 4"],
  ["Faraji", "Odhiambo", "Grade 4"],
  ["Gathoni", "Njoroge", "Grade 4"],
  ["Hawa", "Abdi", "Grade 4"],
  ["Imani", "Kamau", "Grade 5"],
  ["Jabari", "Mutua", "Grade 5"],
  ["Kioko", "Musyoka", "Grade 5"],
  ["Lulu", "Achieng", "Grade 5"],
  ["Makena", "Gitau", "Grade 5"],
  ["Neema", "Wekesa", "Grade 5"],
  ["Otieno", "Ouma", "Grade 5"],
  ["Pendo", "Nyambura", "Grade 5"],
  ["Rehema", "Ali", "Grade 6"],
  ["Sifa", "Chege", "Grade 6"],
  ["Tumaini", "Korir", "Grade 6"],
  ["Wanjiku", "Maina", "Grade 6"],
  ["Zawadi", "Kiptoo", "Grade 6"],
  ["Nia", "Onyango", "Grade 6"],
  ["Jomo", "Kariuki", "Grade 6"],
  ["Ayana", "Juma", "Grade 6"],
];

/** A seeded random number, so the demo looks the same on every visit. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

function blank(schoolId: Id<"schools">): State {
  return {
    schoolId,
    learners: [],
    guardians: [],
    links: [],
    purposes: [],
    campaigns: [],
    requests: [],
    records: [],
    sms: [],
  };
}

function purposeRow(schoolId: Id<"schools">, key: string, at: number): Purpose {
  const t = PURPOSE_TEMPLATES.find((x) => x.key === key)!;
  return {
    _id: id("purposes"),
    _creationTime: at,
    schoolId,
    templateKey: t.key,
    title: t.title,
    plainDescription: t.plainDescription,
    validMonths: t.validMonths,
    noticeVersion: 1,
    active: true,
  };
}

function seed(schoolId: Id<"schools">): State {
  const s = blank(schoolId);
  const now = Date.now();
  const rand = rng(4900);
  NAMES.forEach(([first, last, cls], i) => {
    const learner: Learner = {
      id: id("learners"),
      firstName: first,
      lastInitial: last[0]!,
      className: cls,
      admissionRef: `ADM-${String(101 + i)}`,
      active: true,
    };
    s.learners.push(learner);
    const parents = i % 3 === 0 ? 2 : 1;
    for (let g = 0; g < parents; g++) {
      const guardian: Guardian = {
        id: id("guardians"),
        name: `${g === 0 ? "Parent" : "Second parent"} of ${first}`,
        phone: `+2547000${String(10000 + i * 2 + g).slice(-5)}`,
      };
      s.guardians.push(guardian);
      s.links.push({
        learnerId: learner.id,
        guardianId: guardian.id,
        relationship: g === 0 ? "Mother" : "Father",
      });
    }
  });
  const photos = purposeRow(schoolId, "photos_website", now - 30 * DAY);
  const trips = purposeRow(schoolId, "trips", now - 30 * DAY);
  const contacts = purposeRow(schoolId, "class_contacts", now - 2 * DAY);
  s.purposes.push(photos, trips, contacts);

  // Term 1 campaign, sent 20 days ago: most parents answered by SMS.
  const sentAt = now - 20 * DAY;
  const campaign: CampaignRow = {
    _id: id("consentCampaigns"),
    _creationTime: sentAt,
    schoolId,
    title: "Term 1: photos and trips",
    purposeIds: [photos._id, trips._id],
    classes: [],
    status: "open",
    createdBy: "demo",
    sentAt,
    closesAt: sentAt + 30 * DAY,
  };
  s.campaigns.push(campaign);
  for (const link of s.links) {
    const r: Request = {
      id: id("consentRequests"),
      campaignId: campaign._id,
      learnerId: link.learnerId,
      guardianId: link.guardianId,
      purposeIds: campaign.purposeIds,
      refCode: newRefCode(),
      status: "sent",
    };
    s.requests.push(r);
    const roll = rand();
    if (roll < 0.06) r.status = "failed";
    else if (roll < 0.86) {
      r.status = "answered";
      const at = sentAt + Math.round(rand() * 6 * DAY);
      for (const purposeId of r.purposeIds) {
        const decision: Decision =
          rand() < (purposeId === photos._id ? 0.84 : 0.94)
            ? "granted"
            : "refused";
        s.records.push({
          learnerId: r.learnerId,
          guardianId: r.guardianId,
          purposeId,
          decision,
          channel: rand() < 0.7 ? "sms" : "link",
          at,
        });
      }
    }
  }
  // A second, unsent campaign for the newly added purpose.
  s.campaigns.push({
    _id: id("consentCampaigns"),
    _creationTime: now - DAY,
    schoolId,
    title: "Class parents' contact lists",
    purposeIds: [contacts._id],
    classes: ["Grade 4"],
    status: "draft",
    createdBy: "demo",
  });
  return s;
}

// ------------------------------------------------------------------ Store

let state: State | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** Follows the demo school: the seeded class list for Mwangaza, an empty one after setup. */
function read(): State {
  const school = demoSchool();
  if (!state || state.schoolId !== school._id)
    state =
      school.name === "Mwangaza Academy" ? seed(school._id) : blank(school._id);
  return state;
}
function set(next: State) {
  state = next;
  for (const l of listeners) l();
}
const useStore = () => useSyncExternalStore(subscribe, read, read);

/** Records of currently linked guardians, by learner: a former guardian no longer decides (as on the server). */
const indexCache = new WeakMap<
  State,
  { recs: Map<string, Rec[]>; links: Map<string, Link[]> }
>();
function index(s: State) {
  let ix = indexCache.get(s);
  if (!ix) {
    const links = new Map<string, Link[]>();
    for (const l of s.links)
      (
        links.get(l.learnerId) ?? links.set(l.learnerId, []).get(l.learnerId)!
      ).push(l);
    const recs = new Map<string, Rec[]>();
    for (const r of s.records)
      if (links.get(r.learnerId)?.some((l) => l.guardianId === r.guardianId))
        (
          recs.get(r.learnerId) ?? recs.set(r.learnerId, []).get(r.learnerId)!
        ).push(r);
    ix = { recs, links };
    indexCache.set(s, ix);
  }
  return ix;
}
const recsOf = (s: State, learnerId: Id<"learners">) =>
  index(s).recs.get(learnerId) ?? [];

const dataCache = new WeakMap<State, ConsentData>();
function consentData(s: State): ConsentData {
  const cached = dataCache.get(s);
  if (cached) return cached;
  const active = s.purposes.filter((p) => p.active);
  const { links } = index(s);
  const data: ConsentData = {
    purposes: active.map((p) => ({ id: p._id, title: p.title })),
    learners: s.learners
      .filter((l) => l.active)
      .sort(
        (a, b) =>
          a.className.localeCompare(b.className) ||
          a.firstName.localeCompare(b.firstName),
      )
      .map((l) => {
        const mine = links.get(l.id) ?? [];
        return {
          id: l.id,
          name: displayName(l.firstName, l.lastInitial),
          className: l.className,
          admissionRef: l.admissionRef,
          guardianCount: mine.length,
          relationships: mine.map((x) => x.relationship),
          consent: Object.fromEntries(
            active.map((p) => [p._id, statusOf(recsOf(s, l.id), p._id)]),
          ),
        };
      }),
  };
  dataCache.set(s, data);
  return data;
}

function campaigns(s: State): Campaign[] {
  return [...s.campaigns]
    .sort((a, b) => b._creationTime - a._creationTime)
    .map((c) => {
      if (c.status === "draft") return c;
      const reqs = s.requests.filter((r) => r.campaignId === c._id);
      return {
        ...c,
        counts: {
          requests: reqs.length,
          answered: reqs.filter((r) => r.status === "answered").length,
          failed: reqs.filter((r) => r.status === "failed").length,
        },
      };
    });
}

function stats(s: State, campaignId: Id<"consentCampaigns">): CampaignStats {
  const c = s.campaigns.find((x) => x._id === campaignId);
  if (!c) return [];
  const learnerIds = [
    ...new Set(
      s.requests
        .filter((r) => r.campaignId === campaignId)
        .map((r) => r.learnerId),
    ),
  ];
  const byLearner = new Map(learnerIds.map((l) => [l as string, recsOf(s, l)]));
  return c.purposeIds.map((purposeId) => ({
    purposeId,
    ...tally(learnerIds, purposeId, byLearner),
  }));
}

function learnerDetail(s: State, learnerId: Id<"learners">): LearnerDetail {
  return {
    guardians: s.links
      .filter((x) => x.learnerId === learnerId)
      .flatMap((x) => {
        const g = s.guardians.find((y) => y.id === x.guardianId);
        return g
          ? [
              {
                id: g.id,
                name: g.name,
                relationship: x.relationship,
                phone: g.phone,
              },
            ]
          : [];
      }),
  };
}

// ---------------------------------------------------------------- Replies

/** Appends records like `recordDecisions`: latest per guardian, true repeats skipped, withdraw only grants. */
function record(
  s: State,
  who: { learnerId: Id<"learners">; guardianId: Id<"guardians"> },
  decisions: { purposeId: Id<"purposes">; decision: Decision }[],
  channel: Rec["channel"],
  request?: Request,
) {
  const at = Date.now();
  const written: typeof decisions = [];
  for (const d of decisions) {
    const last = s.records
      .filter(
        (x) =>
          x.learnerId === who.learnerId &&
          x.guardianId === who.guardianId &&
          x.purposeId === d.purposeId,
      )
      .sort((a, b) => b.at - a.at)[0];
    if (d.decision === "withdrawn" && last?.decision !== "granted") continue;
    if (last?.decision === d.decision && last.requestId === request?.id)
      continue;
    s.records.push({
      learnerId: who.learnerId,
      guardianId: who.guardianId,
      purposeId: d.purposeId,
      decision: d.decision,
      channel,
      requestId: request?.id,
      at,
    });
    written.push(d);
  }
  if (request && request.status !== "closed") request.status = "answered";
  return written;
}

let smsId = 0;
const push = (
  s: State,
  phone: string,
  direction: DemoSms["direction"],
  body: string,
) => s.sms.push({ id: ++smsId, phone, direction, body, at: Date.now() });

/** What `consent.receiveSms` does, in memory. */
function receive(s: State, phone: string, body: string) {
  push(s, phone, "in", body);
  const ref = refOf(body);
  const r = ref
    ? s.requests.filter((x) => x.refCode === ref).at(-1)
    : undefined;
  const g = r && s.guardians.find((x) => x.id === r.guardianId);
  if (!r || g?.phone !== phone) return; // Unknown sender: no reply, as on the server.
  const parsed = parseReply(body, r.purposeIds.length);
  if (!parsed.ok)
    return push(s, phone, "out", helpMessage(r.refCode, r.purposeIds.length));
  const decisions =
    parsed.kind === "withdraw"
      ? r.purposeIds.map((purposeId) => ({
          purposeId,
          decision: "withdrawn" as const,
        }))
      : parsed.kind === "all"
        ? r.purposeIds.map((purposeId) => ({
            purposeId,
            decision: parsed.answer,
          }))
        : parsed.answers.map((a) => ({
            purposeId: r.purposeIds[a.item - 1]!,
            decision: a.answer,
          }));
  const learner = s.learners.find((l) => l.id === r.learnerId)!;
  const closed = r.status === "closed" || !learner.active;
  const allowed = closed
    ? decisions.filter((d) => d.decision !== "granted")
    : decisions;
  if (allowed.length === 0)
    return push(
      s,
      phone,
      "out",
      `This request has closed, so a YES cannot be recorded. Please contact the school to give consent. To withdraw reply LINDA ${r.refCode} ONDOA.`,
    );
  const written = record(s, r, allowed, "sms", r);
  if (parsed.kind === "withdraw" && written.length === 0)
    return push(
      s,
      phone,
      "out",
      `There was no consent to withdraw for ${displayName(learner.firstName, learner.lastInitial)}.`,
    );
  const word = {
    granted: "YES",
    refused: "NO",
    withdrawn: "WITHDRAWN",
  } as const;
  const summary = r.purposeIds
    .map((p, i) => {
      const d = allowed.find((x) => x.purposeId === p);
      return d ? `${i + 1} ${word[d.decision]}` : null;
    })
    .filter(Boolean)
    .join(", ");
  push(
    s,
    phone,
    "out",
    confirmationMessage({
      child: displayName(learner.firstName, learner.lastInitial),
      ref: r.refCode,
      summary,
    }) +
      (allowed.length < decisions.length
        ? " This request has closed, so a YES cannot be recorded. Please contact the school to give consent."
        : ""),
  );
}

/** Simulated parents: most answer within a few seconds of a campaign going out. */
function autoReply(requests: Request[]) {
  for (const r of requests) {
    if (Math.random() > 0.72) continue;
    setTimeout(
      () => {
        const s = read();
        const live = s.requests.find((x) => x.id === r.id);
        const g = s.guardians.find((x) => x.id === r.guardianId);
        if (!live || live.status !== "sent" || !g) return;
        const answers = r.purposeIds
          .map((_, i) => `${i + 1} ${Math.random() < 0.86 ? "YES" : "NO"}`)
          .join(" ");
        const body =
          r.purposeIds.length === 1
            ? `LINDA ${r.refCode} ${Math.random() < 0.86 ? "NDIO" : "HAPANA"}`
            : `LINDA ${r.refCode} ${answers}`;
        receive(s, g.phone, body);
        set({ ...s });
      },
      1500 + Math.random() * 9000,
    );
  }
}

const roomForActive = (s: State, adding = 1) => {
  if (s.purposes.filter((p) => p.active).length + adding > MAX_ACTIVE_PURPOSES)
    fail(
      "limit",
      `Up to ${MAX_ACTIVE_PURPOSES} purposes can be active at once. Archive one first.`,
    );
};

const activePurposes = (s: State, ids: Id<"purposes">[]) => {
  for (const pid of ids) {
    const p = s.purposes.find((x) => x._id === pid);
    if (!p) fail("not_found");
    if (!p.active) fail("invalid", `"${p.title}" is archived.`);
  }
};

// ---------------------------------------------------------------- Actions

export const consentActions: ConsentActions = {
  async importRoster({ csv }) {
    await tick();
    const s = read();
    const { rows, errors, missing } = parseRoster(csv);
    if (missing.length > 0)
      return { missing, errors, counts: null } satisfies ImportResult;
    const counts = {
      learnersAdded: 0,
      learnersUpdated: 0,
      guardiansAdded: 0,
      links: 0,
      unlinked: 0,
    };
    for (const row of rows) {
      let l = s.learners.find((x) =>
        row.admissionRef
          ? x.admissionRef === row.admissionRef
          : !x.admissionRef &&
            x.className === row.className &&
            x.firstName.toLowerCase() === row.firstName.toLowerCase() &&
            x.lastInitial === row.lastInitial,
      );
      if (l) {
        if (l.className !== row.className || !l.active) {
          l.className = row.className;
          l.active = true;
          counts.learnersUpdated++;
        }
      } else {
        l = {
          id: id("learners"),
          firstName: row.firstName,
          lastInitial: row.lastInitial,
          className: row.className,
          admissionRef: row.admissionRef,
          active: true,
        };
        s.learners.push(l);
        counts.learnersAdded++;
      }
      for (const g of row.guardians) {
        let guardian = s.guardians.find((x) => x.phone === g.phone);
        if (!guardian) {
          guardian = { id: id("guardians"), name: g.name, phone: g.phone };
          s.guardians.push(guardian);
          counts.guardiansAdded++;
        }
        const learnerId = l.id;
        const guardianId = guardian.id;
        if (
          s.links.some(
            (x) => x.learnerId === learnerId && x.guardianId === guardianId,
          )
        )
          continue;
        s.links.push({ learnerId, guardianId, relationship: g.relationship });
        counts.links++;
      }
      // The list is authoritative for this learner: unlink guardians it no longer names.
      const learnerId = l.id;
      const listed = new Set(
        row.guardians.map(
          (g) => s.guardians.find((x) => x.phone === g.phone)?.id,
        ),
      );
      const before = s.links.length;
      s.links = s.links.filter(
        (x) => x.learnerId !== learnerId || listed.has(x.guardianId),
      );
      counts.unlinked += before - s.links.length;
      for (const r of s.requests)
        if (
          r.learnerId === learnerId &&
          !listed.has(r.guardianId) &&
          (r.status === "sent" || r.status === "failed")
        )
          r.status = "closed";
    }
    set({ ...s });
    return { missing: [], errors, counts } satisfies ImportResult;
  },
  async markLeft({ learnerId }) {
    await tick();
    const s = read();
    const l = s.learners.find((x) => x.id === learnerId);
    if (!l) fail("not_found");
    l.active = false;
    for (const r of s.requests)
      if (
        r.learnerId === learnerId &&
        (r.status === "sent" || r.status === "failed")
      )
        r.status = "closed";
    set({ ...s });
  },
  async addPurposeTemplates({ keys }) {
    await tick();
    const s = read();
    roomForActive(
      s,
      new Set(keys.filter((k) => !s.purposes.some((p) => p.templateKey === k)))
        .size,
    );
    for (const key of keys)
      if (
        !s.purposes.some((p) => p.templateKey === key) &&
        PURPOSE_TEMPLATES.some((t) => t.key === key)
      )
        s.purposes.push(purposeRow(s.schoolId, key, Date.now()));
    set({ ...s });
  },
  async savePurpose({ id: purposeId, ...f }) {
    await tick();
    const s = read();
    const row = {
      title: text(f.title, TITLE_MAX, 3),
      plainDescription: text(f.plainDescription, 400, 10, true),
      validMonths: f.validMonths,
    };
    if (!/^[\x20-\x7E]+$/.test(row.title))
      fail("invalid", "Use plain letters in the title: it is sent by SMS.");
    if (![6, 12, 24].includes(row.validMonths))
      fail("invalid", "Choose 6, 12 or 24 months.");
    if (purposeId) {
      s.purposes = s.purposes.map((p) =>
        p._id === purposeId
          ? {
              ...p,
              ...row,
              noticeVersion:
                p.noticeVersion +
                (p.title !== row.title ||
                p.plainDescription !== row.plainDescription
                  ? 1
                  : 0),
            }
          : p,
      );
    } else {
      roomForActive(s);
      s.purposes.push({
        _id: id("purposes"),
        _creationTime: Date.now(),
        schoolId: s.schoolId,
        ...row,
        noticeVersion: 1,
        active: true,
      });
    }
    set({ ...s });
  },
  async setPurposeActive({ id: purposeId, active }) {
    await tick();
    const s = read();
    if (active && !s.purposes.find((p) => p._id === purposeId)?.active)
      roomForActive(s);
    s.purposes = s.purposes.map((p) =>
      p._id === purposeId ? { ...p, active } : p,
    );
    set({ ...s });
  },
  async createCampaign(a) {
    await tick();
    const s = read();
    const purposeIds = [...new Set(a.purposeIds)];
    if (
      purposeIds.length === 0 ||
      purposeIds.length > MAX_PURPOSES_PER_CAMPAIGN
    )
      fail(
        "invalid",
        `Choose 1 to ${MAX_PURPOSES_PER_CAMPAIGN} purposes, so the SMS stays short.`,
      );
    activePurposes(s, purposeIds);
    const row: CampaignRow = {
      _id: id("consentCampaigns"),
      _creationTime: Date.now(),
      schoolId: s.schoolId,
      title: text(a.title, 80, 3),
      purposeIds,
      classes: [...new Set(a.classes.map((c) => text(c, 30)))],
      status: "draft",
      createdBy: "demo",
    };
    s.campaigns.push(row);
    set({ ...s });
    return row._id;
  },
  async launchCampaign({ campaignId }) {
    await tick();
    const s = read();
    const c = s.campaigns.find((x) => x._id === campaignId);
    if (!c) fail("not_found");
    if (c.status !== "draft")
      fail("conflict", "This campaign was already sent.");
    activePurposes(s, c.purposeIds);
    const learners = s.learners.filter(
      (l) =>
        l.active && (c.classes.length === 0 || c.classes.includes(l.className)),
    );
    const reach = learners.flatMap((l) =>
      s.links
        .filter((x) => x.learnerId === l.id)
        .map((x) => ({ l, guardianId: x.guardianId })),
    );
    if (reach.length === 0)
      fail(
        "invalid",
        "No learners with a guardian's phone number in these classes. Import your class list first.",
      );
    const now = Date.now();
    c.status = "open";
    c.sentAt = now;
    c.closesAt = now + 30 * DAY;
    const school = demoSchool().name;
    const titles = c.purposeIds.map(
      (p) => s.purposes.find((x) => x._id === p)?.title ?? "",
    );
    const created: Request[] = [];
    for (const { l, guardianId } of reach) {
      const r: Request = {
        id: id("consentRequests"),
        campaignId,
        learnerId: l.id,
        guardianId,
        purposeIds: c.purposeIds,
        refCode: newRefCode(),
        status: "sent",
      };
      s.requests.push(r);
      created.push(r);
      const g = s.guardians.find((x) => x.id === guardianId)!;
      push(
        s,
        g.phone,
        "out",
        requestMessage({
          school,
          child: displayName(l.firstName, l.lastInitial),
          ref: r.refCode,
          purposes: titles,
          link: LINK,
        }),
      );
    }
    set({ ...s });
    autoReply(created);
    return reach.length;
  },
  async discardCampaign({ campaignId }) {
    await tick();
    const s = read();
    s.campaigns = s.campaigns.filter(
      (c) => !(c._id === campaignId && c.status === "draft"),
    );
    set({ ...s });
  },
  async recordOnPaper({ learnerId, guardianId, decisions, file }) {
    await tick();
    if (!file) fail("invalid", "Upload the signed slip first.");
    const s = read();
    if (
      !s.links.some(
        (x) => x.learnerId === learnerId && x.guardianId === guardianId,
      )
    )
      fail("invalid", "This guardian is not linked to this learner.");
    // Answer an open request for this guardian and child, if there is one.
    const open = s.requests.find(
      (x) =>
        x.learnerId === learnerId &&
        x.guardianId === guardianId &&
        (x.status === "sent" || x.status === "failed"),
    );
    record(s, { learnerId, guardianId }, decisions, "staff", open);
    set({ ...s });
  },
};

// ------------------------------------------------------------------ Hooks

export const useDemoConsent = () => consentData(useStore());
export const useDemoPurposes = () => useStore().purposes;
/** Active purposes, outside React (for the document drafts). */
export const demoActivePurposes = () => read().purposes.filter((p) => p.active);
const campaignCache = new WeakMap<State, Campaign[]>();
/** Guardians' full names, for the document drafts' personal-data check. */
export const demoGuardianNames = () => read().guardians.map((g) => g.name);
/** Campaigns and consent answers, for the demo audit trail (demo-audit.ts). */
export const demoConsentHistory = () => {
  const s = read();
  return {
    campaigns: s.campaigns.map((c) => ({ id: c._id, at: c._creationTime })),
    records: s.records.map((r) => ({
      id: `${r.learnerId}:${r.purposeId}:${r.guardianId}`,
      at: r.at,
      decision: r.decision,
      channel: r.channel,
    })),
  };
};
export const useDemoCampaigns = () => {
  const s = useStore();
  let c = campaignCache.get(s);
  if (!c) campaignCache.set(s, (c = campaigns(s)));
  return c;
};
export const useDemoCampaignStats = (id: Id<"consentCampaigns"> | null) => {
  const s = useStore();
  return id ? stats(s, id) : undefined;
};
export const useDemoLearner = (id: Id<"learners"> | null) => {
  const s = useStore();
  return id ? learnerDetail(s, id) : undefined;
};
export function useDemoFailures(
  campaignId: Id<"consentCampaigns"> | null,
): CampaignFailure[] {
  const s = useStore();
  return s.requests
    .filter((r) => r.campaignId === campaignId && r.status === "failed")
    .map((r) => {
      const l = s.learners.find((x) => x.id === r.learnerId)!;
      const g = s.guardians.find((x) => x.id === r.guardianId)!;
      return {
        requestId: r.id,
        learnerId: r.learnerId,
        guardianId: r.guardianId,
        child: displayName(l.firstName, l.lastInitial),
        className: l.className,
        guardian: g.name,
        phone: g.phone,
      };
    });
}

/** The simulated parents' phones: one thread per number, newest first. */
export function useDemoPhone() {
  const s = useStore();
  const phones = [...new Set(s.sms.map((m) => m.phone))];
  return phones
    .map((phone) => ({
      phone,
      name: s.guardians.find((g) => g.phone === phone)?.name ?? phone,
      messages: s.sms.filter((m) => m.phone === phone),
    }))
    .sort((a, b) => b.messages.at(-1)!.at - a.messages.at(-1)!.at);
}

export function demoReply(phone: string, body: string) {
  const s = read();
  receive(s, phone, body.slice(0, 480));
  set({ ...s });
}
