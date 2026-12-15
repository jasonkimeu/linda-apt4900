import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Chips } from "~/components/ui/chips";
import { ConfirmButton } from "~/components/ui/confirm";
import { Skeleton } from "~/components/ui/empty-state";
import { Field, Input } from "~/components/ui/field";
import { FormError } from "~/components/ui/form-error";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import {
  useCampaignStats,
  useConsentActions,
  useFailures,
  useSchoolState,
  type Campaign,
  type CampaignFailure,
  type ConsentData,
  type Purpose,
} from "~/lib/backend";
import { useRun } from "~/lib/backend/use-run";
import { MAX_PURPOSES_PER_CAMPAIGN } from "../../../convex/lib/purposes";
import { requestMessage, segments } from "../../../convex/lib/sms";
import { campaignStatus, shortDate, useCanManageConsent } from "./lib";

/** The SMS a parent receives, as an iOS message bubble with its segment count. */
function SmsPreview({ titles }: { titles: string[] }) {
  const state = useSchoolState();
  const school =
    state.status === "ready" ? state.info.school.name : "Your school";
  const body = requestMessage({
    school,
    child: "Amani W.",
    ref: "7KQ4MX",
    purposes: titles.length ? titles : ["..."],
    link: "https://linda.jasonkimeu.workers.dev/c/AbCdEfGhIjKlMnOpQrStUv",
  });
  const n = segments(body);
  return (
    <figure className="space-y-2">
      <figcaption className="text-sm font-medium text-ink">
        What parents receive
      </figcaption>
      <div className="max-w-[85%] rounded-[18px] rounded-bl-[6px] bg-surface-2 px-3.5 py-2.5 text-[0.9375rem] text-pretty break-words text-ink">
        {body}
      </div>
      <p className="text-xs text-muted">
        Example for one child. {n} SMS {n === 1 ? "segment" : "segments"} per
        guardian. Only the first name and last initial are sent.
      </p>
    </figure>
  );
}

export function CampaignForm({
  purposes,
  data,
  close,
}: {
  purposes: Purpose[];
  data: ConsentData;
  close: () => void;
}) {
  const { createCampaign, launchCampaign } = useConsentActions();
  const { pending, error, run } = useRun(close);
  const active = purposes.filter((p) => p.active);
  const classes = [...new Set(data.learners.map((l) => l.className))];
  const [title, setTitle] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [inClasses, setInClasses] = useState<string[]>([]);
  const tooMany = chosen.length > MAX_PURPOSES_PER_CAMPAIGN;
  const reach = data.learners
    .filter((l) => inClasses.length === 0 || inClasses.includes(l.className))
    .reduce((n, l) => n + l.guardianCount, 0);
  const ready = chosen.length > 0 && !tooMany && title.trim().length >= 3;

  // Created once: if sending fails, trying again sends the same draft.
  const [draftId, setDraftId] = useState<Campaign["_id"]>();
  const save = (send: boolean) => (e?: FormEvent) => {
    e?.preventDefault();
    void run(async () => {
      let campaignId = draftId;
      if (!campaignId) {
        campaignId = await createCampaign({
          title,
          purposeIds: active
            .filter((p) => chosen.includes(p._id))
            .map((p) => p._id),
          classes: inClasses,
        });
        setDraftId(campaignId);
      }
      if (send) await launchCampaign({ campaignId });
    });
  };

  return (
    <form onSubmit={save(true)} className="space-y-5">
      {draftId && (
        <p
          role="status"
          className="rounded-control bg-amber-tint px-3 py-2 text-sm text-ink-2"
        >
          Saved as a draft. Send again, or close this sheet and open the draft
          to change it.
        </p>
      )}
      <fieldset disabled={!!draftId} className="space-y-5">
        <Field
          label="Name"
          hint="For your records, for example “Term 1 photos”. Parents don't see it."
        >
          {(ids) => (
            <Input
              {...ids}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          )}
        </Field>
        <Chips
          legend={`What to ask (up to ${MAX_PURPOSES_PER_CAMPAIGN})`}
          options={active.map((p) => ({
            value: p._id as string,
            label: p.title,
          }))}
          value={chosen}
          onChange={setChosen}
          error={
            tooMany
              ? `Choose at most ${MAX_PURPOSES_PER_CAMPAIGN}, so the SMS stays short.`
              : undefined
          }
        />
        <Chips
          legend="Classes"
          hint="Leave empty to ask every class."
          options={classes.map((c) => ({ value: c, label: c }))}
          value={inClasses}
          onChange={setInClasses}
        />
      </fieldset>
      <SmsPreview
        titles={active
          .filter((p) => chosen.includes(p._id))
          .map((p) => p.title)}
      />
      <p className="text-[0.9375rem] text-ink-2">
        Sends <strong className="text-ink">{reach}</strong> SMS, one per child
        for each guardian. Reminders follow on day 3 and day 7, never between 8
        pm and 8 am.
      </p>
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-2 tablet:flex-row tablet:justify-between">
        <Button
          type="button"
          variant="ghost"
          disabled={pending || !ready}
          onClick={() => save(false)()}
        >
          Save as draft
        </Button>
        <Button
          type="submit"
          size="lg"
          loading={pending}
          disabled={!ready || reach === 0}
        >
          <Send aria-hidden className="size-4" />
          Send to parents
        </Button>
      </div>
    </form>
  );
}

/** A campaign's results per purpose, failed deliveries, and sending a draft. */
export function CampaignDetail({
  campaign,
  purposes,
  close,
  onPaperSlip,
}: {
  campaign: Campaign;
  purposes: Purpose[];
  close: () => void;
  onPaperSlip: (learnerId: CampaignFailure["learnerId"]) => void;
}) {
  const canManage = useCanManageConsent();
  const { launchCampaign, discardCampaign } = useConsentActions();
  const { pending, error, run } = useRun(close);
  const sent = campaign.status !== "draft";
  const stats = useCampaignStats(sent ? campaign._id : null);
  const failures = useFailures(sent && canManage ? campaign._id : null);
  const title = (id: string) =>
    purposes.find((p) => p._id === id)?.title ?? "Purpose";
  const c = campaign.counts;
  return (
    <div className="space-y-6">
      <p className="text-[0.9375rem] text-ink-2">
        {campaign.sentAt
          ? `Sent ${shortDate(campaign.sentAt)}`
          : "Not sent yet"}
        {campaign.closesAt && ` · closes ${shortDate(campaign.closesAt)}`}
        {campaign.classes.length > 0
          ? ` · ${campaign.classes.join(", ")}`
          : " · every class"}
      </p>
      {sent ? (
        <>
          {c && (
            <p className="text-[0.9375rem] text-ink" aria-live="polite">
              <strong>{c.answered}</strong> of {c.requests} guardians answered
              {c.failed > 0 && `, ${c.failed} could not be reached`}.
            </p>
          )}
          {!stats ? (
            <Skeleton className="h-24 w-full rounded-card" />
          ) : (
            stats.map((p) => (
              <div key={p.purposeId} className="space-y-2">
                <p className="text-sm font-medium text-ink">
                  {title(p.purposeId)}
                </p>
                <div
                  className="flex h-2.5 overflow-hidden rounded-full bg-surface-2"
                  aria-hidden
                >
                  <span
                    className="bg-brand transition-[width] duration-(--dur-3)"
                    style={{
                      width: `${(p.granted / Math.max(1, p.total)) * 100}%`,
                    }}
                  />
                  <span
                    className="bg-red transition-[width] duration-(--dur-3)"
                    style={{
                      width: `${(p.refused / Math.max(1, p.total)) * 100}%`,
                    }}
                  />
                </div>
                <p className="text-xs text-muted tabular-nums">
                  {p.granted} yes · {p.refused} no · {p.pending} waiting, of{" "}
                  {p.total} learners
                </p>
              </div>
            ))
          )}
          {failures && failures.length > 0 && (
            <InsetGroup
              header="Guardians the SMS did not reach: collect a paper slip"
              footer="Linda retried once. Send a slip home with the learner and record it here."
            >
              {failures.map((f) => (
                <InsetRow
                  key={f.requestId}
                  label={`${f.child} · ${f.className}`}
                  subtitle={`${f.guardian}${f.phone ? ` · ${f.phone}` : ""}`}
                  onPress={() => onPaperSlip(f.learnerId)}
                />
              ))}
            </InsetGroup>
          )}
        </>
      ) : (
        <>
          <InsetGroup header="Asks about">
            {campaign.purposeIds.map((id) => (
              <InsetRow key={id} label={title(id)} />
            ))}
          </InsetGroup>
          <SmsPreview titles={campaign.purposeIds.map(title)} />
          {campaign.auto && (
            <p className="text-sm text-ink-2">
              Linda drafted this because some answers lapse within 30 days or
              the wording changed since parents agreed. Nothing is sent until
              you send it.
            </p>
          )}
          <FormError message={error} />
          {canManage && (
            <div className="flex flex-col-reverse gap-2 tablet:flex-row tablet:justify-between">
              <ConfirmButton
                title="Discard this draft?"
                description="The draft is deleted. Nothing was sent to parents."
                confirmLabel="Discard draft"
                onConfirm={() =>
                  run(() => discardCampaign({ campaignId: campaign._id }))
                }
              >
                Discard
              </ConfirmButton>
              <Button
                size="lg"
                loading={pending}
                onClick={() =>
                  void run(() => launchCampaign({ campaignId: campaign._id }))
                }
              >
                <Send aria-hidden className="size-4" />
                Send to parents
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function CampaignList({
  campaigns,
  onOpen,
}: {
  campaigns: Campaign[];
  onOpen: (c: Campaign) => void;
}) {
  if (campaigns.length === 0) return null;
  return (
    <InsetGroup header="Campaigns">
      {campaigns.map((c) => {
        const st = campaignStatus(c);
        return (
          <InsetRow
            key={c._id}
            label={c.title}
            subtitle={
              c.counts && c.status !== "draft"
                ? `${c.counts.answered} of ${c.counts.requests} answered${c.counts.failed ? ` · ${c.counts.failed} paper slips needed` : ""}`
                : `${c.purposeIds.length} ${c.purposeIds.length === 1 ? "purpose" : "purposes"} · not sent`
            }
            accessory={<Badge tone={st.tone}>{st.label}</Badge>}
            onPress={() => onOpen(c)}
          />
        );
      })}
    </InsetGroup>
  );
}
