/**
 * The contract between the staff app's screens and its data. Two adapters
 * implement it with identical shapes: live (Convex) and demo (in memory).
 * Shapes come straight from the Convex functions, so the two cannot drift.
 */
import type {
  FunctionArgs,
  FunctionReference,
  FunctionReturnType,
} from "convex/server";
import type { api } from "../../../convex/_generated/api";

export type SchoolInfo = FunctionReturnType<typeof api.schools.get>;
export type MySchool = FunctionReturnType<typeof api.schools.mine>[number];
export type Inventory = FunctionReturnType<typeof api.inventory.all>;
export type Activity = Inventory["activities"][number];
export type Supplier = Inventory["suppliers"][number];
export type Measure = Inventory["measures"][number];
export type Readiness = FunctionReturnType<typeof api.readiness.get>;
export type RegistrationPack = FunctionReturnType<typeof api.readiness.pack>;
export type Member = FunctionReturnType<typeof api.members.list>[number];
export type ConsentData = FunctionReturnType<typeof api.learners.list>;
export type LearnerRow = ConsentData["learners"][number];
export type Purpose = FunctionReturnType<typeof api.purposes.list>[number];
export type Campaign = FunctionReturnType<typeof api.campaigns.list>[number];
export type CampaignStats = FunctionReturnType<typeof api.campaigns.stats>;
export type LearnerDetail = FunctionReturnType<typeof api.learners.get>;
export type CampaignFailure = FunctionReturnType<
  typeof api.campaigns.failures
>[number];
export type ImportResult = FunctionReturnType<typeof api.learners.importRoster>;
export type DocumentsList = FunctionReturnType<typeof api.documents.list>;
export type DocumentDetail = FunctionReturnType<typeof api.documents.get>;
export type DocumentKind = DocumentDetail["kind"];

export type DocumentActions = {
  /** Drafts from the school's records (AI when configured, otherwise the legal template). */
  /** `fallback` says why an AI draft was replaced by the template. */
  draft: (a: {
    kind: DocumentKind;
  }) => Promise<{ versionId: DocumentVersionId; fallback?: string }>;
  edit: (a: { kind: DocumentKind; body: string }) => Promise<DocumentVersionId>;
  approve: (a: { versionId: DocumentVersionId }) => Promise<unknown>;
  publish: (a: { versionId: DocumentVersionId }) => Promise<unknown>;
};
type DocumentVersionId = NonNullable<DocumentDetail["latest"]>["id"];

/** Arguments of a school function without the school id, which the adapter supplies. */
type Args<F extends FunctionReference<"mutation">> = Omit<
  FunctionArgs<F>,
  "schoolId"
>;

export type Actions = {
  updateProfile: (
    a: Args<typeof api.schools.updateProfile>,
  ) => Promise<unknown>;
  setDataLead: (a: Args<typeof api.schools.setDataLead>) => Promise<unknown>;
  setRegistration: (
    a: Args<typeof api.schools.setRegistration>,
  ) => Promise<unknown>;
  setTrustPublished: (
    a: Args<typeof api.schools.setTrustPublished>,
  ) => Promise<unknown>;
  addTemplates: (
    a: Args<typeof api.inventory.addTemplates>,
  ) => Promise<unknown>;
  createActivity: (
    a: Args<typeof api.inventory.createActivity>,
  ) => Promise<unknown>;
  updateActivity: (
    a: Args<typeof api.inventory.updateActivity>,
  ) => Promise<unknown>;
  removeActivity: (
    a: Args<typeof api.inventory.removeActivity>,
  ) => Promise<unknown>;
  createSupplier: (
    a: Args<typeof api.inventory.createSupplier>,
  ) => Promise<unknown>;
  updateSupplier: (
    a: Args<typeof api.inventory.updateSupplier>,
  ) => Promise<unknown>;
  removeSupplier: (
    a: Args<typeof api.inventory.removeSupplier>,
  ) => Promise<unknown>;
  saveMeasure: (a: Args<typeof api.inventory.saveMeasure>) => Promise<unknown>;
  removeMeasure: (
    a: Args<typeof api.inventory.removeMeasure>,
  ) => Promise<unknown>;
  invite: (a: Args<typeof api.members.invite>) => Promise<unknown>;
  updateRole: (a: Args<typeof api.members.updateRole>) => Promise<unknown>;
  removeMember: (a: Args<typeof api.members.remove>) => Promise<unknown>;
};

export type ConsentActions = {
  importRoster: (
    a: Args<typeof api.learners.importRoster>,
  ) => Promise<ImportResult>;
  markLeft: (a: Args<typeof api.learners.markLeft>) => Promise<unknown>;
  addPurposeTemplates: (
    a: Args<typeof api.purposes.addTemplates>,
  ) => Promise<unknown>;
  savePurpose: (a: Args<typeof api.purposes.save>) => Promise<unknown>;
  setPurposeActive: (
    a: Args<typeof api.purposes.setActive>,
  ) => Promise<unknown>;
  createCampaign: (
    a: Args<typeof api.campaigns.create>,
  ) => Promise<FunctionReturnType<typeof api.campaigns.create>>;
  launchCampaign: (a: Args<typeof api.campaigns.launch>) => Promise<unknown>;
  discardCampaign: (a: Args<typeof api.campaigns.discard>) => Promise<unknown>;
  /** Uploads the scan of the signed slip, then records the decisions. */
  recordOnPaper: (
    a: Omit<Args<typeof api.consent.recordOnPaper>, "evidenceFileId"> & {
      file: File;
    },
  ) => Promise<unknown>;
};

export type Incidents = FunctionReturnType<typeof api.incidents.list>;
export type Breach = Incidents["breaches"][number];
export type DataRequest = Incidents["requests"][number];

type IncidentMutation =
  | "logBreach"
  | "recordOdpcNotice"
  | "recordSubjectsNotified"
  | "closeBreach"
  | "logRequest"
  | "closeRequest";
export type IncidentActions = {
  [K in IncidentMutation]: (
    a: Omit<FunctionArgs<(typeof api.incidents)[K]>, "schoolId">,
  ) => Promise<unknown>;
};

/** The result of verifying the audit chain; the demo can show a tampered event. */
export type AuditVerdict = FunctionReturnType<typeof api.audit.verify> & {
  tampered?: { seq: number; action: string };
};

export type BillingStatus = FunctionReturnType<typeof api.billing.status>;
export type BillingActions = {
  pay: (
    a: Omit<FunctionArgs<typeof api.billing.pay>, "schoolId">,
  ) => Promise<unknown>;
};

export type CreateSchoolArgs = FunctionArgs<typeof api.schools.create>;

/** `undefined` while loading, as Convex's useQuery does. */
export type Backend = {
  /** Which school the app is showing; "none" sends the user to setup. */
  useSchoolState: () =>
    | { status: "loading" }
    | { status: "none" }
    | { status: "ready"; info: SchoolInfo; schools: MySchool[] };
  useSelectSchool: () => (schoolId: MySchool["schoolId"]) => void;
  useCreateSchool: () => (a: CreateSchoolArgs) => Promise<unknown>;
  useInventory: () => Inventory | undefined;
  useReadiness: () => Readiness | undefined;
  usePack: () => RegistrationPack | undefined;
  useMembers: () => Member[] | undefined;
  useActions: () => Actions;
  useConsent: () => ConsentData | undefined;
  usePurposes: () => Purpose[] | undefined;
  useCampaigns: () => Campaign[] | undefined;
  useCampaignStats: (
    campaignId: Campaign["_id"] | null,
  ) => CampaignStats | undefined;
  /** One learner's guardians (names, and phones for data leads and owners). */
  useLearner: (learnerId: LearnerRow["id"] | null) => LearnerDetail | undefined;
  /** Requests whose SMS could not be delivered: collect a paper slip. */
  useFailures: (
    campaignId: Campaign["_id"] | null,
  ) => CampaignFailure[] | undefined;
  useConsentActions: () => ConsentActions;
  useDocuments: () => DocumentsList | undefined;
  useDocument: (kind: DocumentKind) => DocumentDetail | undefined;
  useDocumentActions: () => DocumentActions;
  /** Breaches and parents' requests, with the school's contact details. */
  useIncidents: () => Incidents | undefined;
  useIncidentActions: () => IncidentActions;
  /** Re-verifies the school's audit chain (owners); `tamper` exists in the demo only. */
  useVerifyAudit: () => (tamper?: boolean) => Promise<AuditVerdict>;
  /** Plan, payments and whether M-Pesa is simulated. */
  useBilling: () => BillingStatus | undefined;
  useBillingActions: () => BillingActions;
};
