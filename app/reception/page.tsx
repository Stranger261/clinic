import AutoRefresh from "@/components/auto-refresh";
import SubmitButton from "@/components/submit-button";
import {
  Card,
  EmptyState,
  Messages,
  PageHeader,
  StatusBadge,
} from "@/components/ui";
import { isDateKey } from "@/lib/calendar";
import {
  cancelDoctorDay,
  checkIn,
  receptionCancel,
  receptionNoShow,
  undoCheckIn,
} from "@/lib/actions/reception";
import { dayKey, formatDateOnly, formatTime, nowIso } from "@/lib/clinic";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { buttonClass, inputClass } from "@/constants";
import { CalendarDays } from "lucide-react";

export const metadata = { title: "Reception" };

type Row = {
  appointment_id: number;
  slot_start: string;
  slot_end: string;
  doctor_name: string;
  department_name: string;
  patient_name: string;
  patient_no: number | null;
  patient_phone: string | null;
  patient_age: number | null;
  outcome: "completed" | "no_show" | null;
  stage: "checked_in" | "ready" | "in_consultation" | "completed" | null;
  checked_in_at: string | null;
};

type Doctor = {
  doctor_id: number;
  doctor_name: string;
  department_name: string;
};

export default async function ReceptionPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; error?: string; notice?: string }>;
}) {
  const params = await searchParams;
  const today = dayKey(nowIso());
  const date = isDateKey(params.date) ? params.date : today; // the URL is untrusted
  const dateParam = params.date && isDateKey(params.date) ? params.date : "";
  const nowMs = Date.parse(nowIso());

  const supabase = await createClient();
  const [{ data }, { data: doctorData }] = await Promise.all([
    supabase.rpc("reception_schedule", { p_date: date }),
    supabase.rpc("reception_doctors"),
  ]);
  const rows = (data ?? []) as Row[];
  const doctors = (doctorData ?? []) as Doctor[];

  return (
    <>
      <AutoRefresh />
      <PageHeader
        title="Reception"
        subtitle="Appointments by day. Check patients in, and handle cancellations and changes."
      />
      <Messages error={params.error} notice={params.notice} />

      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-medium">
            <span className="mb-1.5 block">Date</span>
            <input
              type="date"
              name="date"
              defaultValue={date}
              className={inputClass}
            />
          </label>
          <button className={buttonClass()}>Show</button>
          {date !== today && (
            <Link href="/reception" className={buttonClass("ghost")}>
              Today
            </Link>
          )}
        </form>
      </Card>

      <h2 className="mb-3 mt-6 font-semibold">{formatDateOnly(date)}</h2>
      {rows.length === 0 ? (
        <EmptyState>No appointments on this day.</EmptyState>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          {rows.map((r) => {
            const state = r.outcome ?? r.stage ?? "not_arrived";
            const waiting = !r.stage && !r.outcome; // not arrived, nothing recorded yet
            const started = Date.parse(r.slot_start) <= nowMs;
            return (
              <li key={r.appointment_id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {formatTime(r.slot_start)} to {formatTime(r.slot_end)}
                    </p>
                    <p className="text-sm">
                      {r.patient_name || "Patient"}
                      <span className="text-muted">
                        {r.patient_no !== null
                          ? ` · P-${String(r.patient_no).padStart(6, "0")}`
                          : ""}
                        {r.patient_age !== null
                          ? ` · ${r.patient_age} years`
                          : ""}
                        {r.patient_phone ? ` · ${r.patient_phone}` : ""}
                      </span>
                    </p>
                    <p className="text-sm text-muted">
                      {r.doctor_name || "Doctor"}, {r.department_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={state} />
                    {waiting && (
                      <form action={checkIn}>
                        <input
                          type="hidden"
                          name="id"
                          value={r.appointment_id}
                        />
                        <input type="hidden" name="date" value={dateParam} />
                        <SubmitButton size="sm" pendingLabel="Checking in...">
                          Check in
                        </SubmitButton>
                      </form>
                    )}
                    {r.stage === "checked_in" && (
                      <form action={undoCheckIn}>
                        <input
                          type="hidden"
                          name="id"
                          value={r.appointment_id}
                        />
                        <input type="hidden" name="date" value={dateParam} />
                        <SubmitButton
                          variant="secondary"
                          size="sm"
                          pendingLabel="Undoing..."
                        >
                          Undo check-in
                        </SubmitButton>
                      </form>
                    )}
                  </div>
                </div>

                {waiting && !started && (
                  <div className="flex flex-wrap items-start gap-3">
                    <Link
                      href={`/reception/move/${r.appointment_id}${dateParam ? `?date=${dateParam}` : ""}`}
                      className={buttonClass("secondary", "sm")}
                    >
                      Move
                    </Link>
                    <details className="text-sm">
                      <summary
                        className={`${buttonClass("danger", "sm")} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
                      >
                        Cancel
                      </summary>
                      <form
                        action={receptionCancel}
                        className="mt-3 flex flex-wrap items-end gap-2"
                      >
                        <input
                          type="hidden"
                          name="id"
                          value={r.appointment_id}
                        />
                        <input type="hidden" name="date" value={dateParam} />
                        <label className="text-sm font-medium">
                          <span className="mb-1 block">
                            Reason (the patient will see it)
                          </span>
                          <input
                            name="reason"
                            required
                            minLength={5}
                            maxLength={300}
                            className={`${inputClass} w-72`}
                          />
                        </label>
                        <SubmitButton
                          variant="danger"
                          size="sm"
                          pendingLabel="Cancelling..."
                        >
                          Cancel this appointment
                        </SubmitButton>
                      </form>
                    </details>
                  </div>
                )}

                {waiting && started && (
                  <form action={receptionNoShow}>
                    <input type="hidden" name="id" value={r.appointment_id} />
                    <input type="hidden" name="date" value={dateParam} />
                    <SubmitButton
                      variant="secondary"
                      size="sm"
                      pendingLabel="Saving..."
                    >
                      Mark as no-show
                    </SubmitButton>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <details className="mt-8 rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <summary className="cursor-pointer font-semibold">
          A doctor is unavailable
        </summary>
        <p className="mt-2 text-sm text-muted">
          Cancels every appointment that doctor has on the day that has not
          started or arrived, and blocks the rest of the day&apos;s times.
          Patients see the reason. Patients who have already arrived are left
          alone.
        </p>
        <form
          action={cancelDoctorDay}
          className="mt-4 grid gap-3 sm:grid-cols-2"
        >
          <label className="text-sm font-medium">
            <span className="mb-1.5 block">Doctor</span>
            <select
              name="doctorId"
              required
              defaultValue=""
              className={`${inputClass} block w-full`}
            >
              <option value="" disabled>
                Choose a doctor
              </option>
              {doctors.map((d) => (
                <option key={d.doctor_id} value={d.doctor_id}>
                  {d.doctor_name} ({d.department_name})
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1.5 block">Day</span>
            <input
              type="date"
              name="day"
              required
              min={today}
              defaultValue={date < today ? today : date}
              className={`${inputClass} block w-full`}
            />
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            <span className="mb-1.5 block">Reason (patients will see it)</span>
            <input
              name="reason"
              required
              minLength={5}
              maxLength={270}
              className={`${inputClass} block w-full`}
            />
          </label>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              name="confirm"
              className="mt-0.5 h-4 w-4 accent-brand-600"
            />
            <span>I confirm: cancel this doctor&apos;s whole day.</span>
          </label>
          <div className="sm:col-span-2">
            <SubmitButton variant="danger" pendingLabel="Cancelling...">
              Cancel this doctor&apos;s day
            </SubmitButton>
          </div>
        </form>
      </details>
    </>
  );
}
