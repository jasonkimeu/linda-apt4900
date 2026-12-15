import { useAction, useMutation, useQuery } from "convex/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type {
  Actions,
  Backend,
  BillingActions,
  ConsentActions,
  DocumentActions,
  IncidentActions,
} from "./types";

const STORAGE_KEY = "linda.school";

type Selection = {
  schoolId: Id<"schools"> | null;
  /** False until pending invitations have been accepted (or found to be none). */
  invitesChecked: boolean;
  select: (id: Id<"schools">) => void;
};

const SelectionContext = createContext<Selection | null>(null);

function readStored(): Id<"schools"> | null {
  try {
    return (localStorage.getItem(STORAGE_KEY) as Id<"schools"> | null) ?? null;
  } catch {
    return null;
  }
}

/**
 * Remembers which school the signed-in person is working in (people who
 * belong to several schools switch between them). Accepts pending email
 * invitations once per session, before anything decides the person has no
 * school. Rendered only once Convex is authenticated (routes/app/layout.tsx).
 */
export function SchoolProvider({ children }: { children: ReactNode }) {
  const [schoolId, setSchoolId] = useState<Id<"schools"> | null>(readStored);
  const [invitesChecked, setInvitesChecked] = useState(false);
  const accept = useMutation(api.members.acceptInvites);
  useEffect(() => {
    // A failure here only delays joining until the next visit; the app still loads.
    accept()
      .catch(() => {})
      .finally(() => setInvitesChecked(true));
  }, [accept]);
  const select = useCallback((id: Id<"schools">) => {
    setSchoolId(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Private browsing: the choice lasts for this page only.
    }
  }, []);
  const value = useMemo(
    () => ({ schoolId, invitesChecked, select }),
    [schoolId, invitesChecked, select],
  );
  return (
    <SelectionContext.Provider value={value}>
      {children}
    </SelectionContext.Provider>
  );
}

function useSelection(): Selection {
  const ctx = useContext(SelectionContext);
  if (!ctx) throw new Error("Live backend hooks need <SchoolProvider>.");
  return ctx;
}

/**
 * The selected school, falling back to the first one the person belongs to.
 * Convex resolves a mutation only after its writes reach the client's
 * queries, so a school created by setup is already in `schools.mine`.
 */
function useSchoolId(): Id<"schools"> | undefined {
  const { schoolId } = useSelection();
  const mine = useQuery(api.schools.mine);
  if (!mine || mine.length === 0) return undefined;
  return (
    mine.find((s) => s.schoolId === schoolId)?.schoolId ?? mine[0]!.schoolId
  );
}

function useSchoolArgs() {
  const schoolId = useSchoolId();
  return schoolId ? { schoolId } : "skip";
}

export const live: Backend = {
  useSchoolState() {
    const { invitesChecked } = useSelection();
    const mine = useQuery(api.schools.mine);
    const schoolId = useSchoolId();
    const fresh = useQuery(api.schools.get, schoolId ? { schoolId } : "skip");
    const last = useRef(fresh);
    if (fresh) last.current = fresh;
    if (!invitesChecked || mine === undefined) return { status: "loading" };
    if (mine.length === 0) return { status: "none" };
    // While a newly selected school loads, keep showing the previous one.
    const info = fresh ?? last.current;
    if (!info) return { status: "loading" };
    return { status: "ready", info, schools: mine };
  },
  useSelectSchool() {
    const { select } = useSelection();
    return (id) => select(id);
  },
  useCreateSchool() {
    const create = useMutation(api.schools.create);
    const { select } = useSelection();
    return async (a) => select(await create(a));
  },
  useInventory: () => useQuery(api.inventory.all, useSchoolArgs()),
  useReadiness: () => useQuery(api.readiness.get, useSchoolArgs()),
  usePack: () => useQuery(api.readiness.pack, useSchoolArgs()),
  useMembers: () => useQuery(api.members.list, useSchoolArgs()),
  useConsent: () => useQuery(api.learners.list, useSchoolArgs()),
  usePurposes: () => useQuery(api.purposes.list, useSchoolArgs()),
  useCampaigns: () => useQuery(api.campaigns.list, useSchoolArgs()),
  useCampaignStats(campaignId) {
    const schoolId = useSchoolId();
    return useQuery(
      api.campaigns.stats,
      schoolId && campaignId ? { schoolId, campaignId } : "skip",
    );
  },
  useLearner(learnerId) {
    const schoolId = useSchoolId();
    return useQuery(
      api.learners.get,
      schoolId && learnerId ? { schoolId, learnerId } : "skip",
    );
  },
  useFailures(campaignId) {
    const schoolId = useSchoolId();
    return useQuery(
      api.campaigns.failures,
      schoolId && campaignId ? { schoolId, campaignId } : "skip",
    );
  },
  useDocuments: () => useQuery(api.documents.list, useSchoolArgs()),
  useDocument(kind) {
    const schoolId = useSchoolId();
    return useQuery(api.documents.get, schoolId ? { schoolId, kind } : "skip");
  },
  useDocumentActions(): DocumentActions {
    const schoolId = useSchoolId();
    const m = {
      draft: useAction(api.documents.draft),
      edit: useMutation(api.documents.edit),
      approve: useMutation(api.documents.approve),
      publish: useMutation(api.documents.publish),
    };
    const need = () => {
      if (!schoolId) throw new Error("No school selected.");
      return schoolId;
    };
    return {
      draft: (a) => m.draft({ ...a, schoolId: need() }),
      edit: (a) => m.edit({ ...a, schoolId: need() }),
      approve: (a) => m.approve({ ...a, schoolId: need() }),
      publish: (a) => m.publish({ ...a, schoolId: need() }),
    };
  },
  useConsentActions(): ConsentActions {
    const schoolId = useSchoolId();
    const m = {
      importRoster: useMutation(api.learners.importRoster),
      markLeft: useMutation(api.learners.markLeft),
      addPurposeTemplates: useMutation(api.purposes.addTemplates),
      savePurpose: useMutation(api.purposes.save),
      setPurposeActive: useMutation(api.purposes.setActive),
      createCampaign: useMutation(api.campaigns.create),
      launchCampaign: useMutation(api.campaigns.launch),
      discardCampaign: useMutation(api.campaigns.discard),
      uploadUrl: useMutation(api.consent.generateUploadUrl),
      recordOnPaper: useMutation(api.consent.recordOnPaper),
    };
    const need = () => {
      if (!schoolId) throw new Error("No school selected.");
      return schoolId;
    };
    return {
      importRoster: (a) => m.importRoster({ ...a, schoolId: need() }),
      markLeft: (a) => m.markLeft({ ...a, schoolId: need() }),
      addPurposeTemplates: (a) =>
        m.addPurposeTemplates({ ...a, schoolId: need() }),
      savePurpose: (a) => m.savePurpose({ ...a, schoolId: need() }),
      setPurposeActive: (a) => m.setPurposeActive({ ...a, schoolId: need() }),
      createCampaign: (a) => m.createCampaign({ ...a, schoolId: need() }),
      launchCampaign: (a) => m.launchCampaign({ ...a, schoolId: need() }),
      discardCampaign: (a) => m.discardCampaign({ ...a, schoolId: need() }),
      async recordOnPaper({ file, ...a }) {
        const schoolId = need();
        const url = await m.uploadUrl({ schoolId });
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        });
        if (!res.ok)
          throw new Error("The scan could not be uploaded. Try again.");
        const { storageId } = (await res.json()) as {
          storageId: Id<"_storage">;
        };
        return m.recordOnPaper({ ...a, schoolId, evidenceFileId: storageId });
      },
    };
  },
  useVerifyAudit() {
    const schoolId = useSchoolId();
    const verify = useAction(api.audit.verify);
    return () => {
      if (!schoolId) throw new Error("No school selected.");
      return verify({ schoolId });
    };
  },
  useBilling: () => useQuery(api.billing.status, useSchoolArgs()),
  useBillingActions(): BillingActions {
    const schoolId = useSchoolId();
    const pay = useAction(api.billing.pay);
    return {
      pay: (a) => {
        if (!schoolId) throw new Error("No school selected.");
        return pay({ ...a, schoolId });
      },
    };
  },
  useIncidents: () => useQuery(api.incidents.list, useSchoolArgs()),
  useIncidentActions(): IncidentActions {
    const schoolId = useSchoolId();
    const m = {
      logBreach: useMutation(api.incidents.logBreach),
      recordOdpcNotice: useMutation(api.incidents.recordOdpcNotice),
      recordSubjectsNotified: useMutation(api.incidents.recordSubjectsNotified),
      closeBreach: useMutation(api.incidents.closeBreach),
      logRequest: useMutation(api.incidents.logRequest),
      closeRequest: useMutation(api.incidents.closeRequest),
    };
    const need = () => {
      if (!schoolId) throw new Error("No school selected.");
      return schoolId;
    };
    return {
      logBreach: (a) => m.logBreach({ ...a, schoolId: need() }),
      recordOdpcNotice: (a) => m.recordOdpcNotice({ ...a, schoolId: need() }),
      recordSubjectsNotified: (a) =>
        m.recordSubjectsNotified({ ...a, schoolId: need() }),
      closeBreach: (a) => m.closeBreach({ ...a, schoolId: need() }),
      logRequest: (a) => m.logRequest({ ...a, schoolId: need() }),
      closeRequest: (a) => m.closeRequest({ ...a, schoolId: need() }),
    };
  },
  useActions(): Actions {
    const schoolId = useSchoolId();
    const m = {
      updateProfile: useMutation(api.schools.updateProfile),
      setDataLead: useMutation(api.schools.setDataLead),
      setRegistration: useMutation(api.schools.setRegistration),
      setTrustPublished: useMutation(api.schools.setTrustPublished),
      addTemplates: useMutation(api.inventory.addTemplates),
      createActivity: useMutation(api.inventory.createActivity),
      updateActivity: useMutation(api.inventory.updateActivity),
      removeActivity: useMutation(api.inventory.removeActivity),
      createSupplier: useMutation(api.inventory.createSupplier),
      updateSupplier: useMutation(api.inventory.updateSupplier),
      removeSupplier: useMutation(api.inventory.removeSupplier),
      saveMeasure: useMutation(api.inventory.saveMeasure),
      removeMeasure: useMutation(api.inventory.removeMeasure),
      invite: useMutation(api.members.invite),
      updateRole: useMutation(api.members.updateRole),
      removeMember: useMutation(api.members.remove),
    };
    const need = () => {
      if (!schoolId) throw new Error("No school selected.");
      return schoolId;
    };
    return {
      updateProfile: (a) => m.updateProfile({ ...a, schoolId: need() }),
      setDataLead: (a) => m.setDataLead({ ...a, schoolId: need() }),
      setRegistration: (a) => m.setRegistration({ ...a, schoolId: need() }),
      setTrustPublished: (a) => m.setTrustPublished({ ...a, schoolId: need() }),
      addTemplates: (a) => m.addTemplates({ ...a, schoolId: need() }),
      createActivity: (a) => m.createActivity({ ...a, schoolId: need() }),
      updateActivity: (a) => m.updateActivity({ ...a, schoolId: need() }),
      removeActivity: (a) => m.removeActivity({ ...a, schoolId: need() }),
      createSupplier: (a) => m.createSupplier({ ...a, schoolId: need() }),
      updateSupplier: (a) => m.updateSupplier({ ...a, schoolId: need() }),
      removeSupplier: (a) => m.removeSupplier({ ...a, schoolId: need() }),
      saveMeasure: (a) => m.saveMeasure({ ...a, schoolId: need() }),
      removeMeasure: (a) => m.removeMeasure({ ...a, schoolId: need() }),
      invite: (a) => m.invite({ ...a, schoolId: need() }),
      updateRole: (a) => m.updateRole({ ...a, schoolId: need() }),
      removeMember: (a) => m.removeMember({ ...a, schoolId: need() }),
    };
  },
};
