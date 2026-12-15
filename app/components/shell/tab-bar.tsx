import { Link, useLocation } from "react-router";
import { cn } from "~/lib/cn";
import { TAB_ITEMS, isTabActive } from "~/lib/nav";

/**
 * iOS tab bar for phones (docs/DESIGN.md §5.1): 49 px plus the home-indicator
 * inset, translucent white, icon over label. Switching tabs is a high-frequency
 * action, so there is no animation (§4 rule 2).
 */
export function TabBar() {
  const { pathname } = useLocation();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 tablet:hidden print:hidden"
    >
      <ul className="grid h-[var(--tabbar-height)] grid-cols-5">
        {TAB_ITEMS.map((item) => {
          const active = isTabActive(item, pathname);
          const Icon = item.icon;
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-0.5 text-[0.625rem] font-medium",
                  active ? "text-brand" : "text-muted",
                )}
              >
                <Icon
                  aria-hidden
                  className="size-6"
                  strokeWidth={active ? 2 : 1.5}
                />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
