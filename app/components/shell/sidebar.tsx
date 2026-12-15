import { Dialog } from "radix-ui";
import { useEffect, useRef } from "react";
import { NavLink } from "react-router";
import { Logo } from "~/components/brand/logo";
import { cn } from "~/lib/cn";
import { IS_DEMO } from "~/lib/env";
import { SIDEBAR_SECTIONS } from "~/lib/nav";
import { useShell } from "~/lib/shell";
import { BREAKPOINTS, useMediaQuery } from "~/lib/use-media";

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav
      aria-label="Primary"
      className="flex-1 space-y-6 overflow-y-auto px-3 pt-4"
    >
      {SIDEBAR_SECTIONS.map((section) => (
        <div key={section.title} className="space-y-1">
          <h2 className="px-3 text-xs font-medium tracking-wide text-muted uppercase">
            {section.title}
          </h2>
          <ul className="space-y-0.5">
            {section.items.map(({ label, to, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      // 44 px: touch is the primary input on tablets (§3.3).
                      "flex h-11 items-center gap-3 rounded-control px-3 text-[0.9375rem]",
                      isActive
                        ? "bg-brand-tint font-medium text-brand-ink"
                        : "text-ink-2 hover:bg-surface-2",
                    )
                  }
                >
                  <Icon aria-hidden className="size-5" strokeWidth={1.5} />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function SidebarFrame({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      {/* Same 56 px height and hairline as the page header, so the two align. */}
      <div className="flex h-14 shrink-0 items-center border-b border-line px-6">
        <Logo />
      </div>
      <SidebarNav onNavigate={onNavigate} />
      {IS_DEMO && (
        <p className="m-4 rounded-control bg-surface-2 px-3 py-2 text-xs text-ink-2">
          Demo mode: synthetic data, sign-in not configured.
        </p>
      )}
    </div>
  );
}

/**
 * Persistent sidebar on landscape tablets and desktops (≥ 1024 px), and an
 * iPadOS-style overlay source list on portrait tablets (744–1023 px), opened
 * from the page header.
 */
export function Sidebar() {
  const { sidebarOpen, setSidebarOpen } = useShell();
  // Opened from controlled state, so remember the opener to restore focus.
  const returnFocusTo = useRef<HTMLElement | null>(null);
  // Rotating a tablet to landscape reveals the persistent sidebar; an overlay
  // left open would stay modal while invisible (scroll lock, focus trap).
  const isLaptop = useMediaQuery(BREAKPOINTS.laptop);
  useEffect(() => {
    if (isLaptop) setSidebarOpen(false);
  }, [isLaptop, setSidebarOpen]);
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-surface laptop:block print:hidden">
        <SidebarFrame />
      </aside>

      <Dialog.Root open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/20 laptop:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            onOpenAutoFocus={() => {
              returnFocusTo.current =
                document.activeElement instanceof HTMLElement
                  ? document.activeElement
                  : null;
            }}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              returnFocusTo.current?.focus();
            }}
            className="fixed inset-y-0 left-0 z-50 w-[var(--sidebar-width)] border-r border-line bg-surface shadow-[var(--shadow-float)] focus:outline-none laptop:hidden"
          >
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            <SidebarFrame onNavigate={() => setSidebarOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
