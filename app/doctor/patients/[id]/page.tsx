import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import AmendNotesForm from "@/components/consultation/amend-notes-form";
import PrescriptionForm from "@/components/consultation/prescription-form";
import SubmitButton from "@/components/submit-button";
import {
  Card,
  EmptyState,
  Messages,
  Notice,
  PageHeader,
  StatusBadge,
} from "@/components/ui";
import VitalsSummary from "@/components/vitals/vitals-summary";
import { finishWithReason } from "@/lib/actions/record";
import { requireRole } from "@/lib/auth";
import {
  dayKey,
  formatDateOnly,
  formatDay,
  formatTime,
  nowIso,
  reasonLabel,
} from "@/lib/clinic";
import { createClient } from "@/lib/supabase/server";
import { inputClass, Sex, SEX_OPTIONS } from "@/constants";
import { PatientRecord } from "@/constants/record";
import { FileText, Lock } from "lucide-react";

export const metadata = { title: "Patient record" };

function Field({
  title,
  text,
}: {
  title: string;
  text: string | null | undefined;
}) {
  if (!text) return null;
  return (
    <div>
      <h4 className="text-sm font-semibold">{title}</h4>
      <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{text}</p>
    </div>
  );
}

export default async function PatientRecordPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  await requireRole(["doctor"]);
  const { id } = await params;
  const { error, notice } = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data, error: rpcError } = await supabase.rpc("patient_record", {
    p_patient_id: id,
  });
  if (rpcError || !data) {
    return (
      <>
        <PageHeader title="Patient record" />
        <EmptyState icon={<Lock className="h-6 w-6" />}>
          You can open a record only for a patient you have a visit with.{" "}
          <Link
            href="/doctor/patients"
            className="font-semibold text-brand-700 underline"
          >
            Back to my patients
          </Link>
        </EmptyState>
      </>
    );
  }

  const rec = data as PatientRecord;
  const p = rec.patient;
  const today = dayKey(nowIso());
  const hasAllergy = Boolean(p.allergies) && !/^none/i.test(p.allergies ?? "");

  return (
    <>
      <PageHeader
        title={p.name || "Patient"}
        subtitle={[
          p.patient_no !== null
            ? `P-${String(p.patient_no).padStart(6, "0")}`
            : null,
          p.age !== null ? `${p.age} years` : null,
          p.sex ? (SEX_OPTIONS[p.sex as Sex] ?? p.sex) : null,
          p.phone,
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      <Messages error={error} notice={notice} />
      {hasAllergy && (
        <div className="mb-4">
          <Notice kind="error">Allergies: {p.allergies}</Notice>
        </div>
      )}
      <p className="mb-4 text-sm text-muted">
        {rec.active
          ? "This patient is with you now, so earlier visits with other doctors are shown too."
          : "Showing your own visits with this patient."}{" "}
        Opening this record is logged.{" "}
        <Link
          href="/doctor/patients"
          className="font-semibold text-brand-700 underline"
        >
          All my patients
        </Link>
      </p>

      {rec.visits.length === 0 ? (
        <EmptyState icon={<FileText className="h-6 w-6" />}>
          No completed visits yet.
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {rec.visits.map((v) => {
            const n = v.notes;
            return (
              <li key={v.visit_id}>
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {formatDay(v.slot_start)}, {formatTime(v.slot_start)}
                      </p>
                      <p className="text-sm text-muted">
                        {v.mine ? "Your visit" : v.doctor_name},{" "}
                        {v.department_name} · Reason:{" "}
                        {reasonLabel(v.visit_reason)}
                      </p>
                    </div>
                    {n && n.amendment_count > 0 && n.amended_at && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                        Amended {formatDay(n.amended_at)}
                      </span>
                    )}
                  </div>

                  {n ? (
                    <div className="space-y-3">
                      <Field title="Diagnosis" text={n.diagnosis} />
                      <Field title="Complaint" text={n.chief_complaint} />
                      <Field title="Findings" text={n.findings} />
                      <Field title="Plan" text={n.plan} />
                    </div>
                  ) : (
                    <p className="text-sm text-muted">No notes were written.</p>
                  )}

                  {v.versions.length > 0 && (
                    <details className="rounded-xl border border-line p-3 text-sm">
                      <summary className="cursor-pointer font-medium">
                        Earlier versions ({v.versions.length})
                      </summary>
                      <ul className="mt-3 space-y-3">
                        {v.versions.map((ver) => (
                          <li
                            key={ver.version}
                            className="rounded-lg bg-black/5 p-3 dark:bg-white/5"
                          >
                            <p className="text-xs text-muted">
                              Version {ver.version}, replaced{" "}
                              {formatDay(ver.replaced_at)} by {ver.replaced_by}.
                              Reason: {ver.reason}
                            </p>
                            <div className="mt-2 space-y-2">
                              <Field title="Diagnosis" text={ver.diagnosis} />
                              <Field
                                title="Complaint"
                                text={ver.chief_complaint}
                              />
                              <Field title="Findings" text={ver.findings} />
                              <Field title="Plan" text={ver.plan} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}

                  <div>
                    <h4 className="mb-1.5 text-sm font-semibold">Vitals</h4>
                    {v.vitals && v.vitals.systolic !== null ? (
                      <VitalsSummary v={v.vitals} />
                    ) : (
                      <p className="text-sm text-muted">
                        {v.skipped_reason
                          ? `Skipped: ${v.skipped_reason}`
                          : "No vitals were recorded."}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold">Prescriptions</h4>
                    {v.prescriptions.length === 0 ? (
                      <p className="text-sm text-muted">None.</p>
                    ) : (
                      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                        {v.prescriptions.map((r) => (
                          <li key={r.id} className="space-y-2 p-3 text-sm">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="font-semibold">
                                  {r.medicine}{" "}
                                  <span className="font-normal">{r.dose}</span>
                                </p>
                                <p className="text-muted">
                                  {r.frequency} for {r.duration_days}{" "}
                                  {r.duration_days === 1 ? "day" : "days"} ·{" "}
                                  {r.quantity}
                                </p>
                                <p className="text-xs text-muted">
                                  {formatDateOnly(r.start_date)} to{" "}
                                  {formatDateOnly(r.end_date)} · prescribed by{" "}
                                  {r.prescribed_by}
                                </p>
                                {r.instructions && (
                                  <p className="text-muted">{r.instructions}</p>
                                )}
                                {r.correction_reason && (
                                  <p className="text-muted">
                                    Added as a correction: {r.correction_reason}
                                  </p>
                                )}
                                {r.finish_reason && (
                                  <p className="text-muted">
                                    Stopped: {r.finish_reason}
                                  </p>
                                )}
                              </div>
                              <StatusBadge
                                status={
                                  r.status === "active" ? "open" : "blocked"
                                }
                              />
                            </div>
                            {v.mine && r.status === "active" && (
                              <form
                                action={finishWithReason}
                                className="flex flex-wrap items-center gap-2"
                              >
                                <input type="hidden" name="id" value={r.id} />
                                <input
                                  type="hidden"
                                  name="patientId"
                                  value={id}
                                />
                                <input
                                  name="reason"
                                  required
                                  minLength={5}
                                  maxLength={300}
                                  placeholder="Reason for stopping"
                                  aria-label="Reason for stopping this prescription"
                                  className={`${inputClass} w-64`}
                                />
                                <SubmitButton
                                  variant="secondary"
                                  size="sm"
                                  pendingLabel="Saving..."
                                >
                                  Mark finished
                                </SubmitButton>
                              </form>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {v.mine && n && (
                    <details className="rounded-xl border border-line p-3">
                      <summary className="cursor-pointer text-sm font-medium">
                        Correct these notes
                      </summary>
                      <p className="mb-3 mt-2 text-xs text-muted">
                        The earlier version is kept with your reason, and the
                        patient sees the corrected notes marked as amended.
                      </p>
                      <AmendNotesForm
                        visitId={v.visit_id}
                        patientId={id}
                        initial={{
                          chiefComplaint: n.chief_complaint,
                          findings: n.findings,
                          diagnosis: n.diagnosis,
                          plan: n.plan,
                        }}
                      />
                    </details>
                  )}
                  {v.mine && (
                    <details className="rounded-xl border border-line p-3">
                      <summary className="cursor-pointer text-sm font-medium">
                        Add a prescription after the visit
                      </summary>
                      <div className="mt-3">
                        <PrescriptionForm
                          visitId={v.visit_id}
                          today={today}
                          correction
                        />
                      </div>
                    </details>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
