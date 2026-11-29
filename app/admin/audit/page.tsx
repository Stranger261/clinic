import { EmptyState, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDay, formatTime } from "@/lib/clinic";
import { createClient } from "@/lib/supabase/server";
import { ScrollText } from "lucide-react";

export const metadata = { title: "Audit log" };

type Entry = {
  logged_at: string;
  actor_name: string | null;
  actor_role: string | null;
  patient_name: string | null;
  action: string;
  detail: string | null;
};

const ACTIONS: Record<string, string> = {
  viewed_record: "Opened a patient record",
  amended_notes: "Corrected visit notes",
  finished_prescription: "Stopped a prescription",
  added_correction: "Added a prescription after a visit",
  reception_cancelled: "Cancelled an appointment",
  reception_moved: "Moved an appointment",
  reception_no_show: "Marked a no-show",
  doctor_day_cancelled: "Cancelled a doctor's whole day",
  reception_undid_check_in: "Undid a check-in",
};

export default async function AuditLog() {
  await requireRole(["admin"]);
  const supabase = await createClient();
  const { data } = await supabase.rpc("audit_log", { p_limit: 200 });
  const entries = (data ?? []) as Entry[];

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
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm">
          <table className="w-full min-w-160 text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Who</th>
                <th className="px-4 py-3 font-medium">What</th>
                <th className="px-4 py-3 font-medium">Patient</th>
                <th className="px-4 py-3 font-medium">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {entries.map((e, i) => (
                <tr key={i} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3">
                    {formatDay(e.logged_at)}, {formatTime(e.logged_at)}
                  </td>
                  <td className="px-4 py-3">
                    {e.actor_name || "Unknown"}
                    {e.actor_role && (
                      <span className="text-muted"> ({e.actor_role})</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{ACTIONS[e.action] ?? e.action}</td>
                  <td className="px-4 py-3">{e.patient_name || "-"}</td>
                  <td className="px-4 py-3 text-muted">{e.detail || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
