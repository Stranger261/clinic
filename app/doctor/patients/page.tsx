import Link from "next/link";
import { EmptyState, Messages, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { formatDay } from "@/lib/clinic";
import { createClient } from "@/lib/supabase/server";
import { Users } from "lucide-react";

export const metadata = { title: "My patients" };

type Patient = {
  patient_id: string;
  patient_name: string;
  patient_no: number | null;
  last_visit: string;
  visits_count: number;
  active_visit: boolean;
};

export default async function MyPatients({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  await requireRole(["doctor"]);
  const { error, notice } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_patients");
  const patients = (data ?? []) as Patient[];

  return (
    <>
      <PageHeader
        title="My patients"
        subtitle="Patients you have seen. Open a record to read the history, correct notes, or stop a prescription."
      />
      <Messages error={error} notice={notice} />
      {patients.length === 0 ? (
        <EmptyState icon={<Users className="h-6 w-6" />}>
          No patients yet. They appear here once you have had a visit with them.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {patients.map((p) => (
            <li key={p.patient_id}>
              <Link
                href={`/doctor/patients/${p.patient_id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <p className="font-semibold">
                    {p.patient_name || "Patient"}
                    <span className="font-normal text-muted">
                      {p.patient_no !== null
                        ? ` · P-${String(p.patient_no).padStart(6, "0")}`
                        : ""}
                    </span>
                  </p>
                  <p className="text-sm text-muted">
                    {p.visits_count} {p.visits_count === 1 ? "visit" : "visits"}{" "}
                    · last on {formatDay(p.last_visit)}
                  </p>
                </div>
                <span className="text-sm font-semibold text-brand-700">
                  {p.active_visit
                    ? "With you now · Open record"
                    : "Open record"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
