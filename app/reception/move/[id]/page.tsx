import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import SubmitButton from "@/components/submit-button";
import { Card, EmptyState, Messages, PageHeader } from "@/components/ui";
import { receptionMove } from "@/lib/actions/reception";
import { requireRole } from "@/lib/auth";
import { isDateKey } from "@/lib/calendar";
import { dayKey, formatDateOnly, formatTime } from "@/lib/clinic";
import { createClient } from "@/lib/supabase/server";
import { inputClass } from "@/constants";
import { CalendarX2 } from "lucide-react";

export const metadata = { title: "Move appointment" };

type Slot = { slot_id: number; starts_at: string; ends_at: string };
type Row = {
  appointment_id: number;
  slot_start: string;
  slot_end: string;
  doctor_name: string;
  patient_name: string;
  patient_no: number | null;
};

export default async function MovePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string; error?: string }>;
}) {
  await requireRole(["receptionist"]);
  const { id } = await params;
  const { date, error } = await searchParams;
  const appointmentId = z.coerce.number().int().positive().safeParse(id);
  if (!appointmentId.success) notFound();

  const dateParam = isDateKey(date) ? date : "";
  const back = `/reception${dateParam ? `?date=${dateParam}` : ""}`;

  const supabase = await createClient();
  const [{ data: slotData, error: slotError }, { data: scheduleData }] =
    await Promise.all([
      supabase.rpc("reception_open_slots", {
        p_appointment_id: appointmentId.data,
      }),
      dateParam
        ? supabase.rpc("reception_schedule", { p_date: dateParam })
        : Promise.resolve({ data: null }),
    ]);

  if (slotError) {
    return (
      <>
        <PageHeader title="Move appointment" />
        <EmptyState icon={<CalendarX2 className="h-6 w-6" />}>
          This appointment is not available to move. It may have been cancelled
          already.{" "}
          <Link href={back} className="font-semibold text-brand-700 underline">
            Back to reception
          </Link>
        </EmptyState>
      </>
    );
  }

  const slots = (slotData ?? []) as Slot[];
  const current = ((scheduleData ?? []) as Row[]).find(
    (r) => r.appointment_id === appointmentId.data,
  );

  // Group the free times by day (clinic time) so they are easy to scan.
  const byDay = new Map<string, Slot[]>();
  for (const s of slots) {
    const key = dayKey(s.starts_at);
    byDay.set(key, [...(byDay.get(key) ?? []), s]);
  }

  return (
    <>
      <PageHeader
        title="Move appointment"
        subtitle="Choose another time with the same doctor. The patient will see the new time and your reason."
      />
      <Messages error={error} />
      {current && (
        <Card className="mb-4">
          <p className="font-semibold">
            {current.patient_name || "Patient"}
            <span className="font-normal text-muted">
              {current.patient_no !== null
                ? ` · P-${String(current.patient_no).padStart(6, "0")}`
                : ""}
            </span>
          </p>
          <p className="text-sm text-muted">
            Now: {formatTime(current.slot_start)} to{" "}
            {formatTime(current.slot_end)} with {current.doctor_name}
          </p>
        </Card>
      )}

      {slots.length === 0 ? (
        <EmptyState icon={<CalendarX2 className="h-6 w-6" />}>
          This doctor has no free times in the next 30 days. Ask the doctor to
          add times, or cancel the appointment instead.{" "}
          <Link href={back} className="font-semibold text-brand-700 underline">
            Back to reception
          </Link>
        </EmptyState>
      ) : (
        <form action={receptionMove} className="space-y-6">
          <input type="hidden" name="id" value={appointmentId.data} />
          <input type="hidden" name="date" value={dateParam} />
          {[...byDay.entries()].map(([day, list]) => (
            <fieldset key={day}>
              <legend className="mb-2 text-sm font-semibold">
                {formatDateOnly(day)}
              </legend>
              <div className="flex flex-wrap gap-2">
                {list.map((s) => (
                  <label key={s.slot_id} className="cursor-pointer">
                    <input
                      type="radio"
                      name="slotId"
                      value={s.slot_id}
                      required
                      className="peer sr-only"
                    />
                    <span className="block rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium peer-checked:border-brand-600 peer-checked:bg-brand-50 peer-checked:text-brand-800 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-600">
                      {formatTime(s.starts_at)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <label className="block text-sm font-medium">
            <span className="mb-1.5 block">
              Reason (the patient will see it)
            </span>
            <input
              name="reason"
              required
              minLength={5}
              maxLength={300}
              className={`${inputClass} block w-full max-w-lg`}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton pendingLabel="Moving...">
              Move appointment
            </SubmitButton>
            <Link
              href={back}
              className="text-sm font-semibold text-muted underline"
            >
              Cancel
            </Link>
          </div>
        </form>
      )}
    </>
  );
}
