import { ChevronLeft, Smartphone } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/field";
import { InsetGroup, InsetRow } from "~/components/ui/inset-group";
import { demoReply, useDemoPhone } from "~/lib/backend/demo-consent";
import { cn } from "~/lib/cn";

/**
 * Demo only: the parents' side of the conversation. Every SMS Linda "sends"
 * lands here, and a reply typed here is read by the same parser that reads
 * real replies from Africa's Talking.
 */
export function DemoPhone() {
  const threads = useDemoPhone();
  const [open, setOpen] = useState<string | null>(null);
  const thread = threads.find((t) => t.phone === open);
  if (thread) return <Thread thread={thread} back={() => setOpen(null)} />;
  if (threads.length === 0)
    return (
      <div className="space-y-3 text-center">
        <Smartphone aria-hidden className="mx-auto size-8 text-muted" />
        <p className="text-[0.9375rem] text-ink-2">
          No messages yet. Send a campaign and each guardian's SMS appears here,
          with simulated parents replying in English and Kiswahili.
        </p>
      </div>
    );
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-2">
        Simulated phones. Open one to read what the parent received and reply as
        they would, for example{" "}
        <code className="font-mono">LINDA 7KQ4MX 1 YES 2 NO</code>.
      </p>
      <InsetGroup>
        {threads.slice(0, 60).map((t) => (
          <InsetRow
            key={t.phone}
            label={t.name}
            subtitle={t.messages.at(-1)!.body.slice(0, 70) + "…"}
            onPress={() => setOpen(t.phone)}
          />
        ))}
      </InsetGroup>
    </div>
  );
}

function Thread({
  thread,
  back,
}: {
  thread: ReturnType<typeof useDemoPhone>[number];
  back: () => void;
}) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [thread.messages.length]);
  // The reference code from the latest message Linda sent this phone.
  const ref = [...thread.messages]
    .reverse()
    .map((m) =>
      m.direction === "out"
        ? /LINDA ([0-9A-Z]{6})/.exec(m.body)?.[1]
        : undefined,
    )
    .find(Boolean);
  const send = (body: string) => (e?: FormEvent) => {
    e?.preventDefault();
    if (!body.trim()) return;
    demoReply(thread.phone, body);
    setText("");
  };
  // A one-purpose request is answered with a bare YES or NO.
  const single = thread.messages.some(
    (m) =>
      m.direction === "out" && m.body.includes(`Reply LINDA ${ref} YES or`),
  );
  const quick = ref
    ? single
      ? [`LINDA ${ref} YES`, `LINDA ${ref} NO`, `LINDA ${ref} ONDOA`]
      : [
          `LINDA ${ref} 1 YES 2 NO`,
          `LINDA ${ref} ALL YES`,
          `LINDA ${ref} ONDOA`,
        ]
    : [];
  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={back}
        className="-ml-2 inline-flex min-h-11 items-center gap-0.5 px-2 text-[1.0625rem] text-brand"
      >
        <ChevronLeft aria-hidden className="size-5" />
        All phones
      </button>
      <p className="text-sm text-muted">
        {thread.name} · {thread.phone}
      </p>
      <div role="log" aria-label="Messages" className="space-y-2">
        {thread.messages.map((m) => (
          <div
            key={m.id}
            className={cn(
              "max-w-[85%] rounded-[18px] px-3.5 py-2.5 text-[0.9375rem] text-pretty break-words",
              m.direction === "out"
                ? "rounded-bl-[6px] bg-surface-2 text-ink"
                : "ml-auto rounded-br-[6px] bg-brand text-white",
            )}
          >
            {m.body}
          </div>
        ))}
        <div ref={end} />
      </div>
      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quick.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => send(q)()}
              className="min-h-9 rounded-full bg-white px-3 font-mono text-xs text-ink-2 ring-1 ring-line-strong ring-inset hover:bg-surface"
            >
              {q}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={send(text)} className="flex gap-2">
        <label className="flex-1">
          <span className="sr-only">Reply as the parent</span>
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Text message"
            autoComplete="off"
          />
        </label>
        <Button type="submit" disabled={!text.trim()}>
          Send
        </Button>
      </form>
    </div>
  );
}
