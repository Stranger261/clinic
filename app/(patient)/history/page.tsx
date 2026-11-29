import Link from "next/link";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import VitalsSummary from "@/components/vitals/vitals-summary";
import { formatDay, formatTime, reasonLabel } from "@/lib/clinic";
import { createClient } from "@/lib/supabase/server";
import { FileText } from "lucide-react";

export const metadata = { title: "Medical history" };

type Visit = {
  visit_id: number;
  slot_start: string;
  doctor_name: string;
  department_name: string;
  visit_reason: string | null;
  chief_complaint: string | null;
  findings: string | null;
  diagnosis: string | null;
  plan: string | null;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  temperature_c: number | null;
  resp_rate: number | null;
  spo2: number | null;
  weight_kg: number | null;
  height_cm: number | null;
  bmi: number | null;
  pain_score: number | null;
  amended_at: string | null;
};

function Section({ title, text }: { title: string; text: string | null }) {
  if (!text) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{text}</p>
    </div>
  );
}

export default async function HistoryPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_medical_history");
  const visits = (data ?? []) as Visit[];

  return (
    <>
      <PageHeader
        title="Medical history"
        subtitle="Your past visits and what your doctor recorded. Only you can see this page."
      />

      {visits.length === 0 ? (
        <EmptyState icon={<FileText className="h-6 w-6" />}>
          No completed visits yet. After a visit, your doctor&apos;s notes
          appear here.{" "}
          <Link href="/book" className="font-semibold text-brand-700 underline">
            Book an appointment
          </Link>
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {visits.map((v) => (
            <li key={v.visit_id}>
              <Card className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {formatDay(v.slot_start)}, {formatTime(v.slot_start)}
                    </p>
                    <p className="text-sm text-muted">
                      {v.doctor_name || "Doctor"}, {v.department_name} · Reason:{" "}
                      {reasonLabel(v.visit_reason)}
                    </p>
                  </div>
                </div>

                <Section title="Diagnosis" text={v.diagnosis} />
                <Section title="What you reported" text={v.chief_complaint} />
                <Section title="Findings" text={v.findings} />
                <Section title="Plan" text={v.plan} />
                {v.amended_at && (
                  <p className="text-xs text-muted">
                    Your doctor corrected this entry on{" "}
                    {formatDay(v.amended_at)}.
                  </p>
                )}

                <div>
                  <h3 className="mb-1.5 text-sm font-semibold">Vitals</h3>
                  {v.systolic !== null ? (
                    <VitalsSummary v={v} />
                  ) : (
                    <p className="text-sm text-muted">
                      No vitals were recorded for this visit.
                    </p>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
