/**
 * Demo policy studio: drafts come from the same legal templates the server
 * uses when no AI key is set, built from the demo school's records. The
 * workflow (draft, edit, approve, publish, versions) matches the server.
 */
import { useSyncExternalStore } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { fail, text } from "../../../convex/lib/auth";
import {
  buildSnapshot,
  contactsFrom,
  DOCUMENT_HINTS,
  DOCUMENT_KINDS,
  DOCUMENT_TITLES,
  fillContacts,
  MISSING_CONTACT,
  personalDataIn,
  stripHtml,
  templateDraft,
  type DocumentKind,
  type Snapshot,
} from "../../../convex/lib/policies";
import { demoRecords } from "./demo";
import { demoActivePurposes, demoGuardianNames } from "./demo-consent";
import type { DocumentActions, DocumentDetail, DocumentsList } from "./types";

type Version = {
  id: Id<"documentVersions">;
  kind: DocumentKind;
  version: number;
  body: string;
  source: "ai" | "template" | "human";
  status: "draft" | "approved" | "published" | "superseded";
  createdAt: number;
  approvedAt?: number;
  publishedAt?: number;
};

let versions: Version[] = [];
let n = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
let snapshotVersion = 0;
const changed = () => {
  snapshotVersion++;
  for (const l of listeners) l();
};
const useVersion = () =>
  useSyncExternalStore(
    subscribe,
    () => snapshotVersion,
    () => snapshotVersion,
  );
const tick = () => new Promise<void>((r) => setTimeout(r, 400));

const of = (kind: DocumentKind) =>
  versions.filter((v) => v.kind === kind).sort((a, b) => b.version - a.version);
const summary = (v: Version | undefined) =>
  v
    ? {
        id: v.id,
        version: v.version,
        status: v.status,
        source: v.source,
        createdAt: v.createdAt,
        approvedAt: v.approvedAt,
        publishedAt: v.publishedAt,
      }
    : null;

function snapshot(): {
  snapshot: Snapshot;
  names: string[];
  contacts: Parameters<typeof fillContacts>[1];
} {
  const s = demoRecords();
  const lead = s.members.find((m) => m.id === s.school.dataLeadId);
  return {
    snapshot: buildSnapshot({
      school: s.school,
      activities: s.activities,
      purposes: demoActivePurposes(),
      suppliers: s.suppliers,
    }),
    names: [...s.members.map((m) => m.name), ...demoGuardianNames()],
    contacts: contactsFrom(s.school, lead?.name),
  };
}

function add(kind: DocumentKind, body: string, source: Version["source"]) {
  const last = of(kind)[0];
  if (last?.body === body)
    fail(
      "conflict",
      source === "human"
        ? "Nothing has changed since the latest version."
        : "Your records have not changed since the latest version, so the draft would be the same.",
    );
  const v: Version = {
    id: `demo_documentVersions_${++n}` as Id<"documentVersions">,
    kind,
    version: (last?.version ?? 0) + 1,
    body,
    source,
    status: "draft",
    createdAt: Date.now(),
  };
  versions = [
    ...versions.map((x) =>
      x.id === last?.id && x.status === "draft"
        ? { ...x, status: "superseded" as const }
        : x,
    ),
    v,
  ];
  changed();
  return v.id;
}

const find = (id: Id<"documentVersions">) => {
  const v = versions.find((x) => x.id === id);
  if (!v) fail("not_found");
  return v;
};

export const documentActions: DocumentActions = {
  async draft({ kind }) {
    await tick();
    const { snapshot: snap, names, contacts } = snapshot();
    if (snap.activities.length === 0)
      fail(
        "invalid",
        "Add what your school does with personal data in Inventory first: the documents are built from it.",
      );
    const personal = personalDataIn(snap, names);
    if (personal.length > 0)
      fail(
        "invalid",
        `Some records look like they contain a name, phone number, email or ID number, which is never sent for drafting: ${personal.slice(0, 3).join("; ")}. Edit them in Inventory or Consent first.`,
      );
    return {
      versionId: add(
        kind,
        fillContacts(templateDraft(kind, snap), contacts),
        "template",
      ),
    };
  },
  async edit({ kind, body }) {
    await tick();
    return add(kind, stripHtml(text(body, 60_000, 20, true)), "human");
  },
  async approve({ versionId }) {
    await tick();
    const v = find(versionId);
    if (v.status !== "draft") fail("conflict", "Only a draft can be approved.");
    if (of(v.kind)[0]?.id !== v.id)
      fail("conflict", "A newer version exists. Review that one.");
    if (v.body.includes(MISSING_CONTACT))
      fail(
        "invalid",
        "Some contact details are missing. Add them in Settings, then redraft.",
      );
    // An earlier approval that was never published no longer applies.
    versions = versions.map((x) =>
      x.id === v.id
        ? { ...x, status: "approved", approvedAt: Date.now() }
        : x.kind === v.kind && x.status === "approved"
          ? { ...x, status: "superseded" }
          : x,
    );
    changed();
  },
  async publish({ versionId }) {
    await tick();
    const v = find(versionId);
    if (v.status !== "approved")
      fail("conflict", "Approve this version before publishing it.");
    versions = versions.map((x) =>
      x.id === v.id
        ? { ...x, status: "published", publishedAt: Date.now() }
        : x.kind === v.kind && x.status === "published"
          ? { ...x, status: "superseded" }
          : x,
    );
    changed();
  },
};

export function useDemoDocuments(): DocumentsList {
  useVersion();
  return {
    ai: false,
    documents: DOCUMENT_KINDS.map((kind) => ({
      kind,
      title: DOCUMENT_TITLES[kind],
      hint: DOCUMENT_HINTS[kind],
      latest: summary(of(kind)[0]),
      published: summary(of(kind).find((v) => v.status === "published")),
    })),
  };
}

export function useDemoDocument(kind: DocumentKind): DocumentDetail {
  useVersion();
  const all = of(kind);
  const withBody = (v: Version | undefined) =>
    v ? { ...summary(v)!, body: v.body, model: undefined } : null;
  return {
    kind,
    title: DOCUMENT_TITLES[kind],
    versions: all.map((v) => summary(v)!),
    latest: withBody(all[0]),
    published: withBody(all.find((v) => v.status === "published")),
  };
}

/** Every version, for the demo audit trail (demo-audit.ts). */
export const demoDocumentHistory = () =>
  versions.map((v) => ({
    id: v.id,
    createdAt: v.createdAt,
    approvedAt: v.approvedAt,
    publishedAt: v.publishedAt,
  }));

/** The published privacy notice, for the demo Parent Trust page. */
export function useDemoPublishedNotice() {
  useVersion();
  const v = versions.find(
    (x) => x.kind === "privacy_notice" && x.status === "published",
  );
  return v
    ? { version: v.version, publishedAt: v.publishedAt, body: v.body }
    : null;
}

/** For readiness: an approved or published privacy notice. */
export function useDemoPrivacyApproved(): boolean {
  useVersion();
  return versions.some(
    (v) =>
      v.kind === "privacy_notice" &&
      (v.status === "approved" || v.status === "published"),
  );
}
