"use server";

import { safe } from "@/utils/safe";
import { requireRole } from "../auth";
import {
  NOTE_FIELDS,
  notesSchema,
  prescriptionSchema,
  RX_FIELDS,
} from "../clinical";
import { createClient } from "../supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import z from "zod";

export type NotesState = {
  error?: string;
  saved?: boolean;
  values?: Record<string, string>;
};
export type RxState = {
  error?: string;
  allergyWarning?: boolean;
  saved?: boolean;
  values?: Record<string, string>;
};

export async function saveNotes(
  _previous: NotesState,
  formData: FormData,
): Promise<NotesState> {
  await requireRole(["doctor"]);

  const values = Object.fromEntries(
    NOTE_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]),
  );
  const parsed = notesSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_visit_notes", {
    p_visit_id: parsed.data.visitId,
    p_chief_complaint: parsed.data.chiefComplaint,
    p_findings: parsed.data.findings,
    p_diagnosis: parsed.data.diagnosis,
    p_plan: parsed.data.plan,
  });
  if (error) return { error: safe(error, "Could not save the notes."), values };

  revalidatePath("/doctor/queue");
  return { saved: true, values };
}

export async function addPrescription(
  _previous: RxState,
  formData: FormData,
): Promise<RxState> {
  await requireRole(["doctor"]);

  const values = Object.fromEntries(
    RX_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]),
  );
  const parsed = prescriptionSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };

  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_prescription", {
    p_visit_id: v.visitId,
    p_medicine: v.medicine,
    p_dose: v.dose,
    p_frequency: v.frequency,
    p_duration_days: v.durationDays,
    p_quantity: v.quantity,
    p_instructions: v.instructions || null,
    p_start_date: v.startDate,
    p_allergy_confirmed: v.allergyConfirmed === "on",
  });
  if (error) {
    if (error.code === "PR004")
      return { error: error.message, allergyWarning: true, values };
    return { error: safe(error, "Could not save the prescription."), values };
  }

  revalidatePath("/doctor/queue");
  return { saved: true };
}

export async function finishPrescription(formData: FormData) {
  await requireRole(["doctor"]);
  const id = z.coerce.number().int().positive().safeParse(formData.get("id"));
  if (!id.success)
    redirect(
      `/doctor/queue?error=${encodeURIComponent("Invalid prescription.")}`,
    );

  const supabase = await createClient();
  const { error } = await supabase.rpc("finish_prescription", {
    p_prescription_id: id.data,
  });
  if (error)
    redirect(
      `/doctor/queue?error=${encodeURIComponent(safe(error, "Could not finish the prescription."))}`,
    );

  revalidatePath("/doctor/queue");
  redirect(
    `/doctor/queue?notice=${encodeURIComponent("Prescription marked as finished.")}`,
  );
}
