import { useState } from "react";
import { BreachesPanel } from "~/components/incidents/breaches";
import { RequestsPanel } from "~/components/incidents/requests";
import { PageHeader } from "~/components/shell/page-header";
import { Skeleton } from "~/components/ui/empty-state";
import { Segmented } from "~/components/ui/segmented";
import { useIncidents, useSchoolState } from "~/lib/backend";
import { ROLE_RANK } from "../../../convex/lib/inventory";

export const meta = () => [{ title: "Incidents · Linda" }];

/** Breaches and parents' requests (docs/ARCHITECTURE.md §6.4, §6.5). */
export default function Incidents() {
  const data = useIncidents();
  const state = useSchoolState();
  const rank = state.status === "ready" ? ROLE_RANK[state.info.me.role] : 0;
  const [tab, setTab] = useState<"breaches" | "requests">("breaches");
  const openBreaches = data?.breaches.filter((b) => b.status === "open").length;
  const openRequests = data?.requests.filter((r) => r.status === "open").length;
  const count = (n?: number) => (n ? ` (${n})` : "");

  return (
    <>
      <PageHeader title="Incidents" />
      <div className="mx-auto max-w-3xl space-y-6 px-4 pt-2 pb-8 tablet:px-6 tablet:pt-6">
        {data && !data.enabled && (
          <p className="rounded-group bg-amber-tint px-4 py-3 text-[0.9375rem] text-pretty text-ink">
            Breach and request logging opens once Linda's Kenyan hosting is
            live, because these records hold personal data. Until then, try it
            in the demo.
          </p>
        )}
        <Segmented
          kind="tabs"
          panelId="incidents-panel"
          label="Incident type"
          options={[
            { value: "breaches", label: `Breaches${count(openBreaches)}` },
            { value: "requests", label: `Requests${count(openRequests)}` },
          ]}
          value={tab}
          onChange={setTab}
        />
        <div
          id="incidents-panel"
          role="tabpanel"
          aria-labelledby={`incidents-panel-${tab}`}
        >
          {!data ? (
            <Skeleton className="h-72 w-full rounded-group" />
          ) : tab === "breaches" ? (
            <BreachesPanel
              data={data}
              canLog={rank >= ROLE_RANK.staff}
              canManage={rank >= ROLE_RANK.data_lead}
            />
          ) : (
            <RequestsPanel
              data={data}
              canLog={rank >= ROLE_RANK.staff}
              canManage={rank >= ROLE_RANK.data_lead}
            />
          )}
        </div>
      </div>
    </>
  );
}
