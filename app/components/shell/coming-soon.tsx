import { ChevronLeft } from "lucide-react";
import { type ReactNode } from "react";
import { Link } from "react-router";
import { EmptyState } from "~/components/ui/empty-state";
import { PageHeader } from "./page-header";

/** iOS "‹ Back" text button for phone headers (docs/DESIGN.md §5.1). */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="-ml-2 flex h-11 w-fit min-w-0 items-center gap-0.5 pr-2 text-[1.0625rem] text-brand print:hidden"
    >
      <ChevronLeft aria-hidden className="size-6 shrink-0" strokeWidth={2} />
      <span className="truncate">{label}</span>
    </Link>
  );
}

/** Placeholder screen for areas built in later milestones. */
export function ComingSoon({
  title,
  icon,
  description,
  back,
}: {
  title: string;
  icon: ReactNode;
  description: string;
  /** Phone back target for pages reached from "More". */
  back?: { to: string; label: string };
}) {
  return (
    <>
      <PageHeader
        title={title}
        leading={back && <BackLink to={back.to} label={back.label} />}
      />
      <div className="mx-auto max-w-5xl px-4 pt-2 tablet:px-6 tablet:pt-6">
        <EmptyState
          icon={icon}
          title={`${title} is on its way`}
          description={description}
        />
      </div>
    </>
  );
}
