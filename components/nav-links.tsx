"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  ClipboardClock,
  FileText,
  HeartPulse,
  Inbox,
  LayoutDashboard,
  ListOrdered,
  Pill,
  Settings,
  Stethoscope,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  book: CalendarPlus,
  appointments: CalendarDays,
  departments: Building2,
  history: FileText,
  requests: Inbox,
  prescriptions: Pill,
  profile: UserRound,
  settings: Settings,
  stethoscope: Stethoscope,
  auditlog: ClipboardClock,
  queue: ListOrdered,
  patients: Users,
  reschedule: CalendarClock,
  vitals: HeartPulse,
};

export type NavLink = {
  href: string;
  label: string;
  icon?: keyof typeof ICONS;
};

export default function NavLinks({
  links,
}: {
  links: { href: string; label: string; icon?: string }[];
}) {
  const pathname = usePathname();

  // A section home like /admin must match exactly, or it would stay highlighted on every sub-page.
  const isActive = (href: string) => {
    const hasChild = links.some(
      (o) => o.href !== href && o.href.startsWith(`${href}/`),
    );
    return hasChild
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <nav aria-label="Main" className="scrollbar-none -mb-px mt-2 flex gap-1 overflow-x-auto">
      {links.map((l) => {
        const active = isActive(l.href);
        const Icon = l.icon ? ICONS[l.icon] : undefined;
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition ${
              active
                ? "border-brand-600 text-brand-700"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {Icon && <Icon aria-hidden className="h-4 w-4" />}
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
