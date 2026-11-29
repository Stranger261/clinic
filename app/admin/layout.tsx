import AppShell from "@/components/app-shell";
import { requireRole } from "@/lib/auth";

const links = [
  { href: "/admin", label: "Overview", icon: "dashboard" },
  { href: "/admin/departments", label: "Departments", icon: "deparments" },
  { href: "/admin/doctors", label: "Staff", icon: "stethoscope" },
  { href: "/admin/requests", label: "Reschedule requests", icon: "" },
  { href: "/admin/audit", label: "Audit log", icon: "auditlog" },
  { href: "/admin/settings", label: "Settings", icon: "" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(["admin"]);
  return (
    <AppShell title="Admin" name={profile.full_name} links={links}>
      {children}
    </AppShell>
  );
}
