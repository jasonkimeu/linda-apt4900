import { Bell, FileText, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Logo } from "~/components/brand/logo";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardDescription, CardTitle } from "~/components/ui/card";
import { Countdown } from "~/components/ui/countdown";
import { EmptyState, Skeleton } from "~/components/ui/empty-state";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { ProgressRing } from "~/components/ui/progress-ring";
import { Sheet } from "~/components/ui/sheet";

export const meta = () => [
  { title: "Design system · Linda" },
  { name: "robots", content: "noindex" },
];

const COLOURS = [
  ["bg", "#FFFFFF"],
  ["surface", "#F7F7F5"],
  ["surface-2", "#EFEFEC"],
  ["ink", "#0A0A0B"],
  ["ink-2", "#3D3D42"],
  ["muted", "#6B6B73"],
  ["line", "#E7E7E4"],
  ["line-strong", "#8E8E93"],
  ["brand", "#0E6B4E"],
  ["brand-ink", "#08452F"],
  ["brand-tint", "#E9F4EF"],
  ["amber", "#B45309"],
  ["amber-tint", "#FDF3E7"],
  ["red", "#B42318"],
  ["red-tint", "#FDECEA"],
] as const;

const TYPE = [
  ["Display", "text-[3.5rem] leading-[1.05] font-semibold tracking-tight"],
  ["Title 1", "text-[2.125rem] leading-tight font-bold tracking-tight"],
  ["Title 2", "text-2xl font-semibold tracking-tight"],
  ["Headline", "text-lg font-semibold"],
  ["Body", "text-base"],
  ["Callout", "text-[0.9375rem]"],
  ["Footnote", "text-sm text-muted"],
  ["Caption", "text-xs text-muted"],
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-t border-line pt-8">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

/** Living reference for docs/DESIGN.md: tokens and M1 components. */
export default function DesignSystem() {
  const [value, setValue] = useState(0.64);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deadline] = useState(() => Date.now() + 22 * 3_600_000);

  return (
    <main className="mx-auto max-w-5xl space-y-10 px-5 py-10 tablet:px-8">
      <header className="space-y-3">
        <Logo />
        <h1 className="text-[2.125rem] leading-tight font-bold tracking-tight">
          Design system
        </h1>
        <p className="max-w-xl text-ink-2">
          Tokens and components from docs/DESIGN.md. White ground, one green for
          the primary action and protected states, amber and red only for
          deadlines.
        </p>
      </header>

      <Section title="Colour">
        <ul className="grid grid-cols-2 gap-3 tablet:grid-cols-3 laptop:grid-cols-5">
          {COLOURS.map(([name, hex]) => (
            <li key={name} className="space-y-1.5">
              <div
                className="h-14 rounded-control ring-1 ring-line ring-inset"
                style={{ background: `var(--${name})` }}
              />
              <p className="text-sm font-medium">{name}</p>
              <p className="font-mono text-xs text-muted">{hex}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type">
        <div className="space-y-4">
          {TYPE.map(([name, cls]) => (
            <div key={name} className="flex flex-col gap-1">
              <span className="text-xs text-muted">{name}</span>
              <span className={cls}>Every parent's consent</span>
            </div>
          ))}
          <div className="flex flex-col gap-1">
            <span className="text-xs text-muted">Mono</span>
            <span className="font-mono text-lg tabular-nums">
              LINDA 7KQ4MX 1 YES 2 NO
            </span>
          </div>
        </div>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>
            <Plus aria-hidden className="size-4" /> New campaign
          </Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Delete</Button>
          <Button loading>Sending</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
        </div>
      </Section>

      <Section title="Status">
        <div className="flex flex-wrap gap-2">
          <Badge>Draft</Badge>
          <Badge tone="brand">Approved</Badge>
          <Badge tone="amber">Due in 2 days</Badge>
          <Badge tone="red">Overdue</Badge>
        </div>
      </Section>

      <Section title="Consent ring and deadline clock">
        <div className="grid gap-4 tablet:grid-cols-2">
          <Card className="flex items-center gap-5">
            <ProgressRing value={value} label="Demo coverage" />
            <div className="w-full space-y-2">
              <CardTitle>Coverage</CardTitle>
              <label className="block text-sm text-muted" htmlFor="ring">
                Drag to change
              </label>
              <input
                id="ring"
                type="range"
                min={0}
                max={100}
                value={Math.round(value * 100)}
                onChange={(e) => setValue(Number(e.target.value) / 100)}
                className="w-full accent-[var(--brand)]"
              />
            </div>
          </Card>
          <Card className="space-y-2">
            <CardTitle>72-hour breach clock</CardTitle>
            <CardDescription>
              Amber at 25% of the window, red when overdue.
            </CardDescription>
            <Countdown deadline={deadline} windowMs={72 * 3_600_000} />
          </Card>
        </div>
      </Section>

      <Section title="Inset grouped list">
        <div className="max-w-md">
          <InsetGroup
            header="School"
            footer="Footers explain a group in one line."
          >
            <InsetRow
              icon={<FileText className="size-4" aria-hidden />}
              label="Privacy notice"
              detail="v3"
              to="/design"
            />
            <InsetRow
              icon={<Bell className="size-4" aria-hidden />}
              label="Daily audit email"
              detail="On"
            />
          </InsetGroup>
        </div>
      </Section>

      <Section title="Sheet">
        <Button
          variant="secondary"
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          onClick={() => setSheetOpen(true)}
        >
          Open sheet
        </Button>
        <Sheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          title="New consent campaign"
          description="Bottom sheet on phones, centred form sheet on tablets and desktops."
          footer={
            <>
              <Button variant="secondary" onClick={() => setSheetOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => setSheetOpen(false)}>Continue</Button>
            </>
          }
        >
          <p className="text-[0.9375rem] text-ink-2">
            Drag the grabber down to dismiss on a phone. Escape and the close
            button work everywhere; focus returns to the button that opened it.
          </p>
        </Sheet>
      </Section>

      <Section title="Empty and loading states">
        <div className="grid gap-4 tablet:grid-cols-2">
          <EmptyState
            icon={<FileText className="size-5" aria-hidden />}
            title="No documents yet"
            description="Draft your privacy notice from your school's setup in about two minutes."
            action={<Button size="sm">Draft privacy notice</Button>}
          />
          <Card className="space-y-3">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </Card>
        </div>
      </Section>
    </main>
  );
}
