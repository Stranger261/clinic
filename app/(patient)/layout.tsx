import AppShell from "@/components/app-shell";
import { requireRole } from "@/lib/auth";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/book", label: "Book", icon: "book" },
  { href: "/appointments", label: "My appointments", icon: "appointment" },
  { href: "/history", label: "Medical history", icon: "history" },
  { href: "/prescriptions", label: "Prescriptions", icon: "prescriptions" },
  { href: "/profile", label: "Profile", icon: "profile" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

export default async function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(["patient"]);
  return (
    <AppShell title="Patient" name={profile.full_name} links={links}>
      {children}
    </AppShell>
  );
}
