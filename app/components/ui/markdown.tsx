import { type ReactNode } from "react";

/** **bold** inside a line; everything else is plain text (React escapes it). */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

/**
 * The small Markdown subset Linda's documents use (#, ##, ### headings,
 * paragraphs, "- " lists and **bold**), rendered as React elements: no HTML
 * from the text ever reaches the page.
 */
type Heading = "h2" | "h3" | "h4" | "h5" | "h6";
const heading = (n: number) => `h${Math.min(n, 6)}` as Heading;

export function Markdown({
  text,
  level = 2,
}: {
  text: string;
  /** The level "#" maps to: 2 under a page title, deeper when nested in a section. */
  level?: 2 | 3 | 4;
}) {
  const [H1, H2, H3] = [heading(level), heading(level + 1), heading(level + 2)];
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length === 0) return;
    blocks.push(
      <ul
        key={`l${blocks.length}`}
        className="my-3 list-disc space-y-1.5 pl-5 text-[0.9375rem] leading-relaxed text-ink-2 marker:text-muted"
      >
        {list.map((item, i) => (
          <li key={i}>{inline(item)}</li>
        ))}
      </ul>,
    );
    list = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("- ")) {
      list.push(line.slice(2));
      continue;
    }
    flush();
    if (!line) continue;
    const k = `b${blocks.length}`;
    if (line.startsWith("### "))
      blocks.push(
        <H3
          key={k}
          className="mt-5 mb-1 text-[0.9375rem] font-semibold text-ink"
        >
          {inline(line.slice(4))}
        </H3>,
      );
    else if (line.startsWith("## "))
      blocks.push(
        <H2
          key={k}
          className="mt-7 mb-2 text-lg font-semibold tracking-tight text-ink"
        >
          {inline(line.slice(3))}
        </H2>,
      );
    else if (line.startsWith("# "))
      blocks.push(
        <H1
          key={k}
          className="mb-3 text-2xl font-semibold tracking-tight text-balance text-ink"
        >
          {inline(line.slice(2))}
        </H1>,
      );
    else
      blocks.push(
        <p
          key={k}
          className="my-3 text-[0.9375rem] leading-relaxed text-pretty text-ink-2"
        >
          {inline(line)}
        </p>,
      );
  }
  flush();
  return <div className="max-w-prose [overflow-wrap:anywhere]">{blocks}</div>;
}
