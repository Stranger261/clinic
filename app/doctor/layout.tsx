import AppShell from "@/components/app-shell";
import { requireRole } from "@/lib/auth";

const links = [
  { href: "/doctor", label: "Schedule", icon: "stethoscope" },
  { href: "/doctor/queue", label: "Patients today", icon: "queue" },
  { href: "/doctor/patients", label: "My patients", icon: "Users" },
  {
    href: "/doctor/requests",
    label: "Reschedule requests",
    icon: "reschedule",
  },
  { href: "/doctor/settings", label: "Settings", icon: "settings" },
];

export default async function DoctorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(["doctor"]);
  return (
    <AppShell title="Doctor" name={profile.full_name} links={links}>
      {children}
    </AppShell>
  );
}
