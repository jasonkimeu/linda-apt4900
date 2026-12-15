import {
  Boxes,
  ClipboardCheck,
  CircleEllipsis,
  FileCheck2,
  FileText,
  House,
  MessageSquareCheck,
  Settings,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Exact match only (the app home route). */
  end?: boolean;
  /** Other paths that belong to this tab (pages reached from "More"). */
  alsoActiveOn?: readonly string[];
};

/** Whether a tab is the current one for `pathname`. */
export function isTabActive(item: NavItem, pathname: string): boolean {
  if (item.end) return pathname === item.to || pathname === `${item.to}/`;
  return [item.to, ...(item.alsoActiveOn ?? [])].some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/** Phone tab bar: five items, iOS convention (docs/DESIGN.md §5.1). */
export const TAB_ITEMS: readonly NavItem[] = [
  { label: "Home", to: "/app", icon: House, end: true },
  { label: "Consent", to: "/app/consent", icon: MessageSquareCheck },
  { label: "Documents", to: "/app/documents", icon: FileText },
  { label: "Incidents", to: "/app/incidents", icon: TriangleAlert },
  {
    label: "More",
    to: "/app/more",
    icon: CircleEllipsis,
    alsoActiveOn: [
      "/app/evidence",
      "/app/inventory",
      "/app/registration",
      "/app/settings",
    ],
  },
];

/** Tablet and desktop sidebar (docs/DESIGN.md §5.2–5.3). */
export const SIDEBAR_SECTIONS: readonly {
  title: string;
  items: readonly NavItem[];
}[] = [
  {
    title: "Overview",
    items: [{ label: "Home", to: "/app", icon: House, end: true }],
  },
  {
    title: "Compliance",
    items: [
      { label: "Consent", to: "/app/consent", icon: MessageSquareCheck },
      { label: "Documents", to: "/app/documents", icon: FileText },
      { label: "Incidents", to: "/app/incidents", icon: TriangleAlert },
      { label: "Evidence", to: "/app/evidence", icon: FileCheck2 },
      { label: "Inventory", to: "/app/inventory", icon: Boxes },
      { label: "Registration", to: "/app/registration", icon: ClipboardCheck },
    ],
  },
  {
    title: "School",
    items: [{ label: "Settings", to: "/app/settings", icon: Settings }],
  },
];
