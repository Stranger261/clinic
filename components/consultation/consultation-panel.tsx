import SubmitButton from "@/components/submit-button";
import { StatusBadge } from "@/components/ui";
import { finishPrescription } from "@/lib/actions/consultation";
import { formatDateOnly } from "@/lib/clinic";
import { createClient } from "@/lib/supabase/server";
import NotesForm from "./notes-form";
import PrescriptionForm from "./prescription-form";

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
};
type Clinical = {
  notes: {
    chief_complaint: string;
    findings: string;
    diagnosis: string;
    plan: string;
  } | null;
  prescriptions: Rx[];
};

// The doctor's notes and prescriptions for one visit that is in consultation.
export default async function ConsultationPanel({
  visitId,
  today,
}: {
  visitId: number;
  today: string;
}) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("visit_clinical", {
    p_visit_id: visitId,
  });
  const clinical = (data ?? { notes: null, prescriptions: [] }) as Clinical;
  const n = clinical.notes;

  return (
    <div className="space-y-6 border-t border-line pt-4">
      <section>
        <h3 className="mb-3 font-semibold">Consultation notes</h3>
        <NotesForm
          visitId={visitId}
          initial={{
            chiefComplaint: n?.chief_complaint ?? "",
            findings: n?.findings ?? "",
            diagnosis: n?.diagnosis ?? "",
            plan: n?.plan ?? "",
          }}
        />
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">Prescriptions</h3>
        {clinical.prescriptions.length === 0 ? (
          <p className="text-sm text-muted">None yet.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {clinical.prescriptions.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-start justify-between gap-3 p-3 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {r.medicine} <span className="font-normal">{r.dose}</span>
                  </p>
                  <p className="text-muted">
                    {r.frequency} for {r.duration_days}{" "}
                    {r.duration_days === 1 ? "day" : "days"} · {r.quantity}
                  </p>
                  <p className="text-xs text-muted">
                    {formatDateOnly(r.start_date)} to{" "}
                    {formatDateOnly(r.end_date)}
                  </p>
                  {r.instructions && (
                    <p className="text-muted">{r.instructions}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={r.status === "active" ? "open" : "blocked"}
                  />
                  {r.status === "active" && (
                    <form action={finishPrescription}>
                      <input type="hidden" name="id" value={r.id} />
                      <SubmitButton
                        variant="secondary"
                        size="sm"
                        pendingLabel="Saving..."
                      >
                        Mark finished
                      </SubmitButton>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <PrescriptionForm visitId={visitId} today={today} />
      </section>
    </div>
  );
}
