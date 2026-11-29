import AppShell from "@/components/app-shell";
import { requireRole } from "@/lib/auth";

const links = [
  { href: "/nurse", label: "Waiting for vitals", icon: "vitals" },
  { href: "/nurse/settings", label: "Settings", icon: "settings" },
];

export default async function NurseLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const profile = await requireRole(["nurse"]);
  return (
    <AppShell title="Nurse" name={profile.full_name} links={links}>
      {children}
    </AppShell>
  );
}
