"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const enc = encodeURIComponent;

// Reception marks a patient as arrived. The database only allows it from 2 hours before the visit.
export async function checkIn(formData: FormData) {
  await requireRole(["receptionist"]);

  const id = z.coerce.number().int().positive().safeParse(formData.get("id"));
  const date = z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/)
    .safeParse(formData.get("date") ?? "");
  const back = `/reception${date.success && date.data ? `?date=${date.data}` : ""}`;
  const join = back.includes("?") ? "&" : "?";
  if (!id.success)
    redirect(`${back}${join}error=${enc("Invalid appointment.")}`);

  const supabase = await createClient();
  const { error } = await supabase.rpc("check_in", {
    p_appointment_id: id.data,
  });
  if (error)
    redirect(
      `${back}${join}error=${enc(error.code === "P0001" ? error.message : "Could not check the patient in.")}`,
    );

  revalidatePath("/reception");
  redirect(
    `${back}${join}notice=${enc("Patient checked in. The nurse can see them now.")}`,
  );
}

// ---------- Cancel, move, no-show, and a doctor's whole day ----------
// The database decides what is allowed. These only check the shape of the form and send people back with a message.

const REASON = "Please give the reason (5 to 300 characters).";
const dateField = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/);

function backTo(date: unknown) {
  const d = dateField.safeParse(date ?? "");
  return `/reception${d.success && d.data ? `?date=${d.data}` : ""}`;
}

function go(back: string, kind: "notice" | "error", message: string): never {
  redirect(`${back}${back.includes("?") ? "&" : "?"}${kind}=${enc(message)}`);
}

const safe = (error: { code?: string; message: string }, fallback: string) =>
  error.code === "P0001" ? error.message : fallback;

export async function receptionCancel(formData: FormData) {
  await requireRole(["receptionist"]);
  const back = backTo(formData.get("date"));
  const parsed = z
    .object({
      id: z.coerce.number().int().positive(),
      reason: z.string().trim().min(5, REASON).max(300, REASON),
    })
    .safeParse({
      id: formData.get("id"),
      reason: formData.get("reason") ?? "",
    });
  if (!parsed.success) go(back, "error", parsed.error.issues[0].message);

  const supabase = await createClient();
  const { error } = await supabase.rpc("reception_cancel_appointment", {
    p_appointment_id: parsed.data.id,
    p_reason: parsed.data.reason,
  });
  if (error)
    go(back, "error", safe(error, "Could not cancel the appointment."));

  revalidatePath("/reception");
  go(
    back,
    "notice",
    "Appointment cancelled. The time is open again, and the patient will see the reason.",
  );
}

export async function receptionNoShow(formData: FormData) {
  await requireRole(["receptionist"]);
  const back = backTo(formData.get("date"));
  const id = z.coerce.number().int().positive().safeParse(formData.get("id"));
  if (!id.success) go(back, "error", "Invalid appointment.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("reception_mark_no_show", {
    p_appointment_id: id.data,
  });
  if (error) go(back, "error", safe(error, "Could not record the no-show."));

  revalidatePath("/reception");
  go(back, "notice", "Marked as a no-show.");
}

export async function receptionMove(formData: FormData) {
  await requireRole(["receptionist"]);
  const back = backTo(formData.get("date"));
  const parsed = z
    .object({
      id: z.coerce.number().int().positive(),
      slotId: z.coerce
        .number()
        .int()
        .positive({ message: "Please choose a new time." }),
      reason: z.string().trim().min(5, REASON).max(300, REASON),
    })
    .safeParse({
      id: formData.get("id"),
      slotId: formData.get("slotId"),
      reason: formData.get("reason") ?? "",
    });
  if (!parsed.success) {
    const here = `/reception/move/${Number(formData.get("id")) || 0}${back.includes("?") ? back.slice(back.indexOf("?")) : ""}`;
    go(here, "error", parsed.error.issues[0].message);
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("reception_move_appointment", {
    p_appointment_id: parsed.data.id,
    p_new_slot_id: parsed.data.slotId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    const here = `/reception/move/${parsed.data.id}${back.includes("?") ? back.slice(back.indexOf("?")) : ""}`;
    go(here, "error", safe(error, "Could not move the appointment."));
  }

  revalidatePath("/reception");
  go(
    back,
    "notice",
    "Appointment moved. The patient will see the new time and your reason.",
  );
}

export async function cancelDoctorDay(formData: FormData) {
  await requireRole(["receptionist"]);
  const back = backTo(formData.get("day"));
  const parsed = z
    .object({
      doctorId: z.coerce
        .number()
        .int()
        .positive({ message: "Please choose a doctor." }),
      day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose the day."),
      reason: z
        .string()
        .trim()
        .min(5, "Please give the reason (5 to 270 characters).")
        .max(270, "Please give the reason (5 to 270 characters)."),
      confirm: z.literal("on", { message: "Please tick the box to confirm." }),
    })
    .safeParse({
      doctorId: formData.get("doctorId"),
      day: formData.get("day"),
      reason: formData.get("reason") ?? "",
      confirm: formData.get("confirm") ?? "",
    });
  if (!parsed.success) go(back, "error", parsed.error.issues[0].message);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reception_cancel_doctor_day", {
    p_doctor_id: parsed.data.doctorId,
    p_day: parsed.data.day,
    p_reason: parsed.data.reason,
  });
  if (error) go(back, "error", safe(error, "Could not cancel the day."));

  const r = (data ?? {}) as {
    cancelled?: number;
    blocked?: number;
    arrived?: number;
  };
  const n = (count: number, one: string, many: string) =>
    `${count} ${count === 1 ? one : many}`;
  revalidatePath("/reception");
  go(
    back,
    "notice",
    `${n(r.cancelled ?? 0, "appointment", "appointments")} cancelled and ${n(r.blocked ?? 0, "time", "times")} blocked.` +
      ((r.arrived ?? 0) > 0
        ? ` ${n(r.arrived ?? 0, "patient had", "patients had")} already arrived and ${r.arrived === 1 ? "was" : "were"} left alone.`
        : ""),
  );
}

// Take back a check-in made by mistake. The database allows it only until the nurse or doctor has started the visit.
export async function undoCheckIn(formData: FormData) {
  await requireRole(["receptionist"]);
  const back = backTo(formData.get("date"));
  const id = z.coerce.number().int().positive().safeParse(formData.get("id"));
  if (!id.success) go(back, "error", "Invalid appointment.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("undo_check_in", {
    p_appointment_id: id.data,
  });
  if (error) go(back, "error", safe(error, "Could not undo the check-in."));

  revalidatePath("/reception");
  go(
    back,
    "notice",
    "Check-in undone. The appointment can be moved or cancelled again.",
  );
}
