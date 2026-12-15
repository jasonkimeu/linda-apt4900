import {
  Boxes,
  ClipboardCheck,
  FileCheck2,
  LifeBuoy,
  Settings,
} from "lucide-react";
import { PageHeader } from "~/components/shell/page-header";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";

export const meta = () => [{ title: "More · Linda" }];

/** Phone-only overflow for sections that do not fit the five-tab bar. */
export default function More() {
  return (
    <>
      <PageHeader title="More" />
      <div className="mx-auto max-w-5xl space-y-6 px-4 pt-2 tablet:px-6 tablet:pt-6">
        <InsetGroup>
          <InsetRow
            icon={<FileCheck2 className="size-4" aria-hidden />}
            label="Evidence"
            to="/app/evidence"
          />
          <InsetRow
            icon={<Boxes className="size-4" aria-hidden />}
            label="Inventory"
            to="/app/inventory"
          />
          <InsetRow
            icon={<ClipboardCheck className="size-4" aria-hidden />}
            label="Registration"
            to="/app/registration"
          />
          <InsetRow
            icon={<Settings className="size-4" aria-hidden />}
            label="Settings"
            to="/app/settings"
          />
        </InsetGroup>
        <InsetGroup footer="Linda is a compliance workflow tool. It is not legal advice.">
          <InsetRow
            icon={<LifeBuoy className="size-4" aria-hidden />}
            label="Help and support"
            detail="Soon"
          />
        </InsetGroup>
      </div>
    </>
  );
}
