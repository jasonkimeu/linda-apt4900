import { Plus, Smartphone } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import {
  CampaignDetail,
  CampaignForm,
  CampaignList,
} from "~/components/consent/campaigns";
import { DemoPhone } from "~/components/consent/demo-phone";
import {
  ImportForm,
  LearnerList,
  LearnerSheet,
} from "~/components/consent/learners";
import { useCanManageConsent } from "~/components/consent/lib";
import {
  PurposeForm,
  PurposeList,
  PurposeTemplates,
} from "~/components/consent/purposes";
import { PageHeader } from "~/components/shell/page-header";
import { Button } from "~/components/ui/button";
import { Card, CardDescription, CardTitle } from "~/components/ui/card";
import { EmptyState, Skeleton } from "~/components/ui/empty-state";
import { ProgressRing } from "~/components/ui/progress-ring";
import { Segmented } from "~/components/ui/segmented";
import { Sheet } from "~/components/ui/sheet";
import {
  useCampaigns,
  useConsent,
  usePurposes,
  type Campaign,
  type ConsentData,
  type LearnerRow,
  type Purpose,
} from "~/lib/backend";
import { IS_DEMO } from "~/lib/env";

export const meta = () => [{ title: "Consent · Linda" }];

type Tab = "overview" | "learners" | "purposes";
const TABS = [
  { value: "overview", label: "Overview" },
  { value: "learners", label: "Learners" },
  { value: "purposes", label: "Purposes" },
] as const;

type Open =
  | { kind: "campaign"; id: Campaign["_id"] }
  | { kind: "newCampaign" }
  | { kind: "learner"; id: LearnerRow["id"] }
  | { kind: "import" }
  | { kind: "purpose"; row?: Purpose }
  | { kind: "templates" }
  | { kind: "phone" };

/** Coverage per purpose: the share of learners with a "yes" on record. */
function Coverage({ data }: { data: ConsentData }) {
  const total = data.learners.length;
  return (
    <div className="grid gap-4 tablet:grid-cols-2 laptop:grid-cols-3">
      {data.purposes.map((p) => {
        const yes = data.learners.filter(
          (l) => l.consent[p.id] === "granted",
        ).length;
        const no = data.learners.filter(
          (l) => l.consent[p.id] === "refused",
        ).length;
        return (
          <Card key={p.id} className="flex items-center gap-4">
            <ProgressRing
              value={total ? yes / total : 0}
              size={88}
              stroke={8}
              label={`${p.title}: consent coverage`}
            />
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-[0.9375rem]">{p.title}</CardTitle>
              <CardDescription className="tabular-nums">
                {yes} yes · {no} no · {total - yes - no} waiting
              </CardDescription>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/**
 * The consent hub (docs/ARCHITECTURE.md §6.2): per-child, per-purpose
 * parental consent by SMS and link, with answers arriving live.
 */
export default function Consent() {
  const data = useConsent();
  const purposes = usePurposes();
  const campaigns = useCampaigns();
  const canManage = useCanManageConsent();
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = raw === "learners" || raw === "purposes" ? raw : "overview";
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);

  // Sheets read live rows by id, so answers arriving update them in place.
  const campaign =
    open?.kind === "campaign"
      ? campaigns?.find((c) => c._id === open.id)
      : undefined;
  const learner =
    open?.kind === "learner"
      ? data?.learners.find((l) => l.id === open.id)
      : undefined;

  const title: Record<Open["kind"], string> = {
    campaign: campaign?.title ?? "Campaign",
    newCampaign: "New consent campaign",
    learner: learner?.name ?? "Learner",
    import: "Import class list",
    purpose:
      open?.kind === "purpose" && open.row ? "Edit purpose" : "New purpose",
    templates: "Add purposes",
    phone: "Parents' phones (demo)",
  };

  let body: ReactNode;
  if (!data || !purposes || !campaigns)
    body = <Skeleton className="h-72 w-full rounded-card" />;
  else if (tab === "overview")
    body =
      data.learners.length === 0 || !purposes.some((p) => p.active) ? (
        <EmptyState
          title={
            campaigns.length > 0
              ? "No purpose is active"
              : "Two steps before your first campaign"
          }
          description={
            data.learners.length === 0
              ? "Import your class list, then choose what to ask parents."
              : "Choose what to ask parents: start from the Kenyan school templates, or restore an archived purpose."
          }
          action={
            canManage && (
              <Button
                onClick={() =>
                  setOpen(
                    data.learners.length === 0
                      ? { kind: "import" }
                      : { kind: "templates" },
                  )
                }
              >
                {data.learners.length === 0
                  ? "Import class list"
                  : "Add purposes"}
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-6">
          <Coverage data={data} />
          <CampaignList
            campaigns={campaigns}
            onOpen={(c) => setOpen({ kind: "campaign", id: c._id })}
          />
        </div>
      );
  else if (tab === "learners")
    body = (
      <LearnerList
        data={data}
        onOpen={(l) => setOpen({ kind: "learner", id: l.id })}
        onImport={() => setOpen({ kind: "import" })}
      />
    );
  else
    body = (
      <PurposeList
        purposes={purposes}
        onEdit={(row) => setOpen({ kind: "purpose", row })}
        onTemplates={() => setOpen({ kind: "templates" })}
      />
    );

  const ready =
    !!data &&
    !!purposes &&
    data.learners.length > 0 &&
    purposes.some((p) => p.active);

  return (
    <>
      <PageHeader
        title="Consent"
        actions={
          <>
            {IS_DEMO && (
              <Button
                variant="ghost"
                onClick={() => setOpen({ kind: "phone" })}
                aria-label="Parents' phones (demo)"
              >
                <Smartphone aria-hidden className="size-5" />
                <span className="hidden tablet:inline">Parents' phones</span>
              </Button>
            )}
            {canManage && ready && (
              <Button
                variant="ghost"
                onClick={() => setOpen({ kind: "newCampaign" })}
                aria-label="New consent campaign"
              >
                <Plus aria-hidden className="size-5" />
                <span className="hidden tablet:inline">New campaign</span>
              </Button>
            )}
          </>
        }
      />
      <div className="mx-auto max-w-5xl space-y-5 px-4 pt-2 tablet:px-6 tablet:pt-6">
        {IS_DEMO && (
          <p className="rounded-group bg-brand-tint px-4 py-3 text-[0.9375rem] text-pretty text-brand-ink">
            Demo: send a campaign, then open <strong>Parents' phones</strong> to
            see each SMS and reply as a parent would. Simulated parents answer
            within seconds.
          </p>
        )}
        <Segmented
          kind="tabs"
          panelId="consent-panel"
          label="Consent section"
          options={TABS}
          value={tab}
          onChange={(t) =>
            setParams(t === "overview" ? {} : { tab: t }, { replace: true })
          }
        />
        <div
          id="consent-panel"
          role="tabpanel"
          aria-labelledby={`consent-panel-${tab}`}
        >
          {body}
        </div>
      </div>

      <Sheet
        open={open !== null}
        onOpenChange={(o) => !o && close()}
        title={open ? title[open.kind] : ""}
      >
        {campaign && purposes && (
          <CampaignDetail
            key={campaign._id}
            campaign={campaign}
            purposes={purposes}
            close={close}
            onPaperSlip={(id) => {
              // A learner who has left is no longer in the list.
              if (data?.learners.some((l) => l.id === id))
                setOpen({ kind: "learner", id });
            }}
          />
        )}
        {open?.kind === "newCampaign" && purposes && data && (
          <CampaignForm purposes={purposes} data={data} close={close} />
        )}
        {learner && data && (
          <LearnerSheet
            key={learner.id}
            learner={learner}
            purposes={data.purposes}
            close={close}
          />
        )}
        {open?.kind === "import" && <ImportForm close={close} />}
        {open?.kind === "purpose" && (
          <PurposeForm
            key={open.row?._id ?? "new"}
            row={open.row}
            close={close}
          />
        )}
        {open?.kind === "templates" && purposes && (
          <PurposeTemplates have={purposes} close={close} />
        )}
        {open?.kind === "phone" && <DemoPhone />}
      </Sheet>
    </>
  );
}
