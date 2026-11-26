"use server";

import { safe } from "@/utils/safe";
import { requireRole } from "../auth";
import { AMEND_FIELDS, amendSchema } from "../clinical";
import { createClient } from "../supabase/server";
import { revalidatePath } from "next/cache";
import z from "zod";
import { redirect } from "next/navigation";

export type AmendState = {
  error?: string;
  saved?: boolean;
  values?: Record<string, string>;
};

export async function amendNotes(
  _previous: AmendState,
  formData: FormData,
): Promise<AmendState> {
  await requireRole(["doctor"]);

  const values = Object.fromEntries(
    AMEND_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]),
  );
  const parsed = amendSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };

  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("amend_visit_notes", {
    p_visit_id: v.visitId,
    p_chief_complaint: v.chiefComplaint,
    p_findings: v.findings,
    p_diagnosis: v.diagnosis,
    p_plan: v.plan,
    p_reason: v.reason,
  });

  if (error)
    return { error: safe(error, "Could not save the correction."), values };

  revalidatePath(`/doctor/patients/${v.patientId}`);
  return { saved: true, values };
}

export async function finishWithReason(formData: FormData) {
  await requireRole(["doctor"]);

  const parsed = z
    .object({
      id: z.coerce.number().int().positive(),
      patientId: z.string().uuid(),
      reason: z
        .string()
        .trim()
        .max(300, "Please keep the reason under 300 characters."),
    })
    .safeParse({
      id: formData.get("id"),
      patientId: formData.get("patientId"),
      reason: formData.get("reason") ?? "",
    });
  if (!parsed.success)
    redirect(
      `/doctor/patients?error=${encodeURIComponent("Something went wrong. Please try again.")}`,
    );

  const base = `/doctor/patients/${parsed.data.patientId}`;
  const supabase = await createClient();
  const { error } = await supabase.rpc("finish_prescription", {
    p_prescription_id: parsed.data.id,
    p_reason: parsed.data.reason || null,
  });
  if (error)
    redirect(
      `${base}?error=${encodeURIComponent(safe(error, "Could not finish the prescription."))}`,
    );

  revalidatePath(base);
  redirect(
    `${base}?notice=${encodeURIComponent("Prescription marked as finished.")}`,
  );
}
