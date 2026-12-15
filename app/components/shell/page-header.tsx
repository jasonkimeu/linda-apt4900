import { PanelLeft } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "~/lib/cn";
import { useShell } from "~/lib/shell";

/**
 * Screen header.
 *
 * Phone (docs/DESIGN.md §5.1): an iOS large title that collapses into an
 * inline title in a translucent navigation bar once it scrolls under the bar.
 * Tablet and desktop: one compact sticky header; on portrait tablets it carries
 * the sidebar button (§5.2). The screen has exactly one h1 (the large title,
 * visually hidden on tablets); the bar titles are decorative duplicates.
 */
export function PageHeader({
  title,
  actions,
  leading,
}: {
  title: string;
  /** Trailing buttons, for example the screen's primary action. */
  actions?: ReactNode;
  /** Leading control on phones, for example a back button. */
  leading?: ReactNode;
}) {
  const headerRef = useRef<HTMLElement>(null);
  const largeTitleRef = useRef<HTMLHeadingElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const { sidebarOpen, setSidebarOpen } = useShell();

  useEffect(() => {
    const header = headerRef.current;
    const title = largeTitleRef.current;
    if (!header || !title) return;
    // The bar is 44 px plus the notch inset, so measure it rather than assume.
    const io = new IntersectionObserver(
      ([entry]) => setCollapsed(!entry?.isIntersecting),
      { rootMargin: `-${header.offsetHeight}px 0px 0px 0px`, threshold: 0 },
    );
    io.observe(title);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <header
        ref={headerRef}
        className={cn(
          "sticky top-0 z-20 border-b pt-[env(safe-area-inset-top)] transition-[background-color,border-color] duration-(--dur-2) print:hidden",
          collapsed
            ? "border-line bg-bg/85 backdrop-blur-xl backdrop-saturate-150"
            : "border-transparent bg-bg",
          "tablet:border-line tablet:bg-bg/85 tablet:backdrop-blur-xl",
        )}
      >
        <div className="mx-auto flex h-(--navbar-height) max-w-5xl items-center gap-2 px-4 tablet:h-14 tablet:px-6">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={sidebarOpen}
            className="-ml-2 hidden size-11 items-center justify-center rounded-control text-ink-2 hover:bg-surface tablet:flex laptop:hidden"
            aria-label="Show navigation"
          >
            <PanelLeft aria-hidden className="size-5" />
          </button>
          <div className="flex max-w-[45%] min-w-16 shrink-0 tablet:hidden">
            {leading}
          </div>
          <p
            aria-hidden
            className={cn(
              "flex-1 truncate text-center text-[1.0625rem] font-semibold text-ink transition-opacity duration-(--dur-2) tablet:hidden",
              collapsed ? "opacity-100" : "opacity-0",
            )}
          >
            {title}
          </p>
          <p
            aria-hidden
            className="hidden flex-1 truncate text-xl font-semibold tracking-tight text-ink tablet:block"
          >
            {title}
          </p>
          <div className="flex min-w-16 shrink-0 items-center justify-end gap-1">
            {actions}
          </div>
        </div>
      </header>
      <h1
        ref={largeTitleRef}
        className="mx-auto max-w-5xl px-4 pt-1 pb-2 text-[2.125rem] leading-tight font-bold tracking-tight text-ink focus:outline-none tablet:sr-only print:not-sr-only print:px-0"
      >
        {title}
      </h1>
    </>
  );
}
