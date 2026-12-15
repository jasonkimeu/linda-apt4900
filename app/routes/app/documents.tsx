import { FileText, Sparkles } from "lucide-react";
import { PageHeader } from "~/components/shell/page-header";
import { documentStatus } from "~/components/documents/lib";
import { Badge } from "~/components/ui/badge";
import { Skeleton } from "~/components/ui/empty-state";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { useDocuments } from "~/lib/backend";

export const meta = () => [{ title: "Documents · Linda" }];

/** The policy studio (docs/ARCHITECTURE.md §6.3): drafts from the school's own records, approved by a person. */
export default function Documents() {
  const list = useDocuments();
  return (
    <>
      <PageHeader title="Documents" />
      <div className="mx-auto max-w-3xl space-y-5 px-4 pt-2 tablet:px-6 tablet:pt-6">
        <p className="flex gap-3 rounded-group bg-brand-tint px-4 py-3 text-[0.9375rem] text-pretty text-brand-ink">
          <Sparkles aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>
            Linda drafts each document from your inventory, suppliers and
            consent purposes, never from learners' or parents' details. A data
            lead or owner approves every version before it is published.
          </span>
        </p>
        {!list ? (
          <Skeleton className="h-48 w-full rounded-group" />
        ) : (
          <InsetGroup
            footer={
              list.ai
                ? "Drafted with Claude, then reviewed by you."
                : "Drafted from Kenyan legal templates and your records. AI drafting is not switched on for this deployment yet."
            }
          >
            {list.documents.map((d) => {
              // The list shows the short status; the document shows the rest.
              const st = documentStatus({ ...d, published: null });
              const live =
                d.published && d.latest?.id !== d.published.id
                  ? ` Version ${d.published.version} is live.`
                  : "";
              return (
                <InsetRow
                  key={d.kind}
                  icon={<FileText className="size-4" aria-hidden />}
                  label={d.title}
                  subtitle={d.hint + live}
                  accessory={<Badge tone={st.tone}>{st.label}</Badge>}
                  to={`/app/documents/${d.kind}`}
                />
              );
            })}
          </InsetGroup>
        )}
      </div>
    </>
  );
}
