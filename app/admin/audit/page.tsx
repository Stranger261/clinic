import AuditLogList, {
  type AuditEntry,
} from "@/components/admin/audit-log-list";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ScrollText } from "lucide-react";

export const metadata = { title: "Audit log" };

export default async function AuditLog() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase.rpc("audit_log", { p_limit: 200 });
  const entries = (data ?? []) as AuditEntry[];

  return (
    <>
      <PageHeader
        title="Audit log"
        subtitle="Who opened or changed clinical records. The latest 200 entries. Nobody can edit or delete this log."
      />
      {entries.length === 0 ? (
        <EmptyState icon={<ScrollText className="h-6 w-6" />}>
          Nothing recorded yet.
        </EmptyState>
      ) : (
        <AuditLogList entries={entries} />
      )}
    </>
  );
}
