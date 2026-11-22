import AppShell from "@/components/app-shell";
import { requireRole } from "@/lib/auth";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/book", label: "Book" },
  { href: "/appointments", label: "My appointments" },
  { href: "/history", label: "Medical history" },
  { href: "/prescriptions", label: "Prescriptions" },
  { href: "/profile", label: "Profile" },
  { href: "/settings", label: "Settings" },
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
