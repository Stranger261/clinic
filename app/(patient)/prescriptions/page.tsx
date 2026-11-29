import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { formatDateOnly, formatDay } from "@/lib/clinic";
import { createClient } from "@/lib/supabase/server";
import { Pill } from "lucide-react";

export const metadata = { title: "Prescriptions" };

type Rx = {
  id: number;
  medicine: string;
  dose: string;
  frequency: string;
  duration_days: number;
  quantity: string;
  instructions: string | null;
  start_date: string;
  end_date: string;
  status: "active" | "finished";
  prescribed_by: string;
  prescribed_on: string;
  correction_reason: string | null;
  finish_reason: string | null;
};

function RxList({ items }: { items: Rx[] }) {
  return (
    <ul className="space-y-3">
      {items.map((r) => (
        <li key={r.id}>
          <Card className="space-y-1.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-semibold">
                {r.medicine} <span className="font-normal">{r.dose}</span>
              </p>
              <StatusBadge
                status={r.status === "active" ? "open" : "blocked"}
              />
            </div>
            <p className="text-sm">
              {r.frequency} for {r.duration_days}{" "}
              {r.duration_days === 1 ? "day" : "days"} · {r.quantity}
            </p>
            <p className="text-sm text-muted">
              {formatDateOnly(r.start_date)} to {formatDateOnly(r.end_date)}
            </p>
            {r.instructions && (
              <p className="text-sm text-muted">{r.instructions}</p>
            )}
            {r.correction_reason && (
              <p className="text-sm text-muted">
                Added as a correction: {r.correction_reason}
              </p>
            )}
            {r.finish_reason && (
              <p className="text-sm text-muted">
                Stopped by your doctor: {r.finish_reason}
              </p>
            )}
            <p className="text-xs text-muted">
              Prescribed by {r.prescribed_by || "your doctor"} after your visit
              on {formatDay(r.prescribed_on)}
            </p>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export default async function PrescriptionsPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_prescriptions");
  const all = (data ?? []) as Rx[];
  const active = all.filter((r) => r.status === "active");
  const finished = all.filter((r) => r.status === "finished");

  return (
    <>
      <PageHeader
        title="Prescriptions"
        subtitle="What your doctor has prescribed. Follow your doctor's instructions, and ask them if anything is unclear."
      />

      <h2 className="mb-3 font-semibold">Active ({active.length})</h2>
      {active.length === 0 ? (
        <EmptyState icon={<Pill className="h-6 w-6" />}>
          No active prescriptions.
        </EmptyState>
      ) : (
        <RxList items={active} />
      )}

      {finished.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 font-semibold">
            Finished ({finished.length})
          </h2>
          <RxList items={finished} />
        </>
      )}
    </>
  );
}
