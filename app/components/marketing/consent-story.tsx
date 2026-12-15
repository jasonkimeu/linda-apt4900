import { RotateCcw, ShieldCheck, Timer } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "~/lib/cn";
import { LogoMark } from "~/components/brand/logo";

/** Seconds into the story at which each beat starts. */
const BEAT = {
  ask: 0.5,
  typing: 1.5,
  reply: 2.4,
  record: 3.2,
  ring: 3.8,
  chips: 4.6,
  replay: 5.4,
} as const;

const at = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

/**
 * The hero's signature moment (docs/DESIGN.md §4): Linda's SMS arrives, the
 * parent replies from a basic phone, the answer becomes a consent record and
 * the class ring fills. CSS-only, so it plays on the prerendered page before
 * hydration. If the card starts below the fold (phones), it rewinds and waits
 * until it scrolls into view. Replay remounts it. Reduced motion shows the
 * final frame.
 */
export function ConsentStory() {
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    let first = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (first && !entry.isIntersecting) {
          // Off screen at load: rewind to the first frame and hold it.
          setPaused(true);
          setRun((n) => n + 1);
        } else if (entry.isIntersecting) {
          setPaused(false);
          io.disconnect();
        }
        first = false;
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <figure ref={ref} className="relative mx-auto w-full max-w-[27rem]">
      <p className="sr-only">
        Illustration: Linda texts a parent asking whether Mwangaza Academy may
        use their child's photo online. The parent replies LINDA 7KQ4MX 1, which
        is recorded as a yes, and replies from the class rise to 31 of 34
        parents.
      </p>
      <div
        key={run}
        aria-hidden
        className={cn("relative", paused && "story-paused")}
      >
        {/* Floating context chips (tablet and up). */}
        <div
          className="story-pop absolute -top-5 -right-3 z-10 hidden items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[0.8125rem] shadow-float ring-1 ring-line tablet:flex laptop:-right-8"
          style={at(BEAT.chips)}
        >
          <Timer className="size-3.5 text-amber" />
          <span className="text-ink-2">Breach report due</span>
          <span className="font-mono text-ink tabular-nums">68:14:09</span>
        </div>
        <div
          className="story-pop absolute -bottom-6 -left-3 z-10 hidden items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[0.8125rem] shadow-float ring-1 ring-line tablet:flex laptop:-left-10"
          style={at(BEAT.chips + 0.15)}
        >
          <ShieldCheck className="size-3.5 text-brand" />
          <span className="text-ink-2">Registration-ready</span>
          <span className="font-mono text-ink tabular-nums">86%</span>
        </div>

        <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_1px_2px_rgb(0_0_0/0.04),0_24px_64px_-12px_rgb(8_69_47/0.18)] ring-1 ring-line">
          {/* Message thread */}
          <div className="flex items-center gap-2.5 border-b border-line px-5 py-3.5">
            <span className="grid size-8 place-items-center rounded-full bg-brand-tint">
              <LogoMark className="size-4.5" />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-[0.9375rem] font-semibold text-ink">LINDA</p>
              <p className="text-xs text-muted">SMS · Today</p>
            </div>
            <span className="font-mono text-xs text-muted">08:41</span>
          </div>

          <div className="space-y-3 bg-surface/50 px-4 py-5">
            <div
              className="story-pop max-w-[85%] origin-bottom-left rounded-[18px] rounded-bl-md bg-white px-3.5 py-2.5 text-[0.875rem] leading-snug text-ink shadow-[0_1px_1px_rgb(0_0_0/0.04)] ring-1 ring-line"
              style={at(BEAT.ask)}
            >
              Mwangaza Academy asks: may we use Amani's photo on the school
              website and social media? Reply{" "}
              <span className="font-mono font-medium">LINDA 7KQ4MX 1</span> for
              YES or{" "}
              <span className="font-mono font-medium">LINDA 7KQ4MX 2</span> for
              NO.
            </div>

            <div className="relative flex h-10 justify-end">
              <div
                className="story-typing absolute right-0 flex h-9 items-center gap-1 rounded-[18px] rounded-br-md bg-surface-2 px-3.5"
                style={at(BEAT.typing)}
              >
                <span className="size-1.5 rounded-full bg-muted" />
                <span className="size-1.5 rounded-full bg-muted" />
                <span className="size-1.5 rounded-full bg-muted" />
              </div>
              <div
                className="story-pop absolute right-0 origin-bottom-right rounded-[18px] rounded-br-md bg-brand px-3.5 py-2 font-mono text-[0.875rem] font-medium text-white"
                style={at(BEAT.reply)}
              >
                LINDA 7KQ4MX 1
              </div>
            </div>
          </div>

          {/* The record it becomes */}
          <div className="space-y-4 border-t border-line px-5 py-5">
            <div
              className="story-slide flex items-center gap-3"
              style={at(BEAT.record)}
            >
              <svg viewBox="0 0 24 24" className="size-9 shrink-0" fill="none">
                <circle cx="12" cy="12" r="12" fill="var(--brand-tint)" />
                <path
                  className="story-check"
                  style={at(BEAT.record + 0.3)}
                  d="m7.5 12.3 3 3 6-6.3"
                  stroke="var(--brand)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="text-[0.9375rem] font-medium text-ink">
                  Amani W. · Grade 4
                </p>
                <p className="text-[0.8125rem] text-ink-2">
                  Photos online:{" "}
                  <span className="font-medium text-brand-ink">Yes</span>
                </p>
              </div>
              <div className="text-right leading-tight">
                <p className="font-mono text-[0.8125rem] text-ink">08:42</p>
                <p className="text-xs text-muted">Recorded via SMS</p>
              </div>
            </div>

            <div
              className="story-fade flex items-center gap-4 rounded-2xl bg-surface px-4 py-3.5"
              style={at(BEAT.ring)}
            >
              <svg viewBox="0 0 48 48" className="size-12 shrink-0 -rotate-90">
                <circle
                  cx="24"
                  cy="24"
                  r="20"
                  fill="none"
                  stroke="var(--surface-2)"
                  strokeWidth="5"
                />
                <circle
                  className="story-ring"
                  style={at(BEAT.ring + 0.1)}
                  cx="24"
                  cy="24"
                  r="20"
                  fill="none"
                  stroke="var(--brand)"
                  strokeWidth="5"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray="100"
                  strokeDashoffset={100 - 91}
                />
              </svg>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="text-[0.9375rem] font-medium text-ink">
                  Grade 4 replies
                </p>
                <p className="text-[0.8125rem] text-ink-2">
                  31 of 34 parents have answered
                </p>
              </div>
              <span className="font-mono text-lg font-medium text-ink tabular-nums">
                91%
              </span>
            </div>
          </div>
        </div>
      </div>

      <figcaption className="mt-9 flex items-center justify-between gap-3 text-xs text-muted tablet:mt-10">
        <span>Illustration with synthetic data.</span>
        <button
          type="button"
          onClick={() => setRun((n) => n + 1)}
          aria-label="Replay the illustration"
          className={cn(
            "story-fade -my-2 inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 font-medium text-ink-2 hover:text-ink motion-reduce:hidden",
            paused && "story-paused",
          )}
          style={at(BEAT.replay)}
        >
          <RotateCcw aria-hidden className="size-3.5" />
          Replay
        </button>
      </figcaption>
    </figure>
  );
}
